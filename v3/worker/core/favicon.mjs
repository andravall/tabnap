/* draws the discarded-tab favicon overlay in the extension's own context.

   The original implementation loaded the page's favicon with
   `new Image({crossOrigin: 'anonymous'})` from the page which fails on
   most domains since they do not send CORS headers for their icons.
   Here the icon is obtained directly (data urls handed to us by Firefox or
   a fetch that is privileged thanks to the wide host permissions), painted
   on a canvas and returned as a data url. If it cannot be obtained for any
   reason the original favicon is left untouched. */

// convert a blob to a data uri with FileReader; service workers have no
// FileReader, so they encode through btoa instead
const dataUri = blob => new Response(blob).arrayBuffer().then(ab => {
  const u8 = new Uint8Array(ab);
  let s = '';
  for (let i = 0; i < u8.length; i += 0x8000) {
    s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
  }
  return 'data:image/png;base64,' + btoa(s);
});

const paint = bitmap => {
  const w = bitmap.width;
  const h = bitmap.height;
  const canvas = typeof OffscreenCanvas === 'undefined' ? document.createElement('canvas') : new OffscreenCanvas(w, h);
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  if (!ctx) {
    return Promise.reject(new Error('NO_CTX'));
  }
  ctx.globalAlpha = 0.6;
  ctx.drawImage(bitmap, 0, 0);

  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.fillStyle = '#a1a0a1';
  ctx.arc(w * 0.75, h * 0.75, w * 0.25, 0, 2 * Math.PI, false);
  ctx.fill();

  // both canvas flavors end up as a Blob and then as a data uri
  if (canvas.convertToBlob) {
    return canvas.convertToBlob().then(dataUri);
  }
  return new Promise((resolve, reject) => canvas.toBlob(
    blob => blob ? resolve(blob) : reject(new Error('toBlob failed')),
    'image/png'
  )).then(dataUri);
};

const decode = async blob => {
  try {
    return await createImageBitmap(blob);
  }
  catch (e) {
    // object-url + Image fallback for runtimes without createImageBitmap
    const src = URL.createObjectURL(blob);
    try {
      return await new Promise((resolve, reject) => {
        const img = new Image();
        img.onerror = () => reject(new Error('decode failed'));
        img.onload = () => resolve(img);
        img.src = src;
      });
    }
    finally {
      URL.revokeObjectURL(src);
    }
  }
};

const MAX_FAVICON_BYTES = 512 * 1024;
const FAVICON_TIMEOUT_MS = 2500;
const MAX_REDIRECT_HOPS = 2;
const RASTER_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|gif|webp|avif|bmp|x-icon|vnd\.microsoft\.icon)(?:;[^,]*)?,/i;

function isPrivateOrLocalHostname(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '');
  if (!h || h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local')) {
    return true;
  }
  if (h === '::1' || h === '::' || h.startsWith('fe80:') || h.startsWith('fc') || h.startsWith('fd')) {
    return true;
  }
  if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) {
    const [a, b] = h.split('.').map(Number);
    if (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 100 && b >= 64 && b <= 127)
    ) {
      return true;
    }
  }
  return false;
}

function isSafePublicHttpUrl(raw) {
  try {
    const parsed = new URL(String(raw || ''));
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    if (parsed.username || parsed.password || isPrivateOrLocalHostname(parsed.hostname)) {
      return null;
    }
    return parsed;
  }
  catch {
    return null;
  }
}

async function readBoundedBlob(res) {
  const contentType = (res.headers?.get?.('content-type') || '').toLowerCase();
  if (contentType.includes('image/svg+xml') || contentType.includes('text/html') || contentType.includes('application/xml')) {
    throw new Error('unsupported favicon content type');
  }
  const declaredLen = Number(res.headers?.get?.('content-length') || 0);
  if (Number.isFinite(declaredLen) && declaredLen > MAX_FAVICON_BYTES) {
    throw new Error('favicon exceeds size limit');
  }
  if (res.body && typeof res.body.getReader === 'function') {
    const reader = res.body.getReader();
    const chunks = [];
    let total = 0;
    try {
      while (true) {
        const {done, value} = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > MAX_FAVICON_BYTES) {
            await reader.cancel().catch(() => {});
            throw new Error('favicon exceeds size limit');
          }
          chunks.push(value);
        }
      }
    }
    finally {
      reader.releaseLock();
    }
    return new Blob(chunks, {type: contentType.split(';')[0] || 'image/png'});
  }
  const buf = await res.arrayBuffer();
  if (buf.byteLength > MAX_FAVICON_BYTES) {
    throw new Error('favicon exceeds size limit');
  }
  return new Blob([buf], {type: contentType.split(';')[0] || 'image/png'});
}

async function fetchValidatedFavicon(href) {
  let current = isSafePublicHttpUrl(href);
  if (!current) {
    throw new Error('blocked favicon url');
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FAVICON_TIMEOUT_MS);
  try {
    for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
      const res = await fetch(current.href, {
        credentials: 'omit',
        redirect: 'manual',
        signal: controller.signal
      });
      if (res.status >= 300 && res.status < 400) {
        const loc = res.headers?.get?.('location');
        if (!loc || hop === MAX_REDIRECT_HOPS) {
          throw new Error('too many favicon redirects');
        }
        const nextUrl = isSafePublicHttpUrl(new URL(loc, current.href).href);
        if (!nextUrl) {
          throw new Error('blocked favicon redirect target');
        }
        current = nextUrl;
        continue;
      }
      if (!res.ok) {
        throw new Error('fetch error ' + res.status);
      }
      return await readBoundedBlob(res);
    }
    throw new Error('too many favicon redirects');
  }
  finally {
    clearTimeout(timer);
  }
}

const overlay = async href => {
  if (!href || typeof href !== 'string') {
    throw new Error('empty favicon');
  }
  try {
    let blob;
    if (href.startsWith('data:')) {
      if (!RASTER_DATA_URL_RE.test(href) || href.length > MAX_FAVICON_BYTES * 2) {
        throw new Error('unsupported data favicon');
      }
      blob = await readBoundedBlob(await fetch(href));
    }
    else {
      blob = await fetchValidatedFavicon(href);
    }
    return await paint(await decode(blob));
  }
  catch (e) {
    throw new Error('overlay failed: ' + (e.message || e));
  }
};

export {overlay};

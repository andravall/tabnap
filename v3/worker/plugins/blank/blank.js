// theme sync
if (typeof chrome !== 'undefined' && chrome.storage?.local) {
  chrome.storage.local.get(['tabnap.theme'], res => {
    const mode = res && res['tabnap.theme'];
    if (mode === 'light' || mode === 'dark') {
      document.documentElement.dataset.theme = mode;
    }
  });
}

// localization
[...document.querySelectorAll('[data-i18n]')].forEach(e => {
  e[e.dataset.i18nValue || 'textContent'] = chrome.i18n.getMessage(e.dataset.i18n);
});

const args = new URLSearchParams(location.search);
document.title = chrome.i18n.getMessage('blank_header') + ' ' + args.get('title');

const SAFE_RASTER_DATA_ICON_RE =
  /^data:image\/(png|jpeg|jpg|gif|webp|avif|bmp|x-icon|vnd\.microsoft\.icon)(?:;[^,]*)?,/i;

const favicon = args.get('favicon');
if (
  favicon &&
  (favicon.startsWith('https://') || SAFE_RASTER_DATA_ICON_RE.test(favicon))
) {
  const link = document.createElement('link');
  link.setAttribute('rel', 'icon');
  link.setAttribute('href', favicon);
  document.head.appendChild(link);
}

chrome.runtime.onMessage.addListener(request => {
  if (request?.method === 'tab-is-active') {
    window.close();
  }
});
document.addEventListener('click', () => window.close());

// A minimized or backgrounded window also sets document.hidden.
// Only close this placeholder when a different tab becomes active.
document.addEventListener('visibilitychange', async () => {
  if (!document.hidden) {
    return;
  }
  try {
    const tab = await chrome.tabs.getCurrent();
    if (tab?.active === false) {
      window.close();
    }
  }
  catch (e) {
    console.warn('Auto Tab Discard: cannot inspect active tab', e);
  }
});

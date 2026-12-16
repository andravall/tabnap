import {log} from './core/utils.mjs';
import {prefs, storage} from './core/prefs.mjs';
import {starters} from './core/startup.mjs';
import {discard} from './core/discard.mjs';
import './modes/number.mjs';
import './menu.mjs';

const ALLOWED_MANAGED_KEYS = new Set([
  ...Object.keys(prefs),
  'tmp_disable',
  'force-discard',
  'trash.interval',
  'trash.period',
  'trash.unloaded',
  'trash.whitelist-url',
  'startup-discarding-period',
  'group-collapse.period',
  'group-collapse.exceptions',
  'force.hostnames',
  'faqs',
  './plugins/focus/core.js',
  './plugins/trash/core.js',
  './plugins/force/core.js',
  './plugins/next/core.js',
  './plugins/previous/core.js',
  './plugins/blank/core.js',
  './plugins/new/core.js',
  './plugins/unloaded/core.js',
  './plugins/youtube/core.js',
  './plugins/group-collapse/core.js',
]);

const ALLOWED_SESSION_KEYS = new Set(['whitelist.session']);

function isTrustedExtensionSender(sender) {
  if (!sender || sender.id !== chrome.runtime.id) {
    return false;
  }
  const url = sender.url || sender.tab?.url || '';
  return typeof url === 'string' && url.startsWith(chrome.runtime.getURL(''));
}

function filterAllowedKeys(input, allowlist) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return {};
  }
  const out = {};
  for (const [k, v] of Object.entries(input)) {
    if (allowlist.has(k)) {
      out[k] = v;
    }
  }
  return out;
}

chrome.runtime.onMessage.addListener((request, sender, response) => {
  if (typeof request?.method !== 'string') return;
  log('onMessage request received', request);
  const {method} = request;
  if (method === 'discard.on.load') { // for links after initial load
    const tab = sender?.tab;
    if (
      tab?.id &&
      !tab.active &&
      typeof tab.url === 'string' &&
      /^(https?|ftp):/i.test(tab.url)
    ) {
      discard(tab);
    }
    return;
  }
  if (!isTrustedExtensionSender(sender)) {
    return;
  }
  if (method === 'storage') {
    const managedQuery = filterAllowedKeys(request.managed, ALLOWED_MANAGED_KEYS);
    const sessionQuery = filterAllowedKeys(request.session, ALLOWED_SESSION_KEYS);
    const jobs = [];
    if (Object.keys(managedQuery).length > 0) {
      jobs.push(storage(managedQuery, 'managed'));
    }
    if (Object.keys(sessionQuery).length > 0) {
      jobs.push(storage(sessionQuery, 'session'));
    }
    Promise.all(jobs).then(a => Object.assign({}, ...a)).then(response);

    return true;
  }
});

// left-click action
const popup = () => chrome.action.setPopup({
  popup: prefs.click === 'click.popup' ? '/data/popup/index.html' : ''
});
starters.push(() => popup());
storage.on('click', () => popup());

// idle timeout
starters.push(() => {
  const interval = Math.max(15, Number(prefs['idle-timeout']) || 300);
  chrome.idle.setDetectionInterval(interval);
});
storage.on('idle-timeout', () => {
  const interval = Math.max(15, Number(prefs['idle-timeout']) || 300);
  chrome.idle.setDetectionInterval(interval);
});

// badge
starters.push(() => chrome.action.setBadgeBackgroundColor({
  color: '#666'
}));


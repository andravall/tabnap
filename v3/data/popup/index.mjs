import {match} from '../../worker/core/utils.mjs';

// theme sync + manual toggle
const applyTheme = mode => {
  if (mode === 'light' || mode === 'dark') {
    document.documentElement.dataset.theme = mode;
  }
  else {
    delete document.documentElement.dataset.theme;
  }
};

const isCurrentlyDark = () => {
  const cur = document.documentElement.dataset.theme;
  if (cur === 'dark') return true;
  if (cur === 'light') return false;
  return window.matchMedia?.('(prefers-color-scheme: dark)')?.matches ?? false;
};

if (typeof chrome !== 'undefined' && chrome.storage?.local) {
  chrome.storage.local.get(['tabnap.theme'], res => {
    if (res && typeof res['tabnap.theme'] === 'string') {
      applyTheme(res['tabnap.theme']);
    }
  });
}
else {
  try {
    applyTheme(localStorage.getItem('tabnap.theme'));
  }
  catch {
    // ignore preview storage errors
  }
}

document.getElementById('theme-toggle')?.addEventListener('click', () => {
  const next = isCurrentlyDark() ? 'light' : 'dark';
  applyTheme(next);
  if (typeof chrome !== 'undefined' && chrome.storage?.local) {
    chrome.storage.local.set({'tabnap.theme': next});
  }
  else {
    try {
      localStorage.setItem('tabnap.theme', next);
    }
    catch {
      // ignore
    }
  }
});

// localization
[...document.querySelectorAll('[data-i18n]')].forEach(e => {
  const msg = chrome.i18n.getMessage(e.dataset.i18n);
  if (msg) {
    e[e.dataset.i18nValue || 'textContent'] = msg;
  }
  if (e.dataset.i18nTitle) {
    const titleMsg = chrome.i18n.getMessage(e.dataset.i18nTitle);
    if (titleMsg) {
      e.title = titleMsg;
    }
  }
});

// apply visibility settings
chrome.storage.local.get([
  'popup.discard-tab',
  'popup.discard-tree',
  'popup.discard-window',
  'popup.discard-rights',
  'popup.discard-lefts',
  'popup.discard-other-windows',
  'popup.discard-tabs'
], prefs => {
  document.querySelectorAll('.popup-item').forEach(item => {
    const pref = item.dataset.pref;
    if (pref && prefs[pref] === false) {
      item.classList.add('hidden');
    }
  });
});

let tab;

// keep current tab awake for this session
const allowed = document.getElementById('allowed');
allowed.addEventListener('change', () => {
  chrome.runtime.sendMessage({
    method: allowed.checked ? 'auto-discardable' : 'allow-discardable'
  });
});

const whitelist = {
  always: document.querySelector('[data-cmd=whitelist-domain]'),
  session: document.querySelector('[data-cmd=whitelist-session]')
};

const statusPill = document.getElementById('status-pill');
const statusLabel = document.getElementById('status-label');
const siteHost = document.getElementById('site-host');
const protectPanel = document.getElementById('protect-panel');
const allowedWrap = document.getElementById('allowed-wrap');

const updateStatusPill = val => {
  const paused = Number(val) !== 0;
  statusPill.classList.toggle('is-paused', paused);
  statusLabel.textContent = paused ? 'Paused' : 'Active';
};

const setWakeState = (key, count) => {
  const btn = document.querySelector(`[data-cmd="release-${key}"]`);
  const badge = document.querySelector(`[data-count="${key}"]`);
  if (!btn) return;
  btn.classList.toggle('disabled', count === 0);
  if (badge) {
    badge.textContent = count > 0 ? String(count) : '';
  }
};

const init = () => {
  chrome.alarms.get('tmp.disable', a => {
    chrome.runtime.sendMessage({
      'method': 'storage',
      'managed': {
        'tmp_disable': 0
      }
    }, prefs => {
      const val = (a || prefs['tmp_disable'] === -1) ? prefs['tmp_disable'] : 0;
      document.getElementById('tmp_disable').value = val;
      updateStatusPill(val);
    });
  });

  chrome.tabs.query({currentWindow: true}, allWindowTabs => {
    const sleeping = allWindowTabs.filter(t => t.discarded).length;
    const awake = Math.max(0, allWindowTabs.length - sleeping);
    const pct = allWindowTabs.length ? Math.round((sleeping / allWindowTabs.length) * 100) : 0;

    document.getElementById('stat-awake').textContent = String(awake);
    document.getElementById('stat-sleep').textContent = String(sleeping);
    document.getElementById('stat-pct').textContent = `${pct}%`;
    document.getElementById('bar-sleep').style.width = `${pct}%`;

    const activeTab = allWindowTabs.find(t => t.active);
    if (activeTab) {
      tab = activeTab;
      try {
        const {protocol = '', hostname} = new URL(tab.url);
        if (protocol.startsWith('http') || protocol.startsWith('ftp')) {
          siteHost.textContent = hostname;
          siteHost.title = hostname;
          chrome.runtime.sendMessage({
            'method': 'storage',
            'managed': {
              'whitelist': []
            },
            'session': {
              'whitelist.session': []
            }
          }, prefs => {
            whitelist.session.checked = Boolean(match(prefs['whitelist.session'], hostname, tab.url));
            whitelist.always.checked = Boolean(match(prefs['whitelist'], hostname, tab.url));
          });
          allowed.checked = tab.autoDiscardable === false;
          chrome.scripting.executeScript({
            target: {tabId: tab.id},
            func: () => document.title
          }).catch(() => {
            allowedWrap.dataset.disabled = true;
          });
        }
        else {
          throw Error('no HTTP');
        }
      }
      catch (e) {
        siteHost.textContent = 'Browser page';
        protectPanel.dataset.disabled = true;
      }
    }

    const discardedInWindow = allWindowTabs.filter(t => t.discarded);
    setWakeState('window', discardedInWindow.length);
    setWakeState('rights', tab ? discardedInWindow.filter(t => t.index > tab.index).length : 0);
    setWakeState('lefts', tab ? discardedInWindow.filter(t => t.index < tab.index).length : 0);

    if (tab) {
      const gtabs = tab.groupId > -1
        ? discardedInWindow.filter(t => t.groupId === tab.groupId)
        : discardedInWindow.filter(t => t.highlighted);
      setWakeState('tree', gtabs.length);
    }
    else {
      setWakeState('tree', 0);
    }
  });

  chrome.tabs.query({currentWindow: false, discarded: true}, tabs => {
    setWakeState('other-windows', tabs.length);
  });

  chrome.tabs.query({discarded: true}, tabs => {
    setWakeState('tabs', tabs.length);
  });
};
init();

document.addEventListener('click', e => {
  const target = e.target.closest('[data-cmd]');
  if (!target) return;
  let cmd = target.dataset.cmd;

  if (cmd === 'open-options') {
    chrome.runtime.openOptionsPage();
    window.close();
  }
  else {
    // Alt (Option) + Click on the wake pill closes discarded tabs instead of reloading
    if (e.altKey && cmd.startsWith('release-')) {
      cmd = cmd.replace(/^release-/, 'close-');
      const label = chrome.i18n.getMessage('options_item_' + cmd.replace(/-/g, '_'));
      if (window.confirm(`${label || 'Close the discarded tabs'}?`) === false) {
        return;
      }
    }
    chrome.runtime.sendMessage({
      method: 'popup',
      cmd,
      shiftKey: e.shiftKey,
      checked: target.checked
    }, () => {
      if (['whitelist-session', 'whitelist-domain'].includes(cmd) === false) {
        window.close();
      }
      chrome.runtime.lastError;
    });
  }
});

document.getElementById('tmp_disable').addEventListener('change', e => {
  const val = Number(e.target.value);
  updateStatusPill(val);
  chrome.storage.local.set({
    'tmp_disable': val
  });
});

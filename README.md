<p align="center">
  <img src="v3/data/icons/128.png" width="96" height="96" alt="TabNap icon">
</p>

<h1 align="center">TabNap</h1>

<p align="center">
  <strong>Smart, native tab hibernation for Chromium browsers (Manifest V3).</strong><br>
  Put idle tabs to sleep using the browser's native <code>chrome.tabs.discard</code> API—freeing RAM without losing your tabs, scroll position, or form state.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Manifest-V3-F05A24?style=flat-square" alt="Manifest V3">
  <img src="https://img.shields.io/badge/Version-0.8.0-161614?style=flat-square" alt="Version 0.8.0">
  <img src="https://img.shields.io/badge/Locales-16-1E7F4F?style=flat-square" alt="16 Locales">
  <img src="https://img.shields.io/badge/Tests-31%20Passing-1E7F4F?style=flat-square" alt="Tests Passing">
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MPL--2.0-2563EB?style=flat-square" alt="MPL-2.0 License"></a>
</p>

---

## Why TabNap

Most tab suspenders replace pages with heavy placeholder DOMs that break history or lose state. **TabNap** uses Chromium's native `chrome.tabs.discard` API directly—keeping every tab's title, favicon, scroll position, and session history intact while dropping its memory footprint to near zero.

## Highlights

- **Focused Control Deck** — Live `sleeping` vs `awake` tab meter, one-click **Nap This Tab**, and a 2-column scope grid (*This Window*, *All Other Tabs*, *Tabs to Left*, *Tabs to Right*, *Tab Group*, *Other Windows*).
- **Inline Wake & Close** — Each scope tile shows how many tabs are currently sleeping; click the wake pill to reload them, or `Alt + Click` to close them.
- **Keep Awake Controls** — Protect the active tab for the current session or whitelist the domain (`Session` / `Always`, `Shift + Click` for exact URL).
- **Smart Protection Rules** — Automatically skips tabs playing audio, paused media players, pinned tabs, active split-view tabs, unsaved forms, or when offline / plugged in.
- **Offline-First Utility UI** — Bundled **Space Grotesk** variable typography, automatic Light (*Warm Stone*) & Dark (*Matte Graphite*) themes, and a sidebar-navigated Settings workspace in **16 languages**.
- **Zero-Warning MV3 Engine** — Clean Chromium Manifest V3 service worker with a concurrency-capped discard queue and sanitized local preferences.

## Built-in Plug-ins

Enable or combine modular behaviors from the Settings page (`v3/worker/plugins/`):

- **Tab Group Auto-Sleep** (`group-collapse`) — Automatically discard tabs inside collapsed tab groups.
- **YouTube Timestamp Memory** (`youtube`) — Save playback timestamps before sleeping YouTube tabs.
- **Auto-Close Stale Tabs** (`trash`) — Automatically clean up tabs that stay discarded past your threshold.
- **Force Nap List** (`force`) — Immediately discard matching hostnames when inactive.
- **Startup, Focus & Lifecycle Helpers** (`startup`, `unloaded`, `create`, `focus`, `blank`, `next`, `previous`) — Fine-tune behavior on browser launch, window switch, and tab navigation.

## Quick Actions & Gestures

| Action | Gesture |
|---|---|
| Nap tab / scope | `Click` |
| Force nap (ignore exceptions) | `Shift + Click` |
| Wake sleeping tabs in scope | `Click` wake pill |
| Close sleeping tabs in scope | `Alt / Option + Click` wake pill |
| Whitelist exact URL | `Shift + Click` **Always** chip |

## Install from Source

1. Clone this repository.
2. Open `chrome://extensions` (Chrome, Helium, Brave, Arc, or Edge).
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the [`v3/`](v3) folder.

## Repository Structure

```text
├── v3/                     # Active Manifest V3 extension (load this folder)
│   ├── manifest.json       # Chromium MV3 manifest
│   ├── schema.json         # Managed storage schema
│   ├── _locales/           # 16 UI localization catalogs
│   ├── data/
│   │   ├── fonts/          # Bundled Space Grotesk variable font
│   │   ├── icons/          # Custom crescent moon PNG & SVG icon set
│   │   ├── popup/          # Hibernation control deck popup
│   │   ├── options/        # Sidebar-navigated Settings page
│   │   └── theme.css       # Shared design tokens & tactile controls
│   └── worker/             # Service worker, discard queue, menus & plug-ins
└── tests/                  # Node unit tests (node:test)
```

## Testing

```bash
node --test tests/*.test.cjs
```

## License

Licensed under the [Mozilla Public License 2.0](LICENSE).

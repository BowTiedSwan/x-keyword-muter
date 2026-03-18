# X Keyword Muter

Bulk mute keywords on X (Twitter) from a sidebar. Paste a list of words or phrases, click a button, and the extension automatically adds each one to your muted keywords list.

X doesn't expose a public API for keyword muting, so this extension automates the process through the browser — navigating to the settings page, filling in each keyword, and clicking Save for you.

## Install

1. Download or clone this repository
2. Open Chrome and go to `chrome://extensions`
3. Enable **Developer mode** (toggle in the top right)
4. Click **Load unpacked**
5. Select the `x-keyword-muter` folder
6. Navigate to [x.com](https://x.com) — the extension icon appears in your toolbar

## Usage

1. Click the extension icon while on x.com — a sidebar opens
2. Paste your keywords, **one per line** (multi-word phrases like `crypto scam` work fine)
3. Click **Mute All Keywords**
4. The extension will process each keyword automatically:
   - Navigates to `x.com/settings/add_muted_keyword`
   - Fills in the keyword
   - Clicks Save
   - Waits, then moves to the next one
5. Progress is shown in real time with per-keyword status

You can click **Stop** at any time to abort.

## How it works

- **Side Panel API** — opens a persistent sidebar that stays open during navigation
- **chrome.scripting.executeScript** — injects code into the settings page to fill the input and click Save
- **React-compatible input handling** — uses the native `HTMLInputElement.prototype.value` setter to bypass React's internal value tracking, then dispatches `input` and `change` events so React enables the Save button
- The extension only activates on `x.com` — the icon is disabled on other sites

## Files

```
x-keyword-muter/
├── manifest.json      Manifest V3 config
├── background.js      Service worker — orchestrates navigation and script injection
├── sidepanel.html     Sidebar UI
├── sidepanel.css      Dark theme matching X aesthetics
├── sidepanel.js       Parses keywords, communicates with background, shows progress
└── icons/             Extension icons (SVG)
```

## Permissions

| Permission | Why |
|---|---|
| `sidePanel` | Opens the keyword input sidebar |
| `activeTab` | Accesses the current tab for navigation |
| `scripting` | Injects code into x.com settings pages |
| `tabs` | Navigates the tab and listens for page load |
| `host_permissions: x.com` | Scoped to x.com only |

## Requirements

- Chrome 114+ (Side Panel API support)
- Must be logged into x.com

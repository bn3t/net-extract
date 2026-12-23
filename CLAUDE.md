# CLAUDE.md

Guidance for Claude Code (claude.ai/code) when working in this repository.

## Project

**URL Regex Extractor** — a Chrome Manifest V3 extension that tests network
request URLs, header values and cookies against user-written regex rules, and
lists the extracted values per tab for copying.

No build step, no package manager, no tests, no dependencies. Everything is
plain JavaScript loaded directly by Chrome. To try a change: `chrome://extensions`
→ Developer mode → Load unpacked → this folder, then hit **Reload** on the
extension card after editing.

## Layout

```
manifest.json        MV3 manifest — webRequest, webNavigation, storage, <all_urls>
background.js        service worker: listeners, matching, per-tab storage, badge
popup.html/css/js    values for the active tab; polls the worker every second
options.html/css/js  rule editor
scripts/package.sh   builds dist/net-extract-<version>.zip from an allow-list
docs/                RELEASING.md, store-listing.md
```

## Architecture notes

- Rules live in `chrome.storage.sync` under `rules`:
  `{ id, name, target, cookieName, pattern, flags, enabled }`. `target` is
  `url`, `request`, `response` or `cookie`; a missing one means `url`.
- Extracted values live in `chrome.storage.session` under `matches_<tabId>`.
  They can be live credentials: never move them to `sync` or `local`, log them,
  or send them anywhere.
- The service worker is short-lived. Durable state goes in storage; in-memory
  maps are only for work in progress.
- Per-tab writes go through `queueTabUpdate()` to avoid read-modify-write races.
- A tab resets on `webNavigation.onCommitted`, which fires *after* the page's own
  request. `navigations` buffers that request's finds, across redirects, so they
  can be replayed after the reset.
- `extraHeaders` is needed for Chrome to expose `Cookie`, `Set-Cookie` and
  `Authorization` headers.
- The `tabs` permission is deliberately absent: only tab ids and events are used.

## Keep in sync

- Rule format: `options.js`, `background.js` and `README.md`.
- New target: also `TARGET_LABELS` in `popup.js` and the select in `options.html`.
- New runtime file: the `PAYLOAD` list in `scripts/package.sh`.
- Permissions or data handling: `PRIVACY.md` and `docs/store-listing.md`.

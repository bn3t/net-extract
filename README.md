# URL Regex Extractor

Chrome extension (Manifest V3) that matches each tab's network request URLs, header values and cookies against configurable regex rules, and lists the extracted values in the popup for easy copying.

## Install (developer mode)

1. Open `chrome://extensions`
2. Enable **Developer mode** (top right)
3. Click **Load unpacked** and select this folder

## Usage

1. Right-click the extension icon → **Options** (or click **⚙ Settings** in the popup)
2. Add rules: a name, a **target**, a regex pattern, and flags (default `gi`)
   - **Target** picks what the pattern scans:
     - **URL** — the request URL
     - **Request header** — each request header value (e.g. `Authorization: Bearer …`)
     - **Response header** — each response header value (e.g. `Set-Cookie`)
     - **Cookie** — the value of one named cookie (exact, case-sensitive **Cookie name** field), read from the `Cookie` request header and `Set-Cookie` response headers. Values are URL-decoded. Leave the pattern empty to take the whole value
   - If the pattern has a capturing group, **group 1** is extracted; otherwise the **full match** is used
   - Examples:
     - URL: `session=([a-zA-Z0-9]+)`
     - JWT from `Authorization` (Request header target): `Bearer\s+([\w-]+\.[\w-]+\.[\w-]+)`
     - Whole `JSESSIONID` cookie (Cookie target): cookie name `JSESSIONID`, empty pattern
     - User id inside a cookie (Cookie target): cookie name `prefs`, pattern `uid:(\d+)`
3. Browse — the extension watches URLs and header values of each tab's requests
4. Click the extension icon to see matched values grouped by rule, with a **Copy** button per value

## Behavior notes

- Rules inspect **URLs** and **header values** (request and response) — request/response **bodies** are never read
- Cookie rules only see cookies that travel over the network (sent in requests or set by responses). A cookie set by page JavaScript shows up once the page sends it on a later request
- Reading header values means the extension can see sensitive tokens (JWTs, cookies, API keys). They live only in `chrome.storage.session` (per tab, cleared on browser close) and are never sent anywhere
- Matches are deduplicated per (rule, value) and kept **per tab**
- A tab's matches reset when it navigates to a new page, keeping what the page's own request found (URL, headers and cookies, including redirect hops such as an SSO callback); nothing is persisted across browser restarts (matches live in `chrome.storage.session`)
- Rules are stored in `chrome.storage.sync` and sync across your Chrome profile
- Requests not tied to a tab (`tabId === -1`) are ignored

## Layout

```
manifest.json       MV3 manifest (webRequest, webNavigation, storage + <all_urls>)
background.js       service worker: request listeners, rule matching, per-tab matches, badge
popup.html/css/js   extracted values for the active tab, Copy and Clear buttons
options.html/css/js rule editor
scripts/package.sh  builds the Chrome Web Store zip into dist/
docs/               release guide and store listing copy
```

Releasing: see [docs/RELEASING.md](docs/RELEASING.md). Privacy policy: [PRIVACY.md](PRIVACY.md).

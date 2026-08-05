# URL Regex Extractor

Chrome extension (Manifest V3) that captures network request URLs of the active tab, matches them against configurable regex rules, and lists the extracted values in the popup for easy copying.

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
   - If the pattern has a capturing group, **group 1** is extracted; otherwise the **full match** is used
   - Examples:
     - URL: `session=([a-zA-Z0-9]+)`
     - JWT from `Authorization` (Request header target): `Bearer\s+([\w-]+\.[\w-]+\.[\w-]+)`
3. Browse — the extension watches URLs and header values of each tab's requests
4. Click the extension icon to see matched values grouped by rule, with a **Copy** button per value

## Behavior notes

- Rules inspect **URLs** and **header values** (request and response) — request/response **bodies** are never read
- Reading header values means the extension can see sensitive tokens (JWTs, cookies, API keys). They live only in `chrome.storage.session` (per tab, cleared on browser close) and are never sent anywhere
- Matches are deduplicated per (rule, value) and kept **per tab**
- A tab's matches reset when it navigates to a new page; nothing is persisted across browser restarts (matches live in `chrome.storage.session`)
- Rules are stored in `chrome.storage.sync` and sync across your Chrome profile
- Requests not tied to a tab (`tabId === -1`) are ignored

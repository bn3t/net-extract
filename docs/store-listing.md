# Chrome Web Store listing — copy & answers

Everything below is meant to be pasted into the Developer Dashboard. Nothing
here is loaded by the extension.

Submit from your registered Chrome Web Store publisher account.

---

## Store listing tab

### Extension name (max 75 chars)

Taken from `name` in `manifest.json`:

```
URL Regex Extractor
```

### Summary / short description (max 132 chars)

Taken from `description` in `manifest.json`:

```
Extracts values from request URLs, headers and cookies with your own regex rules, and lists them per tab for easy copying.
```

### Category

**Developer Tools**

### Language

English

### Detailed description

```
URL Regex Extractor is a developer tool for the values you keep digging out of
the DevTools Network panel: a session ID in a URL, a bearer token in a header,
the value of one cookie. Write a rule once, and the value is one click away.

HOW IT WORKS

Add rules on the Options page. Each rule has a name, a target and a regular
expression. As you browse, the extension tests your rules against each tab's
network requests. Click the toolbar icon to see the extracted values grouped by
rule, each with a Copy button. The icon's badge shows how many were found.

WHAT A RULE CAN LOOK AT

• URL — the request URL
• Request header — each request header value, such as Authorization
• Response header — each response header value
• Cookie — the value of one cookie you name, sent or set over the network

If the pattern has a capturing group, group 1 is extracted; otherwise the full
match is. For a cookie, leave the pattern empty to take the whole value.

GOOD TO KNOW

• Values are deduplicated and kept separately for each tab
• They reset when the tab navigates to a new page, but values found in the page
  request itself, including redirects such as a login callback, are kept
• There are no built-in rules: until you add one, nothing is extracted

PRIVACY

To do its job, the extension needs to see request URLs, headers and cookies on
the sites you visit. These can include sensitive tokens. Everything is processed
in your browser: no servers, no analytics, no telemetry. Extracted values are
held in memory only and are gone when you close the browser. Your rules are saved
with Chrome sync, so don't write secrets into them.

Request and response bodies are never read, and requests are never blocked or
modified.

Open source (MIT): https://github.com/bn3t/net-extract
```

---

## Privacy practices tab

### Single purpose description

```
URL Regex Extractor lets developers extract values from their browser's network
request URLs, headers and cookies, using regular expression rules they write
themselves, and copy those values from the popup. That is its only function.
```

### Permission justifications

**`webRequest`**

```
The extension observes request URLs, request headers and response headers to
test them against the user's own regex rules. This is its core function. It is
used for observation only: requests are never blocked, redirected or modified.
```

**`webNavigation`**

```
Used to detect when a tab's main frame commits a navigation to a new page, so
the values extracted for the previous page can be cleared from that tab's list.
```

**`storage`**

```
chrome.storage.sync saves the user's rules. chrome.storage.session holds the
extracted values for each tab in memory, so they survive service worker restarts
but are gone when the browser closes.
```

**Host permissions (`<all_urls>`)**

```
webRequest only reports requests for hosts the extension has access to. Users
write rules for whichever sites they are developing or debugging, including
local, test and internal hosts and third-party APIs called by a page, so the
hosts cannot be known in advance. Data is processed locally and never
transmitted by the extension.
```

**Remote code:** answer **No, I am not using remote code.**
All JavaScript is bundled in the package. There is no `eval`, no
`new Function`, no `fetch`, no CDN and no third-party library.

### Data usage disclosures

Unlike Form Seeder, do **not** leave this list empty. This extension handles
authentication data and browsing data on every site, and Google's user data FAQ
says disclosure applies even when data is only processed or stored locally.
Check the wording shown in the dashboard when you fill it in.

| Data type | Tick? | Why |
| --- | --- | --- |
| Personally identifiable information | No | |
| Health information | No | |
| Financial and payment information | No | |
| Authentication information | **Yes** | Headers and cookies can hold tokens and session IDs |
| Personal communications | No | |
| Location | No | |
| Web history | **Yes** | Request URLs are read |
| User activity | **Yes** | Network requests are monitored |
| Website content | No | Bodies and page content are never read |

Certifications to tick:

- I do not sell or transfer user data to third parties, outside of the approved use cases
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- I do not use or transfer user data to determine creditworthiness or for lending purposes

### Privacy policy URL

```
https://github.com/bn3t/net-extract/blob/main/PRIVACY.md
```

It must resolve without a login, so push `PRIVACY.md` to `main` first.

---

## Graphic assets you must supply

| Asset | Spec | Required |
| --- | --- | --- |
| Store icon | 128×128 PNG (`icons/icon128.png`) | Yes |
| Screenshot | 1280×800 or 640×400 PNG/JPEG, 1–5 of them | Yes, at least 1 |
| Small promo tile | 440×280 PNG/JPEG | No |
| Marquee promo tile | 1400×560 PNG/JPEG | No |

Screenshots are in `screenshots/`:
`net-extract-01.png` (popup over a demo page) and `net-extract-02.png` (one rule
per target). When retaking them, use dummy values only: never a real token,
cookie or internal host.

---

## Distribution tab

- **Visibility:** see `docs/RELEASING.md` for the tradeoff between Public,
  Unlisted and Private.
- **Regions:** all.
- **Pricing:** free.

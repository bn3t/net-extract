# Privacy Policy — URL Regex Extractor

**Last updated:** 23 December 2026
**Contact:** open an issue at https://github.com/bn3t/net-extract/issues

## Summary

URL Regex Extractor reads the URLs, headers and cookies of your browser's
network requests so it can show you the values matching rules you wrote. That
processing happens inside your browser. The extension has no server, no
analytics and no telemetry, makes no network requests of its own, and never
sends what it reads or extracts to the developer or anyone else.

## What the extension reads

While at least one enabled rule exists, the extension tests the following
against your rules, for requests made by any tab, on any site:

- the request URL
- request header values, including `Authorization` and `Cookie`
- response header values, including `Set-Cookie`

These can contain sensitive data such as session cookies, access tokens and API
keys. The extension never reads request bodies, response bodies or page content.
With no enabled rules, nothing is matched or kept.

## What the extension stores

1. **Extracted values** — only the values matching your rules, with the rule's
   name and target. They are kept per tab in `chrome.storage.session`, which is
   held in memory. They are removed when the tab navigates to a new page, when
   you press **Clear**, when the tab closes, and when the browser closes.
   URLs and headers that match no rule are discarded. While a page is loading,
   its URL and matches are also held briefly in memory.
2. **Your rules** — name, target, cookie name, pattern and flags, saved in
   `chrome.storage.sync`. If Chrome sync is on, **Google** syncs them between
   your own browsers through your Google account, under Google's privacy policy.
   The developer has no access to them. Do not write real secrets into a rule.

Extracted values are never put in synced storage.

## Clipboard

Pressing **Copy** puts that one value on your clipboard, where other
applications may read it. The extension never reads the clipboard.

## Data sharing

None. Nothing is sold, shared or transferred to the developer or third parties.
The only data that leaves your device is your rules, through Chrome's own sync
as described above.

## Removing your data

Use **Clear** in the popup to drop a tab's extracted values, or delete a rule on
the Options page. Removing the extension from `chrome://extensions` deletes its
stored data.

## Permissions and why they exist

| Permission | Why |
| --- | --- |
| `webRequest` | Observe request URLs and headers so your rules can be tested against them. Requests are never blocked or modified. |
| `webNavigation` | Detect when a tab moves to a new page, to reset its extracted values. |
| `storage` | Save your rules, and hold extracted values for the browser session. |
| `<all_urls>` (host access) | Rules apply to whichever sites you are debugging, which the extension cannot know in advance. |

## Limited Use compliance

The extension's use of information received from Google APIs adheres to the
[Chrome Web Store User Data Policy](https://developer.chrome.com/docs/webstore/program-policies/user-data-faq),
including the Limited Use requirements.

## Changes

Any change to this policy will be published in this file in the project
repository, with an updated date at the top.

## Source

URL Regex Extractor is open source (MIT): https://github.com/bn3t/net-extract

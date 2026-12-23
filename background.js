// Service worker: listens to network requests, matches URLs and header values
// against user-defined regex rules, and stores matches per tab in
// chrome.storage.session so results survive service-worker restarts
// (MV3 workers are short-lived).

const STORAGE_KEY_RULES = "rules";

// A rule's "target" decides what strings it is tested against:
//   "url"      -> the request URL
//   "request"  -> each request header value
//   "response" -> each response header value
//   "cookie"   -> the value of the cookie named `cookieName`, taken from the
//                 Cookie request header and Set-Cookie response headers
const VALID_TARGETS = ["url", "request", "response", "cookie"];

// --- Rules cache -----------------------------------------------------------

// [{ id, name, target, cookieName, regex }] or null when unloaded. For cookie
// rules `regex` is null when the pattern is empty (take the whole value).
let compiledRules = null;

async function loadRules() {
  const data = await chrome.storage.sync.get(STORAGE_KEY_RULES);
  const rules = Array.isArray(data[STORAGE_KEY_RULES]) ? data[STORAGE_KEY_RULES] : [];
  compiledRules = [];
  for (const rule of rules) {
    if (!rule.enabled) continue;
    const target = VALID_TARGETS.includes(rule.target) ? rule.target : "url";
    if (target === "cookie" && !rule.cookieName) continue;
    try {
      compiledRules.push({
        id: rule.id,
        name: rule.name,
        target,
        cookieName: target === "cookie" ? rule.cookieName : undefined,
        regex:
          target === "cookie" && !rule.pattern
            ? null
            : new RegExp(rule.pattern, rule.flags || ""),
      });
    } catch (e) {
      // Invalid regex saved somehow — skip it rather than break matching.
    }
  }
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "sync" && changes[STORAGE_KEY_RULES]) {
    loadRules();
  }
});

async function getRulesForTarget(target) {
  if (compiledRules === null) {
    await loadRules();
  }
  return compiledRules.filter((r) => r.target === target);
}

// --- Per-tab match storage (chrome.storage.session) ------------------------

function tabKey(tabId) {
  return "matches_" + tabId;
}

async function getTabMatches(tabId) {
  const key = tabKey(tabId);
  const data = await chrome.storage.session.get(key);
  // Shape: { [ruleId]: { name: string, target: string, values: string[] } }
  return data[key] || {};
}

async function setTabMatches(tabId, matches) {
  await chrome.storage.session.set({ [tabKey(tabId)]: matches });
  updateBadge(tabId, matches);
}

async function clearTabMatches(tabId) {
  await chrome.storage.session.remove(tabKey(tabId));
  updateBadge(tabId, {});
}

// --- Toolbar badge ---------------------------------------------------------

function countValues(matches) {
  let n = 0;
  for (const ruleId of Object.keys(matches)) {
    n += matches[ruleId].values.length;
  }
  return n;
}

// Show the total number of extracted values for a tab on the toolbar icon.
// Badge text is scoped to the tab, so each tab shows its own count.
function updateBadge(tabId, matches) {
  if (tabId === undefined || tabId < 0) return;
  const count = countValues(matches);
  chrome.action.setBadgeText({
    tabId,
    text: count > 0 ? String(count) : "",
  });
  chrome.action.setBadgeBackgroundColor({ tabId, color: "#2563eb" });
}

// --- Matching --------------------------------------------------------------

function extractValues(regex, text) {
  const values = [];
  if (regex.global) {
    for (const m of text.matchAll(regex)) {
      values.push(m[1] !== undefined ? m[1] : m[0]);
    }
  } else {
    const m = text.match(regex);
    if (m) {
      values.push(m[1] !== undefined ? m[1] : m[0]);
    }
  }
  return values;
}

// Serialize per-tab updates to avoid read-modify-write races between
// overlapping async handlers for the same tab.
const pendingWrites = new Map(); // tabId -> Promise

function queueTabUpdate(tabId, updateFn) {
  const prev = pendingWrites.get(tabId) || Promise.resolve();
  const next = prev.then(updateFn).catch(() => {});
  pendingWrites.set(tabId, next);
  next.finally(() => {
    if (pendingWrites.get(tabId) === next) pendingWrites.delete(tabId);
  });
  return next;
}

// --- Main-frame navigation buffer -----------------------------------------
// Everything a tab's main-frame request finds (URL, headers, cookies — across
// redirect hops) arrives *before* webNavigation.onCommitted resets the tab.
// It is kept here so onCommitted can replay it after the reset.
const navigations = new Map(); // tabId -> { requestId, url, found: [{ rule, value }] }

function trackNavigation(details) {
  const nav = navigations.get(details.tabId);
  if (nav && nav.requestId === details.requestId) {
    nav.url = details.url; // redirect hop of the same navigation
  } else {
    navigations.set(details.tabId, {
      requestId: details.requestId,
      url: details.url,
      found: [],
    });
  }
}

function withoutHash(url) {
  return url.split("#")[0];
}

// Test the given rules against every string in `texts`, then merge any new
// values into the tab's stored matches.
async function processStrings(details, rules, texts) {
  if (rules.length === 0 || texts.length === 0) return;

  const found = [];
  for (const rule of rules) {
    for (const text of texts) {
      if (typeof text !== "string" || text.length === 0) continue;
      rule.regex.lastIndex = 0;
      for (const value of extractValues(rule.regex, text)) {
        found.push({ rule, value });
      }
    }
  }
  await mergeFound(details, found);
}

// Apply cookie rules to parsed cookies: each rule only looks at the value of
// the cookie with its exact (case-sensitive) name.
async function processCookies(details, rules, cookies) {
  if (rules.length === 0 || cookies.length === 0) return;

  const found = [];
  for (const rule of rules) {
    for (const cookie of cookies) {
      if (cookie.name !== rule.cookieName || cookie.value.length === 0) continue;
      if (rule.regex === null) {
        found.push({ rule, value: cookie.value });
        continue;
      }
      rule.regex.lastIndex = 0;
      for (const value of extractValues(rule.regex, cookie.value)) {
        if (value) found.push({ rule, value }); // skip empty matches (e.g. ".*")
      }
    }
  }
  await mergeFound(details, found);
}

// Merge [{ rule, value }] into the tab's stored matches. Main-frame matches
// are also buffered for replay after the navigation commits.
async function mergeFound(details, found) {
  if (found.length === 0) return;
  const tabId = details.tabId;

  if (details.type === "main_frame") {
    const nav = navigations.get(tabId);
    if (nav && nav.requestId === details.requestId) nav.found.push(...found);
  }

  await queueTabUpdate(tabId, async () => {
    const matches = await getTabMatches(tabId);
    if (addFound(matches, found)) {
      await setTabMatches(tabId, matches);
    }
  });
}

// Add [{ rule, value }] to a matches object; returns true if anything new.
function addFound(matches, found) {
  let changed = false;
  for (const { rule, value } of found) {
    let entry = matches[rule.id];
    if (!entry) {
      entry = { name: rule.name, target: rule.target, values: [] };
      matches[rule.id] = entry;
    }
    entry.name = rule.name; // keep fresh if the rule was renamed
    entry.target = rule.target;
    if (!entry.values.includes(value)) {
      entry.values.push(value);
      changed = true;
    }
  }
  return changed;
}

function headerValues(headers) {
  if (!Array.isArray(headers)) return [];
  const out = [];
  for (const h of headers) {
    if (typeof h.value === "string") out.push(h.value);
  }
  return out;
}

function decodeCookieValue(value) {
  try {
    return decodeURIComponent(value);
  } catch (e) {
    return value; // not valid percent-encoding — keep it raw
  }
}

// "name=value" -> { name, value }, or null for a pair without "=".
function parseCookiePair(pair) {
  const eq = pair.indexOf("=");
  if (eq === -1) return null;
  const name = pair.slice(0, eq).trim();
  if (!name) return null;
  return { name, value: decodeCookieValue(pair.slice(eq + 1).trim()) };
}

// Cookie request header: "a=1; b=2" -> [{ name, value }, ...]
function requestCookies(headers) {
  if (!Array.isArray(headers)) return [];
  const out = [];
  for (const h of headers) {
    if (typeof h.value !== "string" || h.name.toLowerCase() !== "cookie") continue;
    for (const pair of h.value.split(";")) {
      const cookie = parseCookiePair(pair);
      if (cookie) out.push(cookie);
    }
  }
  return out;
}

// Set-Cookie response headers: "a=1; Path=/; HttpOnly" -> { name: "a", value: "1" }
// (attributes after the first ";" are ignored).
function responseCookies(headers) {
  if (!Array.isArray(headers)) return [];
  const out = [];
  for (const h of headers) {
    if (typeof h.value !== "string" || h.name.toLowerCase() !== "set-cookie") continue;
    // Chrome may fold several Set-Cookie headers into one value separated by
    // newlines.
    for (const line of h.value.split("\n")) {
      const cookie = parseCookiePair(line.split(";")[0]);
      if (cookie) out.push(cookie);
    }
  }
  return out;
}

// --- Event listeners -------------------------------------------------------

chrome.webRequest.onBeforeRequest.addListener(
  (details) => {
    if (details.tabId === -1) return; // requests not tied to a tab (SW, etc.)
    if (details.type === "main_frame") trackNavigation(details);
    getRulesForTarget("url").then((rules) =>
      processStrings(details, rules, [details.url])
    );
  },
  { urls: ["<all_urls>"] }
);

chrome.webRequest.onBeforeSendHeaders.addListener(
  (details) => {
    if (details.tabId === -1) return;
    getRulesForTarget("request").then((rules) =>
      processStrings(details, rules, headerValues(details.requestHeaders))
    );
    getRulesForTarget("cookie").then((rules) =>
      processCookies(details, rules, requestCookies(details.requestHeaders))
    );
  },
  { urls: ["<all_urls>"] },
  ["requestHeaders", "extraHeaders"]
);

chrome.webRequest.onHeadersReceived.addListener(
  (details) => {
    if (details.tabId === -1) return;
    getRulesForTarget("response").then((rules) =>
      processStrings(details, rules, headerValues(details.responseHeaders))
    );
    getRulesForTarget("cookie").then((rules) =>
      processCookies(details, rules, responseCookies(details.responseHeaders))
    );
  },
  { urls: ["<all_urls>"] },
  ["responseHeaders", "extraHeaders"]
);

// Reset a tab's history when its main frame navigates to a new page.
chrome.webNavigation.onCommitted.addListener((details) => {
  if (details.frameId !== 0) return;
  const nav = navigations.get(details.tabId);
  navigations.delete(details.tabId);
  // Only replay the buffer if it belongs to this commit; a commit without a
  // network request (e.g. back/forward cache) would otherwise pick up a stale
  // buffer from an earlier navigation that never committed (e.g. a download).
  const buffered =
    nav && withoutHash(nav.url) === withoutHash(details.url) ? nav.found : null;

  queueTabUpdate(details.tabId, async () => {
    await clearTabMatches(details.tabId);
    let found = buffered;
    if (!found) {
      // No buffered request: re-run URL rules on the committed URL.
      found = [];
      for (const rule of await getRulesForTarget("url")) {
        rule.regex.lastIndex = 0;
        for (const value of extractValues(rule.regex, details.url)) {
          found.push({ rule, value });
        }
      }
    }
    const matches = {};
    if (addFound(matches, found)) {
      await setTabMatches(details.tabId, matches);
    }
  });
});

chrome.tabs.onRemoved.addListener((tabId) => {
  navigations.delete(tabId);
  clearTabMatches(tabId);
});

// Re-apply the badge for the newly active tab in case the service worker was
// restarted (per-tab badge text does not survive a worker restart).
chrome.tabs.onActivated.addListener((activeInfo) => {
  getTabMatches(activeInfo.tabId).then((matches) =>
    updateBadge(activeInfo.tabId, matches)
  );
});

// --- Messaging (popup asks for the active tab's matches) -------------------

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message && message.type === "getMatches") {
    getTabMatches(message.tabId).then((matches) => sendResponse({ matches }));
    return true; // async response
  }
  if (message && message.type === "clearMatches") {
    queueTabUpdate(message.tabId, () => clearTabMatches(message.tabId)).then(() =>
      sendResponse({ ok: true })
    );
    return true;
  }
});

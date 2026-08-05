// Service worker: listens to network requests, matches URLs and header values
// against user-defined regex rules, and stores matches per tab in
// chrome.storage.session so results survive service-worker restarts
// (MV3 workers are short-lived).

const STORAGE_KEY_RULES = "rules";

// A rule's "target" decides what strings it is tested against:
//   "url"      -> the request URL
//   "request"  -> each request header value
//   "response" -> each response header value
const VALID_TARGETS = ["url", "request", "response"];

// --- Rules cache -----------------------------------------------------------

let compiledRules = null; // [{ id, name, target, regex }] or null when unloaded

async function loadRules() {
  const data = await chrome.storage.sync.get(STORAGE_KEY_RULES);
  const rules = Array.isArray(data[STORAGE_KEY_RULES]) ? data[STORAGE_KEY_RULES] : [];
  compiledRules = [];
  for (const rule of rules) {
    if (!rule.enabled) continue;
    const target = VALID_TARGETS.includes(rule.target) ? rule.target : "url";
    try {
      compiledRules.push({
        id: rule.id,
        name: rule.name,
        target,
        regex: new RegExp(rule.pattern, rule.flags || ""),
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

// Test the given rules against every string in `texts`, then merge any new
// values into the tab's stored matches.
async function processStrings(tabId, rules, texts) {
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
  if (found.length === 0) return;

  await queueTabUpdate(tabId, async () => {
    const matches = await getTabMatches(tabId);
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
    if (changed) {
      await setTabMatches(tabId, matches);
    }
  });
}

function headerValues(headers) {
  if (!Array.isArray(headers)) return [];
  const out = [];
  for (const h of headers) {
    if (typeof h.value === "string") out.push(h.value);
  }
  return out;
}

// --- Event listeners -------------------------------------------------------

chrome.webRequest.onBeforeRequest.addListener(
  (details) => {
    if (details.tabId === -1) return; // requests not tied to a tab (SW, etc.)
    getRulesForTarget("url").then((rules) =>
      processStrings(details.tabId, rules, [details.url])
    );
  },
  { urls: ["<all_urls>"] }
);

chrome.webRequest.onBeforeSendHeaders.addListener(
  (details) => {
    if (details.tabId === -1) return;
    getRulesForTarget("request").then((rules) =>
      processStrings(details.tabId, rules, headerValues(details.requestHeaders))
    );
  },
  { urls: ["<all_urls>"] },
  ["requestHeaders", "extraHeaders"]
);

chrome.webRequest.onHeadersReceived.addListener(
  (details) => {
    if (details.tabId === -1) return;
    getRulesForTarget("response").then((rules) =>
      processStrings(details.tabId, rules, headerValues(details.responseHeaders))
    );
  },
  { urls: ["<all_urls>"] },
  ["responseHeaders", "extraHeaders"]
);

// Reset a tab's history when its main frame navigates to a new page.
chrome.webNavigation.onCommitted.addListener((details) => {
  if (details.frameId !== 0) return;
  queueTabUpdate(details.tabId, async () => {
    await clearTabMatches(details.tabId);
    // The navigation's URL was captured just before the commit; re-process it
    // for URL-target rules so it isn't lost by the reset. (Header events for
    // the new document fire after the commit, so they need no replay here.)
    const rules = (await getRulesForTarget("url"));
    const matches = {};
    for (const rule of rules) {
      rule.regex.lastIndex = 0;
      for (const value of extractValues(rule.regex, details.url)) {
        let entry = matches[rule.id];
        if (!entry) {
          entry = { name: rule.name, target: rule.target, values: [] };
          matches[rule.id] = entry;
        }
        if (!entry.values.includes(value)) entry.values.push(value);
      }
    }
    if (Object.keys(matches).length > 0) {
      await setTabMatches(details.tabId, matches);
    }
  });
});

chrome.tabs.onRemoved.addListener((tabId) => {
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

// Popup: shows extracted values for the active tab, grouped by rule.
// Polls the background service worker every second while open.

const contentEl = document.getElementById("content");

const TARGET_LABELS = {
  url: "URL",
  request: "Req header",
  response: "Resp header",
  cookie: "Cookie",
};

let activeTabId = null;
let lastRendered = ""; // JSON snapshot to avoid re-rendering identical data

document.getElementById("open-options").addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

document.getElementById("clear").addEventListener("click", async () => {
  if (activeTabId === null) return;
  await chrome.runtime.sendMessage({ type: "clearMatches", tabId: activeTabId });
  lastRendered = "";
  refresh();
});

async function getActiveTabId() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return tab ? tab.id : null;
}

async function hasAnyRules() {
  const data = await chrome.storage.sync.get("rules");
  return Array.isArray(data.rules) && data.rules.length > 0;
}

function renderEmpty(rulesExist) {
  contentEl.innerHTML = "";
  const p = document.createElement("p");
  p.className = "empty";
  p.textContent = "No matches yet.";
  if (!rulesExist) {
    p.textContent = "No rules configured. ";
    const link = document.createElement("a");
    link.href = "#";
    link.textContent = "Open settings to add one.";
    link.addEventListener("click", (e) => {
      e.preventDefault();
      chrome.runtime.openOptionsPage();
    });
    p.appendChild(link);
  }
  contentEl.appendChild(p);
}

function renderMatches(matches) {
  contentEl.innerHTML = "";
  for (const ruleId of Object.keys(matches)) {
    const entry = matches[ruleId];
    if (!entry.values.length) continue;

    const group = document.createElement("div");
    group.className = "group";

    const title = document.createElement("h2");
    title.textContent = entry.name || "(unnamed rule)";
    const badge = document.createElement("span");
    badge.className = "badge";
    badge.textContent = TARGET_LABELS[entry.target] || "URL";
    title.appendChild(badge);
    group.appendChild(title);

    for (const value of entry.values) {
      group.appendChild(renderMatchRow(value));
    }
    contentEl.appendChild(group);
  }
}

function renderMatchRow(value) {
  const row = document.createElement("div");
  row.className = "match";

  const valueEl = document.createElement("span");
  valueEl.className = "value";
  valueEl.textContent = value;
  valueEl.title = value;

  const copyBtn = document.createElement("button");
  copyBtn.className = "copy";
  copyBtn.textContent = "Copy";
  copyBtn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(value);
      copyBtn.textContent = "Copied ✓";
      copyBtn.classList.add("copied");
      setTimeout(() => {
        copyBtn.textContent = "Copy";
        copyBtn.classList.remove("copied");
      }, 1000);
    } catch (e) {
      copyBtn.textContent = "Failed";
      setTimeout(() => (copyBtn.textContent = "Copy"), 1000);
    }
  });

  row.appendChild(valueEl);
  row.appendChild(copyBtn);
  return row;
}

async function refresh() {
  if (activeTabId === null) {
    activeTabId = await getActiveTabId();
    if (activeTabId === null) return;
  }

  let response;
  try {
    response = await chrome.runtime.sendMessage({
      type: "getMatches",
      tabId: activeTabId,
    });
  } catch (e) {
    return; // service worker may be restarting; try again on next poll
  }

  const matches = (response && response.matches) || {};
  const snapshot = JSON.stringify(matches);
  if (snapshot === lastRendered) return; // nothing new, keep DOM stable
  lastRendered = snapshot;

  const hasMatches = Object.values(matches).some((e) => e.values.length > 0);
  if (hasMatches) {
    renderMatches(matches);
  } else {
    renderEmpty(await hasAnyRules());
  }
}

refresh();
setInterval(refresh, 1000);

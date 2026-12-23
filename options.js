// Options page: CRUD for regex rules stored in chrome.storage.sync.

const STORAGE_KEY = "rules";
const DEFAULT_FLAGS = "gi";

const listEl = document.getElementById("rules-list");
const template = document.getElementById("rule-template");

let rules = [];

async function loadRules() {
  const data = await chrome.storage.sync.get(STORAGE_KEY);
  rules = Array.isArray(data[STORAGE_KEY]) ? data[STORAGE_KEY] : [];
}

async function saveRules() {
  // Only persist rules whose regex compiles; invalid ones stay in the UI
  // with an inline error but are not saved.
  const valid = rules.filter((r) => validateRule(r) === null);
  await chrome.storage.sync.set({ [STORAGE_KEY]: valid });
}

// Returns an error message string, or null if the rule can be saved.
function validateRule(rule) {
  if (rule.target === "cookie") {
    if (!rule.cookieName) return "Cookie name is empty";
    if (!rule.pattern) return null; // empty pattern = whole cookie value
  }
  return validateRegex(rule.pattern, rule.flags);
}

// Returns an error message string, or null if the regex is valid.
function validateRegex(pattern, flags) {
  if (!pattern) return "Pattern is empty";
  try {
    new RegExp(pattern, flags || "");
    return null;
  } catch (e) {
    return e.message;
  }
}

function render() {
  listEl.innerHTML = "";
  for (const rule of rules) {
    listEl.appendChild(renderRule(rule));
  }
  if (rules.length === 0) {
    const empty = document.createElement("p");
    empty.className = "hint";
    empty.textContent = "No rules yet. Click “+ Add rule” to create one.";
    listEl.appendChild(empty);
  }
}

function renderRule(rule) {
  const node = template.content.firstElementChild.cloneNode(true);
  const enabledEl = node.querySelector(".rule-enabled");
  const nameEl = node.querySelector(".rule-name");
  const targetEl = node.querySelector(".rule-target");
  const cookieNameEl = node.querySelector(".rule-cookie-name");
  const patternEl = node.querySelector(".rule-pattern");
  const flagsEl = node.querySelector(".rule-flags");
  const deleteEl = node.querySelector(".rule-delete");
  const errorEl = node.querySelector(".rule-error");

  enabledEl.checked = rule.enabled;
  nameEl.value = rule.name;
  targetEl.value = rule.target || "url";
  cookieNameEl.value = rule.cookieName || "";
  patternEl.value = rule.pattern;
  flagsEl.value = rule.flags;
  node.classList.toggle("disabled", !rule.enabled);

  function updateValidation() {
    const isCookie = rule.target === "cookie";
    cookieNameEl.hidden = !isCookie;
    patternEl.placeholder = isCookie
      ? "Pattern (optional — empty takes the whole value)"
      : "Pattern (e.g. session=([a-zA-Z0-9]+))";

    const error = validateRule(rule);
    const nameError = isCookie && !rule.cookieName;
    cookieNameEl.classList.toggle("invalid", nameError);
    const regexError = error !== null && !nameError;
    patternEl.classList.toggle("invalid", regexError);
    flagsEl.classList.toggle("invalid", regexError && rule.pattern !== "");
    errorEl.hidden = error === null;
    errorEl.textContent = error || "";
  }

  enabledEl.addEventListener("change", () => {
    rule.enabled = enabledEl.checked;
    node.classList.toggle("disabled", !rule.enabled);
    saveRules();
  });

  nameEl.addEventListener("input", () => {
    rule.name = nameEl.value;
    saveRules();
  });

  targetEl.addEventListener("change", () => {
    rule.target = targetEl.value;
    updateValidation();
    saveRules();
  });

  cookieNameEl.addEventListener("input", () => {
    rule.cookieName = cookieNameEl.value.trim();
    updateValidation();
    saveRules();
  });

  patternEl.addEventListener("input", () => {
    rule.pattern = patternEl.value;
    updateValidation();
    saveRules();
  });

  flagsEl.addEventListener("input", () => {
    rule.flags = flagsEl.value;
    updateValidation();
    saveRules();
  });

  deleteEl.addEventListener("click", () => {
    rules = rules.filter((r) => r.id !== rule.id);
    saveRules();
    render();
  });

  updateValidation();
  return node;
}

document.getElementById("add-rule").addEventListener("click", () => {
  rules.push({
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    name: "",
    target: "url",
    pattern: "",
    flags: DEFAULT_FLAGS,
    enabled: true,
  });
  render();
  const inputs = listEl.querySelectorAll(".rule-name");
  if (inputs.length) inputs[inputs.length - 1].focus();
});

loadRules().then(render);

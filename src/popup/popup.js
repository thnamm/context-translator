const {
  SUPPORTED_LANGUAGES,
  PURPOSE_PRESETS,
  DEFAULT_SETTINGS,
  I18N
} = globalThis.ContextLensConfig;

const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const darkMedia = window.matchMedia("(prefers-color-scheme: dark)");

let currentUiLang = DEFAULT_SETTINGS.uiLang;
let currentThemePref = DEFAULT_SETTINGS.theme;
let vocabCache = [];

// Elements
const targetLangSelect = document.getElementById("target-lang");
const autoReverseCheckbox = document.getElementById("auto-reverse");
const reverseLangSelect = document.getElementById("reverse-lang");
const purposeSelect = document.getElementById("purpose");
const customDomainInput = document.getElementById("custom-domain");
const themeSelect = document.getElementById("theme");
const memoryTtlSelect = document.getElementById("memory-ttl");
const clearMemoryBtn = document.getElementById("clear-memory");
const memoryStatsEl = document.getElementById("memory-stats");
const showFloatingCheckbox = document.getElementById("show-floating");
const saveGeneralBtn = document.getElementById("save-general-btn");
const generalStatus = document.getElementById("general-status");

const engineModeSelect = document.getElementById("engine-mode");
const aiProvidersBox = document.getElementById("ai-providers-box");
const providerModeSelect = document.getElementById("provider-mode");
const apiKeyInput = document.getElementById("api-key");
const toggleKeyBtn = document.getElementById("toggle-key");
const modelSelect = document.getElementById("model");
const customModelInput = document.getElementById("custom-model");
const refreshModelsBtn = document.getElementById("refresh-models");
const groqKeyInput = document.getElementById("groq-key");
const toggleGroqBtn = document.getElementById("toggle-groq");
const ollamaUrlInput = document.getElementById("ollama-url");
const ollamaModelInput = document.getElementById("ollama-model");
const saveAiBtn = document.getElementById("save-ai-btn");
const testBtn = document.getElementById("test-btn");
const aiStatus = document.getElementById("ai-status");

const vocabCountEl = document.getElementById("vocab-count");
const vocabListEl = document.getElementById("vocab-list");
const vocabSearchEl = document.getElementById("vocab-search");
const exportMdBtn = document.getElementById("export-md");

function t(key) {
  const dict = I18N[currentUiLang] || I18N.vi;
  return dict[key] || I18N.en[key] || key;
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function isBlockedModel(m) {
  const id = String(m || "").toLowerCase().trim();
  return !id || id === "gemini-2.5-flash" || id.includes("-pro") || id.includes("-ultra");
}

function applyTheme(themePref) {
  currentThemePref = themePref || "auto";
  const effective =
    currentThemePref === "light"
      ? "light"
      : currentThemePref === "dark"
        ? "dark"
        : darkMedia.matches
          ? "dark"
          : "light";
  document.documentElement.setAttribute("data-theme", effective);
}

darkMedia.addEventListener?.("change", () => applyTheme(currentThemePref));

function populateLanguageSelects() {
  const opts = SUPPORTED_LANGUAGES.map(
    (l) => `<option value="${escapeHtml(l.code)}">${escapeHtml(l.name)} (${escapeHtml(l.englishName)})</option>`
  ).join("");
  const prevTarget = targetLangSelect.value;
  const prevReverse = reverseLangSelect.value;
  targetLangSelect.innerHTML = opts;
  reverseLangSelect.innerHTML = opts;
  if (prevTarget) targetLangSelect.value = prevTarget;
  if (prevReverse) reverseLangSelect.value = prevReverse;
}

function populatePurposeSelect() {
  const prev = purposeSelect.value;
  purposeSelect.innerHTML = PURPOSE_PRESETS.map((p) => {
    const label = currentUiLang === "en" ? p.labelEn : p.labelVi;
    return `<option value="${escapeHtml(p.id)}">${escapeHtml(label)}</option>`;
  }).join("");
  if (prev) purposeSelect.value = prev;
}

function applyTranslations() {
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (key) el.textContent = t(key);
  });
  customDomainInput.placeholder = t("placeholderCustomDomain");
  vocabSearchEl.placeholder = t("searchVocab");

  document.querySelectorAll(".ui-lang-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.uilang === currentUiLang);
  });

  populatePurposeSelect();
  refreshMemoryStats();
  renderVocab(vocabSearchEl.value);
}

function showStatus(el, text, type = "ok") {
  el.textContent = text;
  el.className = `status ${type}`;
}

// UI language toggle
document.querySelectorAll(".ui-lang-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    currentUiLang = btn.dataset.uilang;
    chrome.storage.local.set({ uiLang: currentUiLang });
    applyTranslations();
  });
});

// Tabs switching
document.querySelectorAll(".tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
    btn.classList.add("active");
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
    if (btn.dataset.tab === "vocab") loadVocab();
  });
});

themeSelect.addEventListener("change", () => {
  applyTheme(themeSelect.value);
});

purposeSelect.addEventListener("change", () => {
  customDomainInput.style.display = purposeSelect.value === "custom" ? "block" : "none";
});

engineModeSelect.addEventListener("change", () => {
  aiProvidersBox.style.opacity = engineModeSelect.value === "free" ? "0.5" : "1";
});

toggleKeyBtn.addEventListener("click", () => {
  apiKeyInput.type = apiKeyInput.type === "password" ? "text" : "password";
});

toggleGroqBtn.addEventListener("click", () => {
  groqKeyInput.type = groqKeyInput.type === "password" ? "text" : "password";
});

function getSelectedModel() {
  if (modelSelect.value === "__custom__") {
    return customModelInput.value.trim() || DEFAULT_GEMINI_MODEL;
  }
  return modelSelect.value || DEFAULT_GEMINI_MODEL;
}

function applyModelToSelect(modelName) {
  const clean = isBlockedModel(modelName) ? DEFAULT_GEMINI_MODEL : modelName;
  const exists = Array.from(modelSelect.options).some((opt) => opt.value === clean);
  if (exists) {
    modelSelect.value = clean;
    customModelInput.style.display = "none";
  } else {
    modelSelect.value = "__custom__";
    customModelInput.value = clean;
    customModelInput.style.display = "block";
  }
}

modelSelect.addEventListener("change", () => {
  customModelInput.style.display = modelSelect.value === "__custom__" ? "block" : "none";
});

refreshModelsBtn.addEventListener("click", () => {
  const key = apiKeyInput.value.trim();
  if (!key) {
    showStatus(aiStatus, "Missing Gemini API Key", "err");
    return;
  }
  showStatus(aiStatus, "...", "ok");
  refreshModelsBtn.disabled = true;

  chrome.runtime.sendMessage({ type: "LIST_MODELS", payload: { apiKey: key } }, (res) => {
    refreshModelsBtn.disabled = false;
    if (chrome.runtime.lastError || !res || !res.ok) {
      showStatus(aiStatus, res?.error || "Error", "err");
      return;
    }
    const models = res.data.models || [];
    if (!models.length) return;

    const current = getSelectedModel();
    modelSelect.innerHTML =
      models.map((m) => `<option value="${escapeHtml(m)}">${escapeHtml(m)}</option>`).join("") +
      `<option value="__custom__">${escapeHtml(t("customModelOpt"))}</option>`;

    modelSelect.value = models.includes(current) ? current : models[0];
    customModelInput.style.display = "none";
    showStatus(aiStatus, `OK (${models.length} models)`, "ok");
  });
});

function refreshMemoryStats() {
  chrome.runtime.sendMessage({ type: "GET_MEMORY_STATS" }, (res) => {
    if (chrome.runtime.lastError || !res || !res.ok || res.entryCount === 0) {
      memoryStatsEl.textContent = t("memEmpty");
      return;
    }
    memoryStatsEl.textContent = t("memStats")
      .replace("{entries}", String(res.entryCount))
      .replace("{words}", String(res.wordCount));
  });
}

clearMemoryBtn.addEventListener("click", () => {
  chrome.runtime.sendMessage({ type: "CLEAR_MEMORY" }, () => {
    refreshMemoryStats();
    showStatus(generalStatus, t("memCleared"), "ok");
  });
});

function gatherSettings() {
  let targetLang = targetLangSelect.value || "vi";
  let reverseLang = reverseLangSelect.value || "en";
  if (reverseLang === targetLang) {
    reverseLang = targetLang === "en" ? "vi" : "en";
  }

  return {
    uiLang: currentUiLang,
    theme: themeSelect.value || "auto",
    targetLang,
    reverseLang,
    autoReverse: autoReverseCheckbox.checked,
    purposeId: purposeSelect.value || "general",
    customDomain: customDomainInput.value.trim(),
    engineMode: engineModeSelect.value || "smart",
    providerMode: providerModeSelect.value || "auto",
    apiKey: apiKeyInput.value.trim(),
    groqApiKey: groqKeyInput.value.trim(),
    model: getSelectedModel(),
    ollamaUrl: ollamaUrlInput.value.trim() || "http://localhost:11434",
    ollamaModel: ollamaModelInput.value.trim() || "qwen2.5:7b",
    memoryTtlMinutes: Number(memoryTtlSelect.value) || 90,
    showFloatingButton: showFloatingCheckbox.checked
  };
}

saveGeneralBtn.addEventListener("click", () => {
  const s = gatherSettings();
  chrome.storage.local.set(s, () => {
    showStatus(generalStatus, t("savedToast"), "ok");
  });
});

saveAiBtn.addEventListener("click", () => {
  const s = gatherSettings();
  chrome.storage.local.set(s, () => {
    showStatus(aiStatus, t("savedToast"), "ok");
  });
});

testBtn.addEventListener("click", () => {
  const s = gatherSettings();
  if (s.engineMode === "free" || (s.providerMode !== "ollama" && !s.apiKey && !s.groqApiKey)) {
    showStatus(aiStatus, t("noKeyNeededMsg"), "ok");
    return;
  }
  showStatus(aiStatus, t("testingAI"), "ok");
  testBtn.disabled = true;

  chrome.runtime.sendMessage({ type: "TEST_API", payload: s }, (res) => {
    testBtn.disabled = false;
    if (chrome.runtime.lastError) {
      showStatus(aiStatus, "Worker error", "err");
      return;
    }
    if (res && res.ok) {
      chrome.storage.local.set(s);
      showStatus(aiStatus, `OK: ${res.data.summary}`, "ok");
    } else {
      showStatus(aiStatus, res?.error === "NO_AI_KEY" ? t("noKeyNeededMsg") : `Error: ${res?.error}`, "err");
    }
  });
});

function renderVocab(filter = "") {
  const q = filter.trim().toLowerCase();
  const items = q
    ? vocabCache.filter(
        (x) =>
          (x.selectedText || "").toLowerCase().includes(q) ||
          (x.translation || "").toLowerCase().includes(q) ||
          (x.explanation || "").toLowerCase().includes(q)
      )
    : vocabCache;

  vocabCountEl.textContent = String(vocabCache.length);

  if (items.length === 0) {
    vocabListEl.innerHTML = `<div class="vocab-empty">${escapeHtml(t("emptyVocab"))}</div>`;
    return;
  }

  vocabListEl.innerHTML = items
    .map(
      (item) => `
      <div class="vocab-item" data-id="${escapeHtml(item.id)}">
        <div class="vocab-top">
          <div class="vocab-src">${escapeHtml(item.selectedText)}</div>
          <button class="vocab-del" title="Delete" data-id="${escapeHtml(item.id)}">✕</button>
        </div>
        <div class="vocab-trans">${escapeHtml(item.translation)}</div>
        ${item.explanation ? `<div class="vocab-exp">${escapeHtml(item.explanation)}</div>` : ""}
        ${
          item.pageUrl
            ? `<a class="vocab-link" href="${escapeHtml(item.pageUrl)}" target="_blank" rel="noopener">${escapeHtml(item.pageTitle || item.pageUrl)}</a>`
            : ""
        }
      </div>
    `
    )
    .join("");

  vocabListEl.querySelectorAll(".vocab-del").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.id;
      vocabCache = vocabCache.filter((x) => x.id !== id);
      chrome.storage.local.set({ vocabList: vocabCache }, () => {
        renderVocab(vocabSearchEl.value);
      });
    });
  });
}

function loadVocab() {
  chrome.storage.local.get(["vocabList"], (res) => {
    vocabCache = Array.isArray(res.vocabList) ? res.vocabList : [];
    renderVocab(vocabSearchEl.value);
  });
}

vocabSearchEl.addEventListener("input", () => renderVocab(vocabSearchEl.value));

exportMdBtn.addEventListener("click", () => {
  if (vocabCache.length === 0) return;
  const lines = [
    "# ContextLens — Saved Vocabulary",
    "",
    ...vocabCache.flatMap((item) =>
      [
        `## ${item.selectedText}`,
        `- **Translation (${item.targetLang || "vi"}):** ${item.translation}`,
        item.explanation ? `- **Note:** ${item.explanation}` : null,
        item.contextSentence || item.contextSentenceVi
          ? `- **Context:** ${item.contextSentence || item.contextSentenceVi}`
          : null,
        item.pageUrl ? `- **Source:** [${item.pageTitle || item.pageUrl}](${item.pageUrl})` : null,
        ""
      ].filter(Boolean)
    )
  ];

  const blob = new Blob([lines.join("\n")], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `contextlens-saved-${new Date().toISOString().slice(0, 10)}.md`;
  a.click();
  URL.revokeObjectURL(url);
});

// Initialize
populateLanguageSelects();
populatePurposeSelect();

chrome.storage.local.get(null, (res) => {
  const s = { ...DEFAULT_SETTINGS, ...res };
  if (isBlockedModel(s.model)) {
    s.model = DEFAULT_GEMINI_MODEL;
  }

  currentUiLang = s.uiLang || DEFAULT_SETTINGS.uiLang;
  applyTheme(s.theme);

  targetLangSelect.value = s.targetLang || DEFAULT_SETTINGS.targetLang;
  reverseLangSelect.value = s.reverseLang || DEFAULT_SETTINGS.reverseLang;
  autoReverseCheckbox.checked = Boolean(s.autoReverse);

  applyTranslations();

  purposeSelect.value = s.purposeId || "general";
  customDomainInput.value = s.customDomain || "";
  customDomainInput.style.display = purposeSelect.value === "custom" ? "block" : "none";

  themeSelect.value = s.theme || "auto";
  memoryTtlSelect.value = String(s.memoryTtlMinutes || 90);
  showFloatingCheckbox.checked = Boolean(s.showFloatingButton);

  engineModeSelect.value = s.engineMode || "smart";
  aiProvidersBox.style.opacity = engineModeSelect.value === "free" ? "0.5" : "1";
  providerModeSelect.value = s.providerMode || "auto";
  apiKeyInput.value = s.apiKey || "";
  groqKeyInput.value = s.groqApiKey || "";
  applyModelToSelect(s.model);
  ollamaUrlInput.value = s.ollamaUrl || "http://localhost:11434";
  ollamaModelInput.value = s.ollamaModel || "qwen2.5:7b";

  vocabCache = Array.isArray(res.vocabList) ? res.vocabList : [];
  vocabCountEl.textContent = String(vocabCache.length);
});

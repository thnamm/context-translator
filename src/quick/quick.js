const { SUPPORTED_LANGUAGES, DEFAULT_SETTINGS, I18N } = globalThis.ContextLensConfig;

const params = new URLSearchParams(window.location.search);
const text = (params.get("text") || "").trim();
const title = params.get("title") || "";
const pageUrl = params.get("url") || "";
let pageHost = "";
try {
  if (pageUrl) pageHost = new URL(pageUrl).hostname;
} catch (_) {}

const srcPill = document.getElementById("src-pill");
const langSelect = document.getElementById("lang-select");
const sourceEl = document.getElementById("source");
const outputEl = document.getElementById("output");

let uiLang = DEFAULT_SETTINGS.uiLang;

function t(key) {
  return (I18N[uiLang] || I18N.vi)[key] || I18N.en[key] || key;
}

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

langSelect.innerHTML = SUPPORTED_LANGUAGES.map(
  (l) => `<option value="${escapeHtml(l.code)}">${escapeHtml(l.name)}</option>`
).join("");

sourceEl.textContent = text;

function runTranslate(overrideTargetLang = "") {
  if (!text) return;
  outputEl.textContent = t("translating");

  chrome.runtime.sendMessage(
    {
      type: "TRANSLATE",
      payload: {
        selectedText: text,
        targetSentence: text,
        context: text,
        pageTitle: title,
        pageHost,
        overrideTargetLang
      }
    },
    (res) => {
      if (chrome.runtime.lastError || !res || !res.ok) {
        outputEl.textContent = res?.error || "Error";
        return;
      }
      const d = res.data;
      srcPill.textContent = (d.sourceLang || "auto").toUpperCase();
      if (d.targetLang) langSelect.value = d.targetLang;

      outputEl.innerHTML = `
        <div class="primary">${escapeHtml(d.translation)}</div>
        ${d.explanation ? `<div class="nuance">${escapeHtml(d.explanation)}</div>` : ""}
        <div class="actions">
          <button id="copy-btn">${escapeHtml(t("copy"))}</button>
          <button id="save-btn">${escapeHtml(t("saveWord"))}</button>
        </div>
      `;

      document.getElementById("copy-btn").addEventListener("click", (e) => {
        navigator.clipboard.writeText(d.translation);
        e.target.textContent = t("copied");
      });

      document.getElementById("save-btn").addEventListener("click", (e) => {
        chrome.runtime.sendMessage(
          {
            type: "SAVE_VOCAB",
            payload: {
              selectedText: text,
              translation: d.translation,
              explanation: d.explanation || "",
              targetLang: d.targetLang,
              pageTitle: title,
              pageUrl
            }
          },
          () => {
            e.target.textContent = t("savedWord");
            e.target.disabled = true;
          }
        );
      });
    }
  );
}

langSelect.addEventListener("change", () => {
  runTranslate(langSelect.value);
});

chrome.storage.local.get(["uiLang", "theme", "targetLang"], (s) => {
  uiLang = s.uiLang || DEFAULT_SETTINGS.uiLang;
  const dark =
    s.theme === "dark" ||
    (s.theme !== "light" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.setAttribute("data-theme", dark ? "dark" : "light");
  langSelect.value = s.targetLang || DEFAULT_SETTINGS.targetLang;
  runTranslate("");
});

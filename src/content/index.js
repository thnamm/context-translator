(() => {
  function isContextValid() {
    return Boolean(typeof chrome !== "undefined" && chrome.runtime && chrome.runtime.id);
  }

  if (!isContextValid() || !globalThis.ContextLensConfig) return;

  if (window.__contextLensActiveRuntimeId === chrome.runtime.id) return;
  window.__contextLensActiveRuntimeId = chrome.runtime.id;

  const oldRoot = document.getElementById("contextlens-root");
  if (oldRoot) oldRoot.remove();

  const { SUPPORTED_LANGUAGES, DEFAULT_SETTINGS, I18N } = globalThis.ContextLensConfig;

  const BLOCK_TAGS = new Set([
    "P", "LI", "TD", "TH", "DD", "DT", "BLOCKQUOTE",
    "PRE", "DIV", "SECTION", "ARTICLE", "MAIN",
    "H1", "H2", "H3", "H4", "H5", "H6"
  ]);

  let userSettings = { ...DEFAULT_SETTINGS };
  let hostEl = null;
  let shadowRoot = null;
  let wrapEl = null;
  let triggerBtn = null;
  let cardEl = null;

  let currentSelection = null;
  let activeCardOverrideLang = "";
  let lastResult = null;
  let lastMousePos = { x: Math.round(window.innerWidth / 2 - 140), y: 120 };
  let lastTriggerTime = 0;
  let requestSeq = 0;

  const darkMedia = window.matchMedia("(prefers-color-scheme: dark)");

  function t(key) {
    const dict = I18N[userSettings.uiLang] || I18N.vi;
    return dict[key] || I18N.en[key] || key;
  }

  function resolveEffectiveTheme() {
    if (userSettings.theme === "light") return "light";
    if (userSettings.theme === "dark") return "dark";
    return darkMedia.matches ? "dark" : "light";
  }

  function applyThemeToUI() {
    if (!wrapEl) return;
    wrapEl.setAttribute("data-theme", resolveEffectiveTheme());
    if (triggerBtn) {
      const labelEl = triggerBtn.querySelector(".cl-trigger-label");
      if (labelEl) labelEl.textContent = t("translateBtn");
    }
  }

  darkMedia.addEventListener?.("change", applyThemeToUI);

  function cleanupStaleSelf() {
    if (hostEl && hostEl.parentNode) hostEl.remove();
    hostEl = null;
  }

  try {
    chrome.storage.local.get(Object.keys(DEFAULT_SETTINGS), (res) => {
      if (!isContextValid()) return;
      userSettings = { ...DEFAULT_SETTINGS, ...res };
      applyThemeToUI();
    });

    chrome.storage.onChanged.addListener((changes) => {
      if (!isContextValid()) return;
      for (const k of Object.keys(changes)) {
        if (k in DEFAULT_SETTINGS) {
          userSettings[k] = changes[k].newValue;
        }
      }
      applyThemeToUI();
    });
  } catch (_) {}

  function ensureUI() {
    if (hostEl && document.documentElement.contains(hostEl)) {
      applyThemeToUI();
      return;
    }

    document.querySelectorAll("#contextlens-root").forEach((el) => el.remove());

    hostEl = document.createElement("div");
    hostEl.id = "contextlens-root";
    hostEl.style.position = "fixed";
    hostEl.style.top = "0";
    hostEl.style.left = "0";
    hostEl.style.zIndex = "2147483647";
    hostEl.style.pointerEvents = "none";
    document.documentElement.appendChild(hostEl);

    shadowRoot = hostEl.attachShadow({ mode: "open" });

    const style = document.createElement("style");
    style.textContent = `
      * {
        box-sizing: border-box;
        font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", "Segoe UI", Roboto, sans-serif;
        -webkit-font-smoothing: antialiased;
      }

      .cl-wrap[data-theme="light"] {
        --cl-bg: #ffffff;
        --cl-bg-subtle: #f8fafc;
        --cl-bg-hover: #f1f5f9;
        --cl-border: rgba(15, 23, 42, 0.09);
        --cl-divider: rgba(15, 23, 42, 0.06);
        --cl-text-primary: #0f172a;
        --cl-text-secondary: #475569;
        --cl-text-muted: #94a3b8;
        --cl-accent: #2563eb;
        --cl-accent-soft: #eff6ff;
        --cl-accent-text: #1e40af;
        --cl-success-bg: #ecfdf5;
        --cl-success-text: #059669;
        --cl-success-border: #a7f3d0;
        --cl-warn-bg: #fffbeb;
        --cl-warn-text: #b45309;
        --cl-warn-border: #fde68a;
        --cl-shadow: 0 16px 42px -6px rgba(15, 23, 42, 0.14), 0 4px 14px -2px rgba(15, 23, 42, 0.06), 0 0 0 1px rgba(15, 23, 42, 0.06);
        --cl-trig-bg: #ffffff;
        --cl-trig-text: #0f172a;
        --cl-trig-shadow: 0 6px 20px rgba(15, 23, 42, 0.14), 0 0 0 1px rgba(15, 23, 42, 0.08);
      }

      .cl-wrap[data-theme="dark"] {
        --cl-bg: #1c1c1e;
        --cl-bg-subtle: #262629;
        --cl-bg-hover: #323236;
        --cl-border: rgba(255, 255, 255, 0.11);
        --cl-divider: rgba(255, 255, 255, 0.07);
        --cl-text-primary: #f5f5f7;
        --cl-text-secondary: #a1a1aa;
        --cl-text-muted: #71717a;
        --cl-accent: #3b82f6;
        --cl-accent-soft: rgba(59, 130, 246, 0.13);
        --cl-accent-text: #bfdbfe;
        --cl-success-bg: rgba(16, 185, 129, 0.15);
        --cl-success-text: #34d399;
        --cl-success-border: rgba(16, 185, 129, 0.35);
        --cl-warn-bg: rgba(245, 158, 11, 0.14);
        --cl-warn-text: #fcd34d;
        --cl-warn-border: rgba(245, 158, 11, 0.3);
        --cl-shadow: 0 22px 48px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(255, 255, 255, 0.09);
        --cl-trig-bg: #262629;
        --cl-trig-text: #f5f5f7;
        --cl-trig-shadow: 0 8px 22px rgba(0, 0, 0, 0.45), 0 0 0 1px rgba(255, 255, 255, 0.12);
      }

      /* Floating PopClip-style minimalist trigger */
      .cl-trigger {
        position: fixed;
        display: none;
        align-items: center;
        gap: 6px;
        padding: 5px 11px;
        border: none;
        border-radius: 999px;
        background: var(--cl-trig-bg);
        color: var(--cl-trig-text);
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        pointer-events: auto;
        box-shadow: var(--cl-trig-shadow);
        transition: transform 0.14s cubic-bezier(0.16, 1, 0.3, 1), background 0.12s ease;
        user-select: none;
      }
      .cl-trigger:hover {
        transform: translateY(-1px);
        background: var(--cl-bg-hover);
      }
      .cl-trigger-dot {
        width: 7px;
        height: 7px;
        flex-shrink: 0;
        border-radius: 50%;
        background: var(--cl-accent);
      }

      /* Main Apple/Notion translation card */
      .cl-card {
        position: fixed;
        display: none;
        width: 380px;
        max-width: calc(100vw - 24px);
        max-height: 72vh;
        overflow-y: auto;
        background: var(--cl-bg);
        color: var(--cl-text-primary);
        border-radius: 14px;
        box-shadow: var(--cl-shadow);
        pointer-events: auto;
        padding: 13px 16px 12px;
        font-size: 13.5px;
        line-height: 1.5;
        animation: clPopIn 0.15s cubic-bezier(0.16, 1, 0.3, 1);
      }

      @keyframes clPopIn {
        from { opacity: 0; transform: translateY(5px) scale(0.985); }
        to { opacity: 1; transform: translateY(0) scale(1); }
      }

      /* Top language bar */
      .cl-topbar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        padding-bottom: 10px;
        margin-bottom: 11px;
        border-bottom: 1px solid var(--cl-divider);
      }

      .cl-lang-bar {
        display: flex;
        align-items: center;
        gap: 6px;
        font-size: 12px;
      }

      .cl-src-pill {
        display: inline-flex;
        align-items: center;
        padding: 2px 7px;
        border-radius: 6px;
        background: var(--cl-bg-subtle);
        color: var(--cl-text-secondary);
        font-size: 11px;
        font-weight: 600;
        letter-spacing: 0.03em;
        text-transform: uppercase;
      }

      .cl-arrow {
        color: var(--cl-text-muted);
        font-size: 12px;
      }

      .cl-lang-select {
        appearance: none;
        -webkit-appearance: none;
        background: var(--cl-bg-subtle);
        color: var(--cl-text-primary);
        border: 1px solid var(--cl-border);
        border-radius: 7px;
        padding: 3px 22px 3px 9px;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        outline: none;
        background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='10' height='6' viewBox='0 0 10 6'%3E%3Cpath fill='%2364748b' d='M1 1l4 4 4-4' stroke='%2364748b' stroke-width='1.4' fill-opacity='0' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E");
        background-repeat: no-repeat;
        background-position: right 7px center;
      }
      .cl-lang-select:hover {
        background-color: var(--cl-bg-hover);
      }
      .cl-lang-select:focus {
        border-color: var(--cl-accent);
      }

      .cl-close {
        background: transparent;
        border: none;
        color: var(--cl-text-muted);
        width: 24px;
        height: 24px;
        border-radius: 6px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        font-size: 14px;
        cursor: pointer;
        transition: background 0.12s, color 0.12s;
      }
      .cl-close:hover {
        background: var(--cl-bg-hover);
        color: var(--cl-text-primary);
      }

      /* Tier 1: Prominent Primary Meaning */
      .cl-primary {
        font-size: 16.5px;
        font-weight: 600;
        color: var(--cl-text-primary);
        line-height: 1.45;
        letter-spacing: -0.01em;
        margin-bottom: 6px;
        word-break: break-word;
      }

      /* Tier 2: Calm Secondary Explanation / POS */
      .cl-nuance {
        font-size: 13px;
        color: var(--cl-text-secondary);
        line-height: 1.55;
        margin-top: 6px;
      }

      /* Tier 3: Airy Sentence Context Callout */
      .cl-context-box {
        margin-top: 10px;
        padding: 8px 11px;
        background: var(--cl-accent-soft);
        border-left: 2.5px solid var(--cl-accent);
        border-radius: 0 8px 8px 0;
        font-size: 12.5px;
        color: var(--cl-accent-text);
        line-height: 1.5;
      }
      .cl-context-label {
        font-size: 10.5px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        opacity: 0.78;
        margin-bottom: 2px;
      }

      /* Tier 4: Subtle Key Term Chips */
      .cl-terms {
        display: flex;
        flex-wrap: wrap;
        gap: 6px;
        margin-top: 10px;
      }
      .cl-term-chip {
        background: var(--cl-bg-subtle);
        border: 1px solid var(--cl-border);
        border-radius: 7px;
        padding: 3px 8px;
        font-size: 12px;
        color: var(--cl-text-secondary);
      }
      .cl-term-chip strong {
        color: var(--cl-text-primary);
        font-weight: 600;
      }

      /* Refining / Status bar */
      .cl-refining {
        display: inline-flex;
        align-items: center;
        gap: 7px;
        margin-top: 9px;
        padding: 4px 9px;
        border-radius: 999px;
        background: var(--cl-bg-subtle);
        color: var(--cl-text-secondary);
        font-size: 11.5px;
      }

      .cl-spinner {
        width: 13px;
        height: 13px;
        border: 1.8px solid var(--cl-border);
        border-top-color: var(--cl-accent);
        border-radius: 50%;
        animation: clSpin 0.65s linear infinite;
      }
      @keyframes clSpin {
        to { transform: rotate(360deg); }
      }

      .cl-loading-row {
        display: flex;
        align-items: center;
        gap: 9px;
        padding: 10px 0 6px;
        color: var(--cl-text-secondary);
        font-size: 13px;
      }

      /* Footer actions */
      .cl-footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        margin-top: 12px;
        padding-top: 9px;
        border-top: 1px solid var(--cl-divider);
      }

      .cl-actions {
        display: flex;
        align-items: center;
        gap: 6px;
      }

      .cl-btn {
        background: var(--cl-bg-subtle);
        color: var(--cl-text-secondary);
        border: 1px solid var(--cl-border);
        border-radius: 7px;
        padding: 4px 10px;
        font-size: 11.5px;
        font-weight: 500;
        cursor: pointer;
        transition: background 0.12s, color 0.12s, border-color 0.12s;
      }
      .cl-btn:hover {
        background: var(--cl-bg-hover);
        color: var(--cl-text-primary);
      }
      .cl-btn.saved {
        background: var(--cl-success-bg);
        color: var(--cl-success-text);
        border-color: var(--cl-success-border);
      }

      .cl-badge {
        font-size: 11px;
        color: var(--cl-text-muted);
        white-space: nowrap;
      }
      .cl-badge.mem {
        color: var(--cl-success-text);
        font-weight: 600;
      }

      .cl-warn {
        margin-top: 8px;
        padding: 6px 10px;
        border-radius: 8px;
        background: var(--cl-warn-bg);
        border: 1px solid var(--cl-warn-border);
        color: var(--cl-warn-text);
        font-size: 12px;
      }
    `;

    wrapEl = document.createElement("div");
    wrapEl.className = "cl-wrap";
    wrapEl.setAttribute("data-theme", resolveEffectiveTheme());

    triggerBtn = document.createElement("button");
    triggerBtn.className = "cl-trigger";
    triggerBtn.type = "button";
    triggerBtn.innerHTML = `<span class="cl-trigger-dot" aria-hidden="true"></span><span class="cl-trigger-label">${escapeHtml(t("translateBtn"))}</span>`;
    triggerBtn.addEventListener("mousedown", (e) => {
      e.preventDefault();
      e.stopPropagation();
    });
    triggerBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (currentSelection) {
        triggerBtn.style.display = "none";
        activeCardOverrideLang = "";
        translateCurrentSelection(false, "");
      }
    });

    cardEl = document.createElement("div");
    cardEl.className = "cl-card";
    cardEl.addEventListener("mousedown", (e) => e.stopPropagation());

    wrapEl.appendChild(triggerBtn);
    wrapEl.appendChild(cardEl);
    shadowRoot.appendChild(style);
    shadowRoot.appendChild(wrapEl);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function buildTopBarHtml(sourceLangCode, targetLangCode) {
    const srcLabel =
      !sourceLangCode || sourceLangCode === "auto"
        ? t("autoDetect")
        : sourceLangCode.toUpperCase();
    const activeTarget = targetLangCode || activeCardOverrideLang || userSettings.targetLang || "vi";

    const optionsHtml = SUPPORTED_LANGUAGES.map(
      (l) =>
        `<option value="${escapeHtml(l.code)}"${l.code === activeTarget ? " selected" : ""}>${escapeHtml(l.name)}</option>`
    ).join("");

    return `
      <div class="cl-topbar">
        <div class="cl-lang-bar">
          <span class="cl-src-pill">${escapeHtml(srcLabel)}</span>
          <span class="cl-arrow">→</span>
          <select class="cl-lang-select" id="cl-card-lang" title="Target language">${optionsHtml}</select>
        </div>
        <button class="cl-close" id="cl-close-btn" title="${escapeHtml(t("close"))}">✕</button>
      </div>
    `;
  }

  function attachTopBarEvents() {
    const closeBtn = cardEl.querySelector("#cl-close-btn");
    if (closeBtn) closeBtn.addEventListener("click", hideAll);

    const langSelect = cardEl.querySelector("#cl-card-lang");
    if (langSelect) {
      langSelect.addEventListener("change", () => {
        activeCardOverrideLang = langSelect.value;
        lastTriggerTime = 0;
        translateCurrentSelection(false, activeCardOverrideLang);
      });
    }
  }

  function makeFallbackRect() {
    return {
      left: lastMousePos.x,
      top: lastMousePos.y,
      bottom: lastMousePos.y + 18,
      right: lastMousePos.x + 20,
      width: 20,
      height: 18
    };
  }

  function extractSentenceFromText(fullText, selectedText) {
    if (!fullText) return selectedText;
    const idx = fullText.indexOf(selectedText);
    if (idx === -1) return selectedText.slice(0, 320);

    let start = idx;
    while (start > 0 && idx - start < 220) {
      const ch = fullText[start - 1];
      const nextCh = fullText[start];
      if ((ch === "." || ch === "!" || ch === "?") && nextCh === " ") break;
      start--;
    }

    let end = idx + selectedText.length;
    while (end < fullText.length && end - (idx + selectedText.length) < 220) {
      const ch = fullText[end];
      const nextCh = fullText[end + 1] || " ";
      if ((ch === "." || ch === "!" || ch === "?") && nextCh === " ") {
        end++;
        break;
      }
      end++;
    }

    return fullText.slice(start, end).trim() || selectedText;
  }

  function extractContextAndSentence(selection, selectedText) {
    try {
      let node = selection?.anchorNode;
      if (!node) return { context: selectedText, targetSentence: selectedText };
      if (node.nodeType === Node.TEXT_NODE) node = node.parentElement;

      let block = node;
      let depth = 0;
      while (block && block !== document.body && depth < 6) {
        if (BLOCK_TAGS.has(block.tagName)) break;
        block = block.parentElement;
        depth++;
      }
      const fullText = (block?.innerText || block?.textContent || "")
        .replace(/\s+/g, " ")
        .trim();

      if (!fullText) return { context: selectedText, targetSentence: selectedText };
      const targetSentence = extractSentenceFromText(fullText, selectedText);

      if (fullText.length <= 550) return { context: fullText, targetSentence };

      const idx = fullText.indexOf(selectedText);
      if (idx === -1) return { context: fullText.slice(0, 550), targetSentence };

      const start = Math.max(0, idx - 220);
      const end = Math.min(fullText.length, idx + selectedText.length + 220);
      return { context: fullText.slice(start, end), targetSentence };
    } catch (_) {
      return { context: selectedText, targetSentence: selectedText };
    }
  }

  function captureSelection() {
    const active = document.activeElement;
    if (
      active &&
      (active.tagName === "TEXTAREA" ||
        (active.tagName === "INPUT" && /^(text|search|url|email|tel)$/i.test(active.type))) &&
      typeof active.selectionStart === "number" &&
      active.selectionStart !== active.selectionEnd
    ) {
      const text = active.value.slice(active.selectionStart, active.selectionEnd).trim();
      if (text && text.length <= 1500) {
        const fullVal = active.value.replace(/\s+/g, " ").trim();
        const targetSentence = extractSentenceFromText(fullVal, text);
        const r = active.getBoundingClientRect();
        const rect = r && (r.width > 0 || r.height > 0) ? r : makeFallbackRect();
        return { text, context: fullVal.slice(0, 550) || text, targetSentence, rect };
      }
    }

    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;

    const text = sel.toString().trim();
    if (!text || text.length > 1500) return null;

    let rect = null;
    try {
      const range = sel.getRangeAt(0);
      const r = range.getBoundingClientRect();
      if (r && (r.width > 0 || r.height > 0)) {
        rect = r;
      } else {
        const rects = range.getClientRects();
        if (rects && rects.length > 0) rect = rects[0];
      }
    } catch (_) {}

    if (!rect) rect = makeFallbackRect();

    const { context, targetSentence } = extractContextAndSentence(sel, text);
    return { text, context, targetSentence, rect };
  }

  function positionElementNearRect(el, rect, elWidth, elHeight) {
    const margin = 10;
    let left = rect.left;
    let top = rect.bottom + margin;

    if (left + elWidth > window.innerWidth - 12) {
      left = Math.max(12, window.innerWidth - elWidth - 12);
    }
    if (left < 12) left = 12;

    if (top + elHeight > window.innerHeight - 12) {
      top = Math.max(12, rect.top - elHeight - margin);
    }

    el.style.left = `${Math.round(left)}px`;
    el.style.top = `${Math.round(top)}px`;
  }

  function showTrigger(selData) {
    ensureUI();
    cardEl.style.display = "none";
    triggerBtn.style.display = "inline-flex";
    positionElementNearRect(triggerBtn, selData.rect, 80, 30);
  }

  function hideAll() {
    if (triggerBtn) triggerBtn.style.display = "none";
    if (cardEl) cardEl.style.display = "none";
  }

  function renderLoading() {
    ensureUI();
    cardEl.innerHTML = `
      ${buildTopBarHtml("auto", activeCardOverrideLang || userSettings.targetLang)}
      <div class="cl-loading-row">
        <div class="cl-spinner"></div>
        <span>${escapeHtml(t("translating"))}</span>
      </div>
    `;
    attachTopBarEvents();
    cardEl.style.display = "block";
    positionElementNearRect(cardEl, currentSelection.rect, 380, 140);
  }

  function renderResult(selectedText, data, options = {}) {
    ensureUI();
    const { isRefining = false, warningNote = "" } = options;

    lastResult = {
      selectedText,
      translation: data.translation,
      explanation: data.explanation || "",
      contextSentence: data.contextSentence || "",
      sourceLang: data.sourceLang || "auto",
      targetLang: data.targetLang || activeCardOverrideLang || userSettings.targetLang,
      pageTitle: document.title,
      pageUrl: window.location.href
    };

    const nuanceHtml = data.explanation
      ? `<div class="cl-nuance">${escapeHtml(data.explanation)}</div>`
      : "";

    const sentenceHtml = data.contextSentence
      ? `<div class="cl-context-box">
           <div class="cl-context-label">${escapeHtml(t("inThisSentence"))}</div>
           <div>${escapeHtml(data.contextSentence)}</div>
         </div>`
      : "";

    const termsHtml =
      Array.isArray(data.keyTerms) && data.keyTerms.length > 0
        ? `<div class="cl-terms">
             ${data.keyTerms
               .map(
                 (kt) =>
                   `<span class="cl-term-chip"><strong>${escapeHtml(kt.term)}</strong>: ${escapeHtml(kt.meaning)}</span>`
               )
               .join("")}
           </div>`
        : "";

    const refiningHtml = isRefining
      ? `<div class="cl-refining">
           <div class="cl-spinner"></div>
           <span>${escapeHtml(t("refiningContext"))}</span>
         </div>`
      : "";

    const warnHtml = warningNote
      ? `<div class="cl-warn">${escapeHtml(warningNote)}</div>`
      : "";

    const refreshBtnHtml = data.memoryScope
      ? `<button class="cl-btn" id="cl-refresh" title="${escapeHtml(t("retranslate"))}">↻</button>`
      : "";

    cardEl.innerHTML = `
      ${buildTopBarHtml(data.sourceLang, data.targetLang)}
      <div class="cl-primary">${escapeHtml(data.translation)}</div>
      ${nuanceHtml}
      ${sentenceHtml}
      ${termsHtml}
      ${refiningHtml}
      ${warnHtml}
      <div class="cl-footer">
        <div class="cl-actions">
          <button class="cl-btn" id="cl-copy">${escapeHtml(t("copy"))}</button>
          <button class="cl-btn" id="cl-save">${escapeHtml(t("saveWord"))}</button>
          ${refreshBtnHtml}
        </div>
      </div>
    `;

    attachTopBarEvents();

    const copyBtn = cardEl.querySelector("#cl-copy");
    if (copyBtn) {
      copyBtn.addEventListener("click", () => {
        navigator.clipboard.writeText(data.translation || "").then(() => {
          copyBtn.textContent = t("copied");
          setTimeout(() => {
            if (copyBtn) copyBtn.textContent = t("copy");
          }, 1300);
        });
      });
    }

    const saveBtn = cardEl.querySelector("#cl-save");
    if (saveBtn) {
      saveBtn.addEventListener("click", () => {
        if (!isContextValid()) return;
        chrome.runtime.sendMessage({ type: "SAVE_VOCAB", payload: lastResult }, (res) => {
          if (res && res.ok) {
            saveBtn.textContent = t("savedWord");
            saveBtn.classList.add("saved");
            saveBtn.disabled = true;
          }
        });
      });
    }

    const refreshBtn = cardEl.querySelector("#cl-refresh");
    if (refreshBtn) {
      refreshBtn.addEventListener("click", () => {
        lastTriggerTime = 0;
        translateCurrentSelection(true, data.targetLang || activeCardOverrideLang);
      });
    }

    cardEl.style.display = "block";
    const actualHeight = Math.min(cardEl.offsetHeight || 220, window.innerHeight * 0.72);
    positionElementNearRect(cardEl, currentSelection.rect, 380, actualHeight);
  }

  function renderError(errorMsg) {
    ensureUI();
    cardEl.innerHTML = `
      ${buildTopBarHtml("auto", activeCardOverrideLang || userSettings.targetLang)}
      <div class="cl-warn">${escapeHtml(errorMsg)}</div>
    `;
    attachTopBarEvents();
    cardEl.style.display = "block";
    positionElementNearRect(cardEl, currentSelection.rect, 380, 150);
  }

  function translateCurrentSelection(forceRefresh = false, overrideTargetLang = "") {
    if (!currentSelection || !isContextValid()) return;

    const now = Date.now();
    if (!forceRefresh && now - lastTriggerTime < 260) return;
    lastTriggerTime = now;

    const reqId = ++requestSeq;
    const { text, context, targetSentence } = currentSelection;
    const pageHost = window.location.hostname || "";
    if (triggerBtn) triggerBtn.style.display = "none";

    function runTranslationFlow() {
      renderLoading();

      // Stage 1: Zero-Key Free Rich Dictionary & Sentence Engine (~150ms)
      chrome.runtime.sendMessage(
        {
          type: "FAST_TRANSLATE",
          payload: {
            selectedText: text,
            targetSentence: targetSentence || text,
            context: context || text,
            pageHost,
            overrideTargetLang
          }
        },
        (fastRes) => {
          if (reqId !== requestSeq) return;

          if (chrome.runtime.lastError) {
            renderError("Extension updated — please refresh this tab (Cmd+R / F5).");
            return;
          }

          const fastData = fastRes?.ok ? fastRes.data : null;

          // If Zero-Key mode is final (no AI configured or Free Mode selected), we are 100% done!
          if (fastData && fastData.isFinal) {
            renderResult(text, fastData, { isRefining: false });
            return;
          }

          // Otherwise show instant Stage 1 preview while Stage 2 AI refines deep context
          if (fastData && fastData.translation) {
            renderResult(text, fastData, { isRefining: true });
          }

          chrome.runtime.sendMessage(
            {
              type: "TRANSLATE",
              payload: {
                selectedText: text,
                targetSentence: targetSentence || text,
                context: context || text,
                pageTitle: document.title,
                pageHost,
                overrideTargetLang: fastData?.targetLang || overrideTargetLang,
                detectedSourceHint: fastData?.sourceLang || "",
                forceRefresh
              }
            },
            (aiRes) => {
              if (reqId !== requestSeq) return;
              if (!chrome.runtime.lastError && aiRes && aiRes.ok && aiRes.data) {
                renderResult(text, aiRes.data, { isRefining: false });
              } else if (fastData && fastData.translation) {
                // Keep instant translation visible seamlessly even if AI provider is temporarily busy
                renderResult(text, fastData, { isRefining: false });
              } else {
                renderError(aiRes?.error || "Translation failed.");
              }
            }
          );
        }
      );
    }

    if (forceRefresh) {
      runTranslationFlow();
      return;
    }

    // Stage 0: Check local ContextStore (~1ms, 0 network requests)
    chrome.runtime.sendMessage(
      {
        type: "CHECK_MEMORY",
        payload: {
          selectedText: text,
          targetSentence: targetSentence || text,
          context: context || text,
          pageHost,
          overrideTargetLang
        }
      },
      (memRes) => {
        if (reqId !== requestSeq) return;
        if (!chrome.runtime.lastError && memRes && memRes.ok && memRes.hit && memRes.data) {
          renderResult(text, memRes.data, { isRefining: false });
          return;
        }
        runTranslationFlow();
      }
    );
  }

  document.addEventListener(
    "contextmenu",
    (e) => {
      if (!isContextValid()) {
        cleanupStaleSelf();
        return;
      }
      lastMousePos = { x: e.clientX, y: e.clientY };
      const selData = captureSelection();
      if (selData) currentSelection = selData;
    },
    true
  );

  document.addEventListener("mouseup", (e) => {
    if (!isContextValid()) {
      cleanupStaleSelf();
      return;
    }
    if (e.button === 2) return;
    if (hostEl && hostEl.contains(e.target)) return;

    lastMousePos = { x: e.clientX, y: e.clientY };

    setTimeout(() => {
      const selData = captureSelection();
      if (!selData) {
        if (triggerBtn) triggerBtn.style.display = "none";
        return;
      }
      currentSelection = selData;
      if (userSettings.showFloatingButton) {
        showTrigger(selData);
      }
    }, 15);
  });

  document.addEventListener("mousedown", (e) => {
    if (!isContextValid()) {
      cleanupStaleSelf();
      return;
    }
    if (e.button === 2) return;
    if (hostEl && hostEl.contains(e.target)) return;
    hideAll();
  });

  document.addEventListener(
    "keydown",
    (e) => {
      if (!isContextValid()) {
        cleanupStaleSelf();
        return;
      }
      if (e.key === "Escape") {
        hideAll();
        return;
      }
      const isAltT =
        e.altKey &&
        !e.metaKey &&
        !e.ctrlKey &&
        (e.code === "KeyT" || e.key === "t" || e.key === "T" || e.key === "†");

      if (isAltT) {
        const selData = captureSelection() || currentSelection;
        if (selData) {
          e.preventDefault();
          e.stopPropagation();
          currentSelection = selData;
          activeCardOverrideLang = "";
          translateCurrentSelection(false, "");
        }
      }
    },
    true
  );

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!isContextValid()) return false;

    if (msg.type === "TRIGGER_TRANSLATE" || msg.type === "TRIGGER_TRANSLATE_FROM_MENU") {
      const liveSel = captureSelection();
      if (liveSel) {
        currentSelection = liveSel;
        activeCardOverrideLang = "";
        translateCurrentSelection(false, "");
        sendResponse({ handled: true });
        return false;
      }

      const fallbackText = (msg.selectionText || "").trim();
      if (fallbackText) {
        currentSelection = {
          text: fallbackText,
          context: currentSelection?.text === fallbackText ? currentSelection.context : fallbackText,
          targetSentence:
            currentSelection?.text === fallbackText
              ? currentSelection.targetSentence || fallbackText
              : fallbackText,
          rect: currentSelection?.rect || makeFallbackRect()
        };
        activeCardOverrideLang = "";
        translateCurrentSelection(false, "");
        sendResponse({ handled: true });
        return false;
      }
      return false;
    }
    return false;
  });
})();

# Contributing & Customizing ContextLens

ContextLens is intentionally built with **zero build dependencies** (clean, modular Manifest V3 Vanilla JavaScript + Shadow DOM). Anyone can clone the repository, edit a file, and click **Reload** in `chrome://extensions/` with zero `npm install` or bundler setup.

---

## Project Structure

```text
context-translator/
├── manifest.json              # Chrome / Chromium Extension Manifest V3
├── src/
│   ├── shared/
│   │   └── constants.js       # Languages, Purpose Presets, VI/EN UI strings, Defaults
│   ├── background/
│   │   └── index.js           # Zero-Key dictionary engine, AI routers (Gemini/Groq/Ollama), ContextStore
│   ├── content/
│   │   └── index.js           # Shadow DOM Apple/Notion floating card & selection triggers
│   ├── popup/
│   │   ├── popup.html         # Extension toolbar popup (General, AI Engine, Saved)
│   │   ├── popup.css          # Light / Dark / Auto CSS variables
│   │   └── popup.js           # Settings & Markdown vocabulary export
│   └── quick/
│       ├── quick.html         # Standalone popup window fallback (e.g. for PDF files)
│       └── quick.js
├── assets/
│   └── icons/                 # Extension icons (16, 48, 128px)
└── scripts/
    └── package-release.sh     # Creates dist/contextlens-vX.Y.Z.zip for GitHub Releases
```

---

## Common Customizations

### 1. Adding a New Language
Open `src/shared/constants.js` and append an entry to `SUPPORTED_LANGUAGES`:
```js
{ code: "it", name: "Italiano", englishName: "Italian" }
```
It will automatically appear in the Settings dropdown, Auto-Reverse selector, and the quick language switcher on the floating card.

### 2. Adding a New Translation Purpose Preset
Open `src/shared/constants.js` and add a preset object to `PURPOSE_PRESETS`:
```js
{
  id: "medical",
  labelVi: "Y khoa & Dược học",
  labelEn: "Medical & Healthcare",
  promptInstruction: "Medical literature and clinical terminology. Maintain accurate clinical terms."
}
```

### 3. Customizing Colors & Visual Theme
- **In-page floating card:** Edit the CSS custom properties under `.cl-wrap[data-theme="light"]` and `.cl-wrap[data-theme="dark"]` in `src/content/index.js`.
- **Toolbar settings popup:** Edit `:root, html[data-theme="light"]` and `html[data-theme="dark"]` in `src/popup/popup.css`.

### 4. Adding Another AI Provider (OpenAI, Claude, DeepSeek, Custom Proxy)
Open `src/background/index.js` and add a helper function modeled after `callGroqWithFailover` (OpenAI-compatible `/v1/chat/completions` JSON endpoint), then wire it into `translateContextual()`.

---

## Packaging a Release `.zip`
Run:
```bash
bash scripts/package-release.sh
```
This outputs `dist/contextlens-v2.0.0.zip`, ready to attach to **GitHub Releases** so non-technical users can download, unzip, and load it directly.

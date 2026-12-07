# ContextLens — Smart Context-Aware Browser Translator

> **Languages:** **English** | **[Tiếng Việt (Vietnamese)](README.vi.md)**

![Manifest V3](https://img.shields.io/badge/Chrome_Extension-Manifest_V3-2563eb?style=flat-square)
![Zero Build](https://img.shields.io/badge/Dependencies-Zero_Build-059669?style=flat-square)
![Vibe Coding](https://img.shields.io/badge/Built_with-Vibe_Coding_(No--Code)-8b5cf6?style=flat-square)
![License: MIT](https://img.shields.io/badge/License-MIT-475569?style=flat-square)

> **Note:** This project is a **100% Vibe Coding (No-Code)** product — conceptualized, designed, iterated, and built entirely through natural-language prompting with AI, without writing manual code.

**ContextLens** is a lightweight, minimalist browser extension (Chrome, Brave, Arc, Edge) that translates highlighted words, phrases, and paragraphs **accurately in context**.

Unlike traditional word-by-word translators, ContextLens analyzes the surrounding sentence and document topic — and **works immediately out-of-the-box with zero API keys required**, while allowing power users to connect **Google Gemini**, **Groq LPU (~0.3s)**, or **Ollama (100% local & offline)**.

---

## Key Highlights

- **Works Immediately (Zero API Key Required):** Install and start translating across **13+ languages** right away — complete with part-of-speech meanings and full surrounding sentence translation.
- **Smart Auto-Reverse & Quick Language Bar:** Automatically detects the source language. If you select text that is already in your target language (e.g., selecting Vietnamese when your target is Vietnamese), it smartly flips to your secondary language (e.g., English). Switch target languages anytime right from the floating card.
- **0ms Smart Context Memory (`ContextStore`):** When AI mode translates a word in a sentence, it pre-indexes the contextual meanings of key terms in that entire sentence. Subsequent lookups in the same sentence or page resolve in **`0ms` with `0` API calls**, and unused temporary entries auto-clean after 1–2 hours of inactivity.
- **Minimalist Apple / Notion Aesthetic:** Clean, airy hierarchy with automatic System **Light / Dark** adaptation and full **Shadow DOM** isolation (never breaks or clashes with website CSS).
- **Multi-Purpose Presets:** Tailored modes for *General Reading*, *Language Learning*, *Software/IT & Engineering*, *Academic & Business*, or any *Custom Domain*.
- **Built-in Vocabulary Notebook:** Save important words with one click and export your collection to **Markdown (`.md`)** for Notion, Obsidian, or Anki.

---

## Quick Installation (30 Seconds — No API Key Needed)

1. **Download or Clone:**
   - Download the latest `.zip` from **[GitHub Releases](https://github.com/thnamm/context-translator/releases)** (and unzip it), **or** clone this repository:
     ```bash
     git clone https://github.com/thnamm/context-translator.git
     ```
2. Open your Chromium browser and visit `chrome://extensions/` (or `brave://extensions/`, `arc://extensions/`, `edge://extensions/`).
3. Turn on **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the `context-translator` folder.
5. **Done!** Highlight any text on a webpage and:
   - Click the subtle **Translate / Dịch** pill, **or**
   - Press **`Option + T`** (`Alt + T` on Windows/Linux), **or**
   - **Right-click** → *Translate in context* (also works inside Chrome's built-in **PDF viewer**!).

---

## Optional: Deep AI Context Upgrade

ContextLens works out-of-the-box without any registration. If you want deep domain-specific explanations and whole-sentence term pre-indexing, open the **ContextLens** toolbar icon → **AI Engine** tab and connect any of:

| Provider | Speed | Cost | Highlights |
| :--- | :--- | :--- | :--- |
| **Google Gemini API** | ~0.5–0.9s | Free Tier | Automatic multi-model failover (`gemini-3.5-flash-lite` / `flash` / `gemma-3-27b-it`) |
| **Groq LPU API** | **~0.3s** | Free Tier | Near-instant LPU inference (`llama-3.3-70b`) + cross-provider backup |
| **Ollama Local** | Hardware-dependent | 100% Free & Offline | Runs locally via `http://localhost:11434` (`qwen2.5:7b`, `gemma3`, `llama3.2`, etc.) |

---

## Easy Customization (Zero Build Step)

ContextLens uses clean, modular Vanilla JavaScript with **zero `node_modules` or bundlers**. Edit any file and click **Reload (↻)** in `chrome://extensions/`:

- **`src/shared/constants.js`** — Add new languages, customize translation purpose presets, or edit UI translations (`EN` / `VI`).
- **`src/content/index.js`** — Customize the floating Shadow DOM card layout and Light/Dark CSS variables.
- **`src/background/index.js`** — Customize AI prompts, failover logic, or `ContextStore` expiration rules.
- **`scripts/package-release.sh`** — Run `bash scripts/package-release.sh` to bundle a clean `.zip` for GitHub Releases.

See [CONTRIBUTING.md](CONTRIBUTING.md) for detailed examples.

---

## Privacy

- **100% Local Settings & Storage:** Your saved vocabulary, temporary context memory, and optional API keys never leave your browser (`chrome.storage.local`), except when calling your chosen translation endpoint directly.
- **No Analytics or Tracking:** Zero telemetry, zero ads, zero third-party tracking scripts.

## License

Released under the [MIT License](LICENSE). Free to use, fork, modify, and distribute.

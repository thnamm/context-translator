importScripts("../shared/constants.js");

const {
  PURPOSE_PRESETS,
  DEFAULT_SETTINGS,
  getLanguageMeta,
  detectHeuristicLang
} = globalThis.ContextLensConfig;

const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const BLOCKED_MODELS = new Set(["gemini-2.5-flash"]);
const CLEANUP_ALARM_NAME = "contextlens-memory-cleanup";
const MAX_CONTEXT_ENTRIES = 160;

const modelCooldownUntil = new Map();
let discoveredGeminiModels = null;
let discoveredForKeyPrefix = "";

let memoryLoaded = false;
let contextMemoryCache = [];

// ============================================================================
// TEXT & LANGUAGE HELPERS
// ============================================================================

function normalizeText(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/^[\s.,;:!?"'()[\]{}`“”‘’<>-]+|[\s.,;:!?"'()[\]{}`“”‘’<>-]+$/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function singularizeWord(word) {
  if (word.length < 5) return word;
  if (word.endsWith("ies") && word.length >= 6) return word.slice(0, -3) + "y";
  if (
    word.endsWith("ses") ||
    word.endsWith("xes") ||
    word.endsWith("zes") ||
    word.endsWith("ches") ||
    word.endsWith("shes")
  ) {
    return word.slice(0, -2);
  }
  if (
    word.endsWith("s") &&
    !word.endsWith("ss") &&
    !word.endsWith("us") &&
    !word.endsWith("is")
  ) {
    return word.slice(0, -1);
  }
  return word;
}

function normalizePhraseLemma(normStr) {
  if (!normStr) return "";
  const parts = normStr.split(" ");
  if (parts.length > 4) return normStr;
  parts[parts.length - 1] = singularizeWord(parts[parts.length - 1]);
  return parts.join(" ");
}

function sameBaseLang(codeA, codeB) {
  const a = String(codeA || "").toLowerCase().split("-")[0];
  const b = String(codeB || "").toLowerCase().split("-")[0];
  return Boolean(a && b && a === b);
}

function isCorruptedJsonText(str) {
  const s = String(str || "").trim();
  return s.startsWith("{") && s.includes('"translation"');
}

function isBlockedOrPaidOnlyModel(modelId) {
  const id = String(modelId || "").toLowerCase().trim();
  if (!id) return true;
  if (BLOCKED_MODELS.has(id)) return true;
  if (id.includes("-pro") || id.includes("-ultra")) return true;
  return false;
}

function isUsableFreeTextModel(modelId) {
  const id = String(modelId || "").toLowerCase().trim();
  if (isBlockedOrPaidOnlyModel(id)) return false;
  if (!id.startsWith("gemini-") && !id.startsWith("gemma-")) return false;
  const excluded = [
    "tts", "image", "imagen", "embedding", "veo",
    "audio", "robotics", "computer-use", "aqa", "learnlm", "thinking-exp"
  ];
  if (excluded.some((tok) => id.includes(tok))) return false;
  if (id.startsWith("gemma-") && !id.endsWith("-it")) return false;
  return true;
}

function scoreModelPriority(modelId) {
  const id = modelId.toLowerCase();
  if (id === "gemini-3.5-flash-lite") return 10;
  if (id.startsWith("gemini-3") && id.includes("flash-lite")) return 14;
  if (id.startsWith("gemini-3") && id.includes("flash")) return 18;
  if (id.startsWith("gemini-2.5") && id.includes("flash-lite")) return 22;
  if (id.includes("flash-lite")) return 26;
  if (id.includes("flash")) return 30;
  if (id.includes("gemma-3-27b-it")) return 45;
  if (id.includes("gemma") && id.includes("27b")) return 48;
  if (id.includes("gemma") && id.includes("12b")) return 52;
  if (id.startsWith("gemma-")) return 58;
  return 70;
}

function isModelCoolingDown(modelId) {
  const until = modelCooldownUntil.get(modelId);
  if (!until) return false;
  if (Date.now() > until) {
    modelCooldownUntil.delete(modelId);
    return false;
  }
  return true;
}

function markModelCooldown(modelId, durationMs) {
  modelCooldownUntil.set(modelId, Date.now() + durationMs);
}

async function getSettings() {
  const stored = await chrome.storage.local.get(null);
  const merged = { ...DEFAULT_SETTINGS, ...stored };
  if (!merged.model || isBlockedOrPaidOnlyModel(merged.model)) {
    merged.model = DEFAULT_GEMINI_MODEL;
  }
  const ttl = Number(merged.memoryTtlMinutes);
  merged.memoryTtlMinutes = Number.isFinite(ttl) && ttl >= 15 ? ttl : 90;
  if (merged.reverseLang === merged.targetLang) {
    merged.reverseLang = merged.targetLang === "en" ? "vi" : "en";
  }
  return merged;
}

function hasAIConfigured(settings) {
  if (settings.engineMode === "free") return false;
  if (settings.providerMode === "ollama") return Boolean((settings.ollamaUrl || "").trim());
  return Boolean((settings.apiKey || "").trim() || (settings.groqApiKey || "").trim());
}

function resolveInitialTargetLang(selectedText, settings, overrideTargetLang) {
  if (overrideTargetLang) return overrideTargetLang;
  const primary = settings.targetLang || "vi";
  if (!settings.autoReverse) return primary;

  const detected = detectHeuristicLang(selectedText);
  if (detected && sameBaseLang(detected, primary)) {
    return settings.reverseLang || (primary === "en" ? "vi" : "en");
  }
  return primary;
}

function getPurposeDescription(settings) {
  if (settings.purposeId === "custom" && (settings.customDomain || "").trim()) {
    return settings.customDomain.trim();
  }
  const preset = PURPOSE_PRESETS.find((p) => p.id === settings.purposeId) || PURPOSE_PRESETS[0];
  return preset.promptInstruction;
}

// ============================================================================
// PERSISTENT CONTEXT MEMORY STORE (Scoped by targetLang + host + sentence)
// ============================================================================

async function ensureMemoryLoaded() {
  if (memoryLoaded) return;
  const res = await chrome.storage.local.get(["contextMemory"]);
  const rawList = Array.isArray(res.contextMemory) ? res.contextMemory : [];
  let changed = false;

  contextMemoryCache = rawList
    .filter((e) => {
      const bad = !e || isCorruptedJsonText(e?.result?.translation);
      if (bad) changed = true;
      return !bad;
    })
    .map((e) => {
      if (Array.isArray(e.glossary)) {
        const cleanGloss = e.glossary.filter((g) => g && !isCorruptedJsonText(g.m));
        if (cleanGloss.length !== e.glossary.length) {
          changed = true;
          return { ...e, glossary: cleanGloss };
        }
      }
      return e;
    });

  memoryLoaded = true;
  if (changed) {
    await persistMemory();
  }
}

async function persistMemory() {
  await chrome.storage.local.set({ contextMemory: contextMemoryCache });
}

async function pruneExpiredMemory() {
  await ensureMemoryLoaded();
  const settings = await getSettings();
  const ttlMs = settings.memoryTtlMinutes * 60 * 1000;
  const now = Date.now();

  const beforeLen = contextMemoryCache.length;
  contextMemoryCache = contextMemoryCache
    .filter((entry) => entry && typeof entry.lastUsedAt === "number" && now - entry.lastUsedAt <= ttlMs)
    .sort((a, b) => b.lastUsedAt - a.lastUsedAt)
    .slice(0, MAX_CONTEXT_ENTRIES);

  if (contextMemoryCache.length !== beforeLen) {
    await persistMemory();
  }
  return contextMemoryCache.length;
}

async function clearContextMemory() {
  contextMemoryCache = [];
  memoryLoaded = true;
  await chrome.storage.local.remove("contextMemory");
}

async function lookupContextMemory({
  selectedText,
  targetSentence,
  context,
  pageHost,
  overrideTargetLang
}) {
  await pruneExpiredMemory();
  const settings = await getSettings();
  const effectiveTarget = resolveInitialTargetLang(selectedText, settings, overrideTargetLang);
  const aiActive = hasAIConfigured(settings);

  const qNorm = normalizeText(selectedText);
  if (!qNorm) return null;
  const qLemma = normalizePhraseLemma(qNorm);
  const sentNorm = normalizeText(targetSentence);
  const ctxNorm = normalizeText(context);
  const host = String(pageHost || "").toLowerCase().trim();

  let bestScore = -1;
  let bestEntry = null;
  let bestResult = null;

  for (const entry of contextMemoryCache) {
    const entryLang = entry.targetLang || "vi";
    if (entryLang !== effectiveTarget) continue;
    // If user currently has AI enabled, don't let a basic free-only cache entry block an AI upgrade
    if (aiActive && entry.isFreeOnly) continue;

    const sameSentence = Boolean(sentNorm && entry.normSentence && sentNorm === entry.normSentence);
    const sameParagraph = Boolean(
      !sameSentence &&
        ((sentNorm && entry.normContext && entry.normContext.includes(sentNorm)) ||
          (ctxNorm && entry.normSentence && ctxNorm.includes(entry.normSentence)))
    );
    const sameSite = Boolean(host && entry.pageHost && host === entry.pageHost);

    if (!sameSentence && !sameParagraph && !sameSite) continue;

    const scopeScore = sameSentence ? 100 : sameParagraph ? 60 : 30;
    const memoryScope = sameSentence || sameParagraph ? "sentence" : "page";

    const exactQuery = entry.normQuery === qNorm;
    const lemmaQuery = !exactQuery && qLemma && entry.lemmaQuery === qLemma;
    if ((exactQuery || lemmaQuery) && entry.result?.translation) {
      const score = scopeScore + (exactQuery ? 25 : 12);
      if (score > bestScore) {
        bestScore = score;
        bestEntry = entry;
        bestResult = {
          translation: entry.result.translation,
          explanation: entry.result.explanation || "",
          contextSentence: sameSentence ? entry.result.contextSentence || entry.sentenceTrans || "" : "",
          keyTerms: sameSentence ? entry.result.keyTerms || [] : [],
          sourceLang: entry.sourceLang || "auto",
          targetLang: effectiveTarget,
          model: entry.result.model || "",
          memoryScope,
          isFinal: true
        };
      }
    }

    if (sentNorm && entry.normSentence === qNorm && entry.sentenceTrans) {
      const score = scopeScore + 22;
      if (score > bestScore) {
        bestScore = score;
        bestEntry = entry;
        bestResult = {
          translation: entry.sentenceTrans,
          explanation: "",
          contextSentence: "",
          keyTerms: (entry.glossary || []).slice(0, 3).map((g) => ({ term: g.t, meaning: g.m })),
          sourceLang: entry.sourceLang || "auto",
          targetLang: effectiveTarget,
          model: entry.result?.model || "",
          memoryScope,
          isFinal: true
        };
      }
    }

    if (Array.isArray(entry.glossary)) {
      for (const g of entry.glossary) {
        const exactGloss = g.norm === qNorm;
        const lemmaGloss = !exactGloss && qLemma && g.lemma === qLemma;
        if (exactGloss || lemmaGloss) {
          const score = scopeScore + (exactGloss ? 20 : 10);
          if (score > bestScore) {
            bestScore = score;
            bestEntry = entry;
            bestResult = {
              translation: g.m,
              explanation: g.e || "",
              contextSentence: sameSentence ? entry.sentenceTrans || "" : "",
              keyTerms: [],
              sourceLang: entry.sourceLang || "auto",
              targetLang: effectiveTarget,
              model: entry.result?.model || "",
              memoryScope,
              isFinal: true
            };
          }
          break;
        }
      }
    }
  }

  if (bestEntry && bestResult) {
    bestEntry.lastUsedAt = Date.now();
    await persistMemory();
    return bestResult;
  }

  return null;
}

async function saveToContextMemory(
  { selectedText, targetSentence, context, pageHost, targetLang, sourceLang, isFreeOnly },
  output
) {
  await ensureMemoryLoaded();
  const now = Date.now();
  const host = String(pageHost || "").toLowerCase().trim();
  const qNorm = normalizeText(selectedText);
  const sentNorm = normalizeText(targetSentence || selectedText);
  const ctxNorm = normalizeText(context || targetSentence || selectedText).slice(0, 550);

  const glossaryMap = new Map();
  function addGlossaryItem(term, meaning, explanation) {
    const cleanT = String(term || "").trim();
    const cleanM = String(meaning || "").trim();
    const norm = normalizeText(cleanT);
    if (!norm || !cleanM || norm.length > 90 || isCorruptedJsonText(cleanM)) return;
    const existing = glossaryMap.get(norm);
    glossaryMap.set(norm, {
      t: cleanT,
      norm,
      lemma: normalizePhraseLemma(norm),
      m: cleanM,
      e: String(explanation || existing?.e || "").trim()
    });
  }

  if (Array.isArray(output.sentenceGlossary)) {
    for (const g of output.sentenceGlossary) {
      addGlossaryItem(g?.t || g?.term, g?.m || g?.meaning, g?.e || g?.explanation);
    }
  }
  if (Array.isArray(output.keyTerms)) {
    for (const kt of output.keyTerms) {
      addGlossaryItem(kt?.term, kt?.meaning, "");
    }
  }
  if (qNorm && qNorm.split(" ").length <= 8) {
    addGlossaryItem(selectedText, output.translation, output.explanation);
  }

  const glossaryList = Array.from(glossaryMap.values());
  const sentenceTrans =
    output.contextSentence || (sentNorm === qNorm ? output.translation : "");

  const existingIdx = contextMemoryCache.findIndex(
    (e) =>
      sentNorm &&
      e.normSentence === sentNorm &&
      e.pageHost === host &&
      (e.targetLang || "vi") === targetLang
  );

  const resultRecord = {
    translation: output.translation,
    explanation: output.explanation || "",
    contextSentence: output.contextSentence || "",
    keyTerms: output.keyTerms || [],
    model: output.model || ""
  };

  if (existingIdx !== -1) {
    const existing = contextMemoryCache[existingIdx];
    const mergedMap = new Map();
    for (const g of existing.glossary || []) mergedMap.set(g.norm, g);
    for (const g of glossaryList) mergedMap.set(g.norm, g);

    existing.normQuery = qNorm;
    existing.lemmaQuery = normalizePhraseLemma(qNorm);
    existing.normContext = ctxNorm || existing.normContext;
    existing.sentenceTrans = sentenceTrans || existing.sentenceTrans;
    existing.sourceLang = sourceLang || existing.sourceLang || "auto";
    existing.isFreeOnly = Boolean(existing.isFreeOnly && isFreeOnly);
    existing.result = resultRecord;
    existing.glossary = Array.from(mergedMap.values()).slice(0, 25);
    existing.lastUsedAt = now;

    contextMemoryCache.splice(existingIdx, 1);
    contextMemoryCache.unshift(existing);
  } else {
    contextMemoryCache.unshift({
      id: now.toString(36) + Math.random().toString(36).slice(2, 6),
      targetLang,
      sourceLang: sourceLang || "auto",
      isFreeOnly: Boolean(isFreeOnly),
      pageHost: host,
      normQuery: qNorm,
      lemmaQuery: normalizePhraseLemma(qNorm),
      normSentence: sentNorm,
      normContext: ctxNorm,
      sentenceTrans,
      result: resultRecord,
      glossary: glossaryList.slice(0, 25),
      createdAt: now,
      lastUsedAt: now
    });
  }

  if (contextMemoryCache.length > MAX_CONTEXT_ENTRIES) {
    contextMemoryCache = contextMemoryCache
      .sort((a, b) => b.lastUsedAt - a.lastUsedAt)
      .slice(0, MAX_CONTEXT_ENTRIES);
  }

  await persistMemory();
}

function ensureCleanupAlarm() {
  chrome.alarms.get(CLEANUP_ALARM_NAME, (alarm) => {
    if (!alarm) {
      chrome.alarms.create(CLEANUP_ALARM_NAME, { periodInMinutes: 10 });
    }
  });
}

ensureCleanupAlarm();

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === CLEANUP_ALARM_NAME) {
    pruneExpiredMemory().catch(() => {});
  }
});

// ============================================================================
// ZERO-KEY FREE RICH DICTIONARY & SENTENCE ENGINE (Works immediately, 0 keys!)
// ============================================================================

async function fetchWithTimeout(url, options = {}, timeoutMs = 7000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function queryPublicTranslate(text, targetLang) {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=${encodeURIComponent(targetLang)}&dt=t&dt=bd&q=${encodeURIComponent(text)}`;
  const res = await fetchWithTimeout(url, {}, 3500);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();

  const translation = Array.isArray(json?.[0])
    ? json[0].map((seg) => seg?.[0] || "").join("").trim()
    : "";
  const detectedSource = typeof json?.[2] === "string" ? json[2] : "auto";

  // Extract concise part-of-speech meanings if single word / short phrase
  let posNotes = "";
  if (Array.isArray(json?.[1])) {
    const groups = json[1]
      .slice(0, 2)
      .map((entry) => {
        const pos = entry?.[0];
        const terms = Array.isArray(entry?.[1]) ? entry[1].slice(0, 4).join(", ") : "";
        return pos && terms ? `${pos}: ${terms}` : "";
      })
      .filter(Boolean);
    posNotes = groups.join("  ·  ");
  }

  return { translation, detectedSource, posNotes };
}

async function freeRichTranslate({
  selectedText,
  targetSentence = "",
  context = "",
  pageHost = "",
  overrideTargetLang = ""
}) {
  const cleanText = String(selectedText || "").trim();
  if (!cleanText) throw new Error("Empty selection");

  const settings = await getSettings();
  let effectiveTarget = resolveInitialTargetLang(cleanText, settings, overrideTargetLang);

  let primary = await queryPublicTranslate(cleanText, effectiveTarget);

  // Smart auto-reverse if detected source language matches target language (e.g., English selected when target is English)
  if (
    !overrideTargetLang &&
    settings.autoReverse &&
    primary.detectedSource &&
    sameBaseLang(primary.detectedSource, effectiveTarget)
  ) {
    const fallbackReverse =
      settings.reverseLang && !sameBaseLang(settings.reverseLang, effectiveTarget)
        ? settings.reverseLang
        : sameBaseLang(effectiveTarget, "en")
          ? "vi"
          : "en";
    effectiveTarget = fallbackReverse;
    primary = await queryPublicTranslate(cleanText, effectiveTarget);
  }

  // If short word/phrase inside a sentence, also translate the context sentence in parallel
  let contextSentenceTrans = "";
  const cleanSent = String(targetSentence || "").trim();
  const wordCount = cleanText.split(/\s+/).length;
  if (
    wordCount <= 6 &&
    cleanSent &&
    normalizeText(cleanSent) !== normalizeText(cleanText) &&
    cleanSent.length <= 340
  ) {
    try {
      const sentRes = await queryPublicTranslate(cleanSent, effectiveTarget);
      contextSentenceTrans = sentRes.translation;
    } catch (_) {}
  }

  const aiWillFollow = hasAIConfigured(settings);
  const result = {
    translation: primary.translation,
    explanation: primary.posNotes,
    contextSentence: contextSentenceTrans,
    keyTerms: [],
    sourceLang: primary.detectedSource || "auto",
    targetLang: effectiveTarget,
    model: "free",
    isFinal: !aiWillFollow
  };

  // Cache into ContextStore if running in Zero-Key mode so repeated lookups are 0ms
  if (!aiWillFollow && result.translation) {
    await saveToContextMemory(
      {
        selectedText: cleanText,
        targetSentence: cleanSent || cleanText,
        context,
        pageHost,
        targetLang: effectiveTarget,
        sourceLang: result.sourceLang,
        isFreeOnly: true
      },
      result
    );
  }

  return result;
}

// ============================================================================
// OPTIONAL AI CONTEXTUAL ENGINES (Gemini + Groq + Ollama Local)
// ============================================================================

function unescapeJsonFragment(str) {
  return String(str || "")
    .replace(/\\"/g, '"')
    .replace(/\\n/g, " ")
    .replace(/\\t/g, " ")
    .replace(/\\\\/g, "\\")
    .trim();
}

function salvagePartialJson(text) {
  const transMatch = text.match(/"translation"\s*:\s*"((?:\\.|[^"\\])*)/);
  if (!transMatch) return null;
  const expMatch = text.match(/"explanation"\s*:\s*"((?:\\.|[^"\\])*)/);
  const sentMatch = text.match(/"contextSentence"\s*:\s*"((?:\\.|[^"\\])*)/);
  return {
    translation: unescapeJsonFragment(transMatch[1]),
    explanation: expMatch ? unescapeJsonFragment(expMatch[1]) : "",
    contextSentence: sentMatch ? unescapeJsonFragment(sentMatch[1]) : "",
    keyTerms: [],
    sentenceGlossary: []
  };
}

function parseAIJson(rawText, modelLabel) {
  let parsed = null;
  const cleaned = String(rawText || "")
    .replace(/^```json\s*/i, "")
    .replace(/```\s*$/i, "")
    .trim();

  try {
    parsed = JSON.parse(cleaned);
  } catch (_) {
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        parsed = JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
      } catch (_) {}
    }
    if (!parsed) {
      parsed = salvagePartialJson(cleaned);
    }
  }

  if (!parsed || typeof parsed !== "object") {
    parsed = {
      translation: cleaned,
      explanation: "",
      contextSentence: "",
      keyTerms: [],
      sentenceGlossary: []
    };
  }

  return {
    translation: parsed.translation || "",
    explanation: parsed.explanation || "",
    contextSentence: parsed.contextSentence || parsed.contextSentenceVi || "",
    keyTerms: Array.isArray(parsed.keyTerms) ? parsed.keyTerms.slice(0, 3) : [],
    sentenceGlossary: Array.isArray(parsed.sentenceGlossary) ? parsed.sentenceGlossary.slice(0, 15) : [],
    sourceLang: parsed.sourceLang || "auto",
    model: modelLabel
  };
}

function buildUniversalAIPrompt({
  selectedText,
  targetSentence,
  context,
  pageTitle,
  targetLangCode,
  purposeDesc
}) {
  const langMeta = getLanguageMeta(targetLangCode);
  const targetLangLabel = `${langMeta.englishName} (${langMeta.name}, code: ${langMeta.code})`;
  const sentence = (targetSentence || selectedText).slice(0, 340);
  const isShort = selectedText.trim().split(/\s+/).length <= 6;

  return `Role: Expert context-aware translator.
Purpose / Domain: ${purposeDesc}
Target Output Language: ${targetLangLabel}
Page Title: ${pageTitle || "N/A"}
Surrounding Context: """${(context || sentence).slice(0, 460)}"""
Sentence: """${sentence}"""
Selected Text: """${selectedText}"""

Instructions:
1. Detect the source language of Selected Text ("sourceLang" ISO code, e.g., "en", "ja", "vi", "fr").
2. Translate Selected Text accurately and naturally into ${targetLangLabel} based strictly on its meaning in Sentence & Surrounding Context.
3. "explanation": 1 brief, clear sentence in ${targetLangLabel} explaining the nuance, usage, or domain meaning in this context (leave "" if Selected Text is a long plain paragraph that needs no explanation).
4. "contextSentence": ${isShort ? `Natural translation of Sentence into ${targetLangLabel}.` : '""'}
5. "keyTerms": up to 2 notable terms in Selected Text [{"term":"source term","meaning":"meaning in ${langMeta.englishName}"}], or [].
6. "sentenceGlossary": Extract 6 to 10 important words or phrases from Sentence (skip trivial stopwords) with their contextual meaning in ${targetLangLabel}: [{"t":"exact word/phrase in Sentence","m":"meaning in ${langMeta.englishName}","e":"short 1-sentence note in ${langMeta.englishName}"}].

Return ONLY valid JSON:
{"sourceLang":"en","translation":"...","explanation":"...","contextSentence":"...","keyTerms":[],"sentenceGlossary":[{"t":"...","m":"...","e":"..."}]}`;
}

async function listAvailableModels(apiKey) {
  const cleanKey = (apiKey || "").trim();
  if (!cleanKey) throw new Error("Missing Gemini API Key");

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(cleanKey)}`;
  const response = await fetchWithTimeout(endpoint, {}, 5000);
  if (!response.ok) {
    let msg = `HTTP ${response.status}`;
    try {
      const err = await response.json();
      if (err?.error?.message) msg = err.error.message;
    } catch (_) {}
    throw new Error(msg);
  }
  const data = await response.json();
  const models = (data.models || [])
    .filter(
      (m) =>
        Array.isArray(m.supportedGenerationMethods) &&
        m.supportedGenerationMethods.includes("generateContent") &&
        typeof m.name === "string"
    )
    .map((m) => m.name.replace(/^models\//, ""))
    .filter((id) => isUsableFreeTextModel(id))
    .sort((a, b) => scoreModelPriority(a) - scoreModelPriority(b) || a.localeCompare(b));

  discoveredGeminiModels = models;
  discoveredForKeyPrefix = cleanKey.slice(0, 10);
  return { models };
}

async function getGeminiCandidateChain(apiKey, preferredModel) {
  const keyPrefix = apiKey.slice(0, 10);
  if (!discoveredGeminiModels || discoveredForKeyPrefix !== keyPrefix) {
    try {
      await listAvailableModels(apiKey);
    } catch (_) {}
  }

  const cleanPref = isBlockedOrPaidOnlyModel(preferredModel) ? DEFAULT_GEMINI_MODEL : preferredModel;
  const discovered =
    Array.isArray(discoveredGeminiModels) && discoveredGeminiModels.length > 0
      ? discoveredGeminiModels
      : [DEFAULT_GEMINI_MODEL];

  const ordered = [];
  if (discovered.includes(cleanPref)) ordered.push(cleanPref);
  for (const m of discovered) {
    if (!ordered.includes(m)) ordered.push(m);
  }

  const healthy = ordered.filter((m) => !isModelCoolingDown(m));
  const tempCooling = ordered.filter((m) => {
    const until = modelCooldownUntil.get(m);
    return until && until - Date.now() < 5 * 60 * 1000 && until > Date.now();
  });

  return [...healthy, ...tempCooling].slice(0, 6);
}

function sleepMs(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function callSingleGeminiModel(apiKey, model, prompt) {
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;
  const supportsJsonMime = model.toLowerCase().startsWith("gemini-");

  const generationConfig = {
    temperature: 0.1,
    maxOutputTokens: 3072
  };
  if (supportsJsonMime) {
    generationConfig.responseMimeType = "application/json";
  }

  const response = await fetchWithTimeout(
    endpoint,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig
      })
    },
    9000
  );

  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    try {
      const errJson = await response.json();
      if (errJson?.error?.message) detail = errJson.error.message;
    } catch (_) {}

    const lower = detail.toLowerCase();
    const isZeroQuotaOrUnavailable =
      response.status === 404 ||
      lower.includes("limit: 0") ||
      lower.includes("no longer available") ||
      lower.includes("not found") ||
      lower.includes("not supported");

    if (isZeroQuotaOrUnavailable) {
      markModelCooldown(model, 24 * 60 * 60 * 1000);
      const err = new Error(detail);
      err.retryable = true;
      err.isZeroQuota = true;
      throw err;
    }

    const isOverloaded =
      response.status === 503 ||
      response.status === 429 ||
      response.status === 500 ||
      lower.includes("high demand") ||
      lower.includes("overloaded") ||
      lower.includes("resource exhausted") ||
      lower.includes("quota");

    if (isOverloaded) {
      markModelCooldown(model, response.status === 429 ? 90 * 1000 : 25 * 1000);
      const err = new Error(detail);
      err.retryable = true;
      throw err;
    }

    const fatalErr = new Error(detail);
    fatalErr.retryable = false;
    throw fatalErr;
  }

  const data = await response.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) {
    markModelCooldown(model, 30 * 1000);
    const err = new Error("Empty response");
    err.retryable = true;
    throw err;
  }

  return parseAIJson(rawText, model);
}

async function callGeminiWithFailover(apiKey, preferredModel, prompt) {
  const candidates = await getGeminiCandidateChain(apiKey, preferredModel);
  let lastTransientError = null;
  let lastAnyError = null;

  for (let i = 0; i < candidates.length; i++) {
    const model = candidates[i];
    try {
      return await callSingleGeminiModel(apiKey, model, prompt);
    } catch (err) {
      lastAnyError = err;
      if (!err.isZeroQuota) lastTransientError = err;
      if (err.name === "AbortError") {
        markModelCooldown(model, 30 * 1000);
        continue;
      }
      if (err.retryable) {
        if (i < candidates.length - 1 && !err.isZeroQuota) {
          await sleepMs(200);
        }
        continue;
      }
      throw err;
    }
  }

  if (candidates.length > 0 && lastTransientError) {
    await sleepMs(450);
    try {
      return await callSingleGeminiModel(apiKey, candidates[0], prompt);
    } catch (retryErr) {
      if (!retryErr.isZeroQuota) lastTransientError = retryErr;
    }
  }

  throw new Error(lastTransientError?.message || lastAnyError?.message || "Gemini busy");
}

async function callGroqWithFailover(groqApiKey, prompt) {
  const groqModels = ["llama-3.3-70b-versatile", "llama-3.1-8b-instant"];
  let lastErr = null;

  for (const model of groqModels) {
    if (isModelCoolingDown(`groq:${model}`)) continue;
    try {
      const response = await fetchWithTimeout(
        "https://api.groq.com/openai/v1/chat/completions",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${groqApiKey}`
          },
          body: JSON.stringify({
            model,
            temperature: 0.1,
            max_tokens: 1500,
            response_format: { type: "json_object" },
            messages: [
              {
                role: "system",
                content: "You are a precise multilingual context-aware translator. Always return valid JSON."
              },
              { role: "user", content: prompt }
            ]
          })
        },
        5500
      );

      if (!response.ok) {
        let msg = `HTTP ${response.status}`;
        try {
          const j = await response.json();
          if (j?.error?.message) msg = j.error.message;
        } catch (_) {}
        if (response.status === 429 || response.status >= 500 || response.status === 404) {
          markModelCooldown(`groq:${model}`, 2 * 60 * 1000);
          lastErr = new Error(msg);
          continue;
        }
        throw new Error(msg);
      }

      const data = await response.json();
      const rawText = data?.choices?.[0]?.message?.content;
      if (!rawText) throw new Error("Empty Groq response");
      return parseAIJson(rawText, `groq/${model.replace("-versatile", "")}`);
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error("Groq unavailable");
}

async function callOllamaLocal(ollamaUrl, ollamaModel, prompt) {
  const baseUrl = String(ollamaUrl || "http://localhost:11434").replace(/\/+$/, "");
  const model = String(ollamaModel || "qwen2.5:7b").trim();

  const response = await fetchWithTimeout(
    `${baseUrl}/api/chat`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        stream: false,
        format: "json",
        messages: [
          {
            role: "system",
            content: "You are a precise multilingual context-aware translator. Return valid JSON."
          },
          { role: "user", content: prompt }
        ]
      })
    },
    12000
  );

  if (!response.ok) {
    throw new Error(`Ollama HTTP ${response.status}`);
  }
  const data = await response.json();
  const rawText = data?.message?.content;
  if (!rawText) throw new Error("Empty Ollama response");
  return parseAIJson(rawText, `ollama/${model}`);
}

async function translateContextual(payload) {
  const {
    selectedText,
    targetSentence = "",
    context = "",
    pageTitle = "",
    pageHost = "",
    overrideTargetLang = "",
    detectedSourceHint = "",
    forceRefresh = false
  } = payload || {};

  const settings = await getSettings();

  // Determine effective target language (accounting for auto-reverse & Stage 1 detected source hint)
  let effectiveTarget = resolveInitialTargetLang(selectedText, settings, overrideTargetLang);
  if (
    !overrideTargetLang &&
    settings.autoReverse &&
    detectedSourceHint &&
    sameBaseLang(detectedSourceHint, effectiveTarget)
  ) {
    effectiveTarget =
      settings.reverseLang && !sameBaseLang(settings.reverseLang, effectiveTarget)
        ? settings.reverseLang
        : sameBaseLang(effectiveTarget, "en")
          ? "vi"
          : "en";
  }

  if (!forceRefresh) {
    const memoryHit = await lookupContextMemory({
      selectedText,
      targetSentence,
      context,
      pageHost,
      overrideTargetLang: effectiveTarget
    });
    if (memoryHit) return memoryHit;
  }

  // If no AI key / Ollama configured, or user chose Free Instant Only -> serve Zero-Key rich translation
  if (!hasAIConfigured(settings)) {
    return await freeRichTranslate({
      selectedText,
      targetSentence,
      context,
      pageHost,
      overrideTargetLang: effectiveTarget
    });
  }

  const geminiKey = (settings.apiKey || "").trim();
  const groqKey = (settings.groqApiKey || "").trim();
  const mode = settings.providerMode || "auto";
  const purposeDesc = getPurposeDescription(settings);
  const preferredModel = (settings.model || DEFAULT_GEMINI_MODEL).trim();

  const prompt = buildUniversalAIPrompt({
    selectedText,
    targetSentence,
    context,
    pageTitle,
    targetLangCode: effectiveTarget,
    purposeDesc
  });

  let aiOutput = null;

  if (mode === "ollama") {
    aiOutput = await callOllamaLocal(settings.ollamaUrl, settings.ollamaModel, prompt);
  } else if (mode === "groq" || (mode === "auto" && groqKey)) {
    if (groqKey) {
      try {
        aiOutput = await callGroqWithFailover(groqKey, prompt);
      } catch (groqErr) {
        if (!geminiKey) throw groqErr;
      }
    }
    if (!aiOutput && geminiKey) {
      aiOutput = await callGeminiWithFailover(geminiKey, preferredModel, prompt);
    }
  } else {
    if (geminiKey) {
      try {
        aiOutput = await callGeminiWithFailover(geminiKey, preferredModel, prompt);
      } catch (geminiErr) {
        if (!groqKey) throw geminiErr;
      }
    }
    if (!aiOutput && groqKey) {
      aiOutput = await callGroqWithFailover(groqKey, prompt);
    }
  }

  // If AI detected source language matches target language and no manual override, auto-reverse!
  if (
    !overrideTargetLang &&
    settings.autoReverse &&
    aiOutput?.sourceLang &&
    sameBaseLang(aiOutput.sourceLang, effectiveTarget)
  ) {
    const reversedTarget =
      settings.reverseLang && !sameBaseLang(settings.reverseLang, effectiveTarget)
        ? settings.reverseLang
        : sameBaseLang(effectiveTarget, "en")
          ? "vi"
          : "en";
    return await translateContextual({
      ...payload,
      overrideTargetLang: reversedTarget,
      forceRefresh: true
    });
  }

  const sourceLang = aiOutput.sourceLang || detectedSourceHint || "auto";

  await saveToContextMemory(
    {
      selectedText,
      targetSentence,
      context,
      pageHost,
      targetLang: effectiveTarget,
      sourceLang,
      isFreeOnly: false
    },
    aiOutput
  );

  const sameAsSentence =
    normalizeText(selectedText) === normalizeText(targetSentence) &&
    selectedText.trim().split(/\s+/).length > 6;

  return {
    translation: aiOutput.translation,
    explanation: aiOutput.explanation,
    contextSentence: sameAsSentence ? "" : aiOutput.contextSentence,
    keyTerms: aiOutput.keyTerms,
    sourceLang,
    targetLang: effectiveTarget,
    model: aiOutput.model,
    indexedCount: Array.isArray(aiOutput.sentenceGlossary) ? aiOutput.sentenceGlossary.length : 0,
    isFinal: true
  };
}

async function testAIConnections(testSettings) {
  const cleanGemini = (testSettings.apiKey || "").trim();
  const cleanGroq = (testSettings.groqApiKey || "").trim();
  const mode = testSettings.providerMode || "auto";
  const testPrompt =
    'Return JSON: {"sourceLang":"en","translation":"OK","explanation":"","contextSentence":"","keyTerms":[],"sentenceGlossary":[]}';

  const results = [];

  if (mode === "ollama") {
    const t0 = Date.now();
    const r = await callOllamaLocal(testSettings.ollamaUrl, testSettings.ollamaModel, testPrompt);
    return { summary: `${r.model} (${Date.now() - t0}ms)` };
  }

  if (!cleanGemini && !cleanGroq) {
    throw new Error("NO_AI_KEY");
  }

  if (cleanGroq && (mode === "groq" || mode === "auto")) {
    const t0 = Date.now();
    const r = await callGroqWithFailover(cleanGroq, testPrompt);
    results.push(`${r.model} (${Date.now() - t0}ms)`);
  }

  if (cleanGemini && (mode !== "groq" || !cleanGroq)) {
    const t0 = Date.now();
    const r = await callGeminiWithFailover(
      cleanGemini,
      (testSettings.model || DEFAULT_GEMINI_MODEL).trim(),
      testPrompt
    );
    results.push(`${r.model} (${Date.now() - t0}ms)`);
  }

  return { summary: results.join(" + ") };
}

// ============================================================================
// TAB INJECTION & BROWSER TRIGGERS
// ============================================================================

const CONTENT_SCRIPT_FILES = ["src/shared/constants.js", "src/content/index.js"];

async function injectIntoExistingTabs() {
  try {
    const tabs = await chrome.tabs.query({ url: ["http://*/*", "https://*/*"] });
    for (const tab of tabs) {
      if (!tab.id) continue;
      chrome.scripting
        .executeScript({
          target: { tabId: tab.id, allFrames: true },
          files: CONTENT_SCRIPT_FILES
        })
        .catch(() => {});
    }
  } catch (_) {}
}

async function rebuildContextMenu() {
  const settings = await getSettings();
  const title =
    settings.uiLang === "en"
      ? 'Translate in context: "%s"'
      : 'Dịch theo ngữ cảnh: "%s"';

  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "contextlens-translate",
      title,
      contexts: ["selection"]
    });
  });
}

chrome.runtime.onInstalled.addListener(() => {
  rebuildContextMenu();
  ensureCleanupAlarm();
  pruneExpiredMemory().catch(() => {});
  injectIntoExistingTabs();
});

chrome.runtime.onStartup.addListener(() => {
  rebuildContextMenu();
  ensureCleanupAlarm();
  pruneExpiredMemory().catch(() => {});
});

chrome.storage.onChanged.addListener((changes) => {
  if (changes.uiLang) {
    rebuildContextMenu();
  }
});

function openQuickTranslatePopup(text, tab) {
  const params = new URLSearchParams({
    text: text || "",
    title: tab?.title || "",
    url: tab?.url || ""
  });
  chrome.windows.create({
    url: chrome.runtime.getURL(`src/quick/quick.html?${params.toString()}`),
    type: "popup",
    width: 440,
    height: 380,
    focused: true
  });
}

async function sendTranslateMsg(tabId, msg, frameId) {
  if (typeof frameId === "number") {
    return await chrome.tabs.sendMessage(tabId, msg, { frameId });
  }
  try {
    const mainRes = await chrome.tabs.sendMessage(tabId, msg, { frameId: 0 });
    if (mainRes && mainRes.handled) return mainRes;
  } catch (_) {}
  return await chrome.tabs.sendMessage(tabId, msg);
}

async function triggerTranslateInTab(tab, selectionText = "", frameId = undefined) {
  if (!tab || !tab.id) return;
  const msg = {
    type: "TRIGGER_TRANSLATE",
    selectionText: selectionText || ""
  };

  try {
    const res = await sendTranslateMsg(tab.id, msg, frameId);
    if (res && res.handled) return;
  } catch (_) {}

  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id, allFrames: true },
      files: CONTENT_SCRIPT_FILES
    });
    const res2 = await sendTranslateMsg(tab.id, msg, frameId);
    if (res2 && res2.handled) return;
  } catch (_) {}

  if (selectionText) {
    openQuickTranslatePopup(selectionText, tab);
  }
}

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === "contextlens-translate" && tab) {
    triggerTranslateInTab(tab, info.selectionText || "", info.frameId);
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command === "translate-selection") {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (tab) {
      triggerTranslateInTab(tab, "");
    }
  }
});

// ============================================================================
// MESSAGE ROUTER
// ============================================================================

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message.type === "CHECK_MEMORY") {
    lookupContextMemory(message.payload || {})
      .then((data) => sendResponse({ ok: true, hit: Boolean(data), data }))
      .catch(() => sendResponse({ ok: false, hit: false }));
    return true;
  }

  if (message.type === "FAST_TRANSLATE") {
    freeRichTranslate(message.payload || {})
      .then((data) => sendResponse({ ok: true, data }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (message.type === "TRANSLATE") {
    translateContextual(message.payload || {})
      .then((data) => sendResponse({ ok: true, data }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (message.type === "GET_MEMORY_STATS") {
    pruneExpiredMemory()
      .then((count) => {
        const wordCount = contextMemoryCache.reduce(
          (acc, e) => acc + (Array.isArray(e.glossary) ? e.glossary.length : 0),
          0
        );
        sendResponse({ ok: true, entryCount: count, wordCount });
      })
      .catch(() => sendResponse({ ok: false, entryCount: 0, wordCount: 0 }));
    return true;
  }

  if (message.type === "CLEAR_MEMORY") {
    clearContextMemory()
      .then(() => sendResponse({ ok: true }))
      .catch(() => sendResponse({ ok: false }));
    return true;
  }

  if (message.type === "LIST_MODELS") {
    listAvailableModels(message.payload?.apiKey)
      .then((data) => sendResponse({ ok: true, data }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (message.type === "TEST_API") {
    testAIConnections(message.payload || {})
      .then((data) => sendResponse({ ok: true, data }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (message.type === "SAVE_VOCAB") {
    chrome.storage.local.get(["vocabList"], (res) => {
      const list = Array.isArray(res.vocabList) ? res.vocabList : [];
      const item = {
        id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
        ...message.payload,
        savedAt: new Date().toISOString()
      };
      const filtered = list.filter(
        (x) =>
          !(
            x.selectedText?.toLowerCase() === item.selectedText?.toLowerCase() &&
            (x.targetLang || "vi") === (item.targetLang || "vi")
          )
      );
      filtered.unshift(item);
      chrome.storage.local.set({ vocabList: filtered.slice(0, 400) }, () => {
        sendResponse({ ok: true, item });
      });
    });
    return true;
  }

  return false;
});

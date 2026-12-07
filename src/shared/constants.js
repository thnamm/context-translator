/**
 * ContextLens — Central Configuration & Localization (VI / EN)
 * Contributors can easily add new languages, translation modes, or UI translations here.
 */
(() => {
  const SUPPORTED_LANGUAGES = [
    { code: "vi", name: "Tiếng Việt", englishName: "Vietnamese" },
    { code: "en", name: "English", englishName: "English" },
    { code: "ja", name: "日本語", englishName: "Japanese" },
    { code: "ko", name: "한국어", englishName: "Korean" },
    { code: "zh-CN", name: "中文 (简体)", englishName: "Simplified Chinese" },
    { code: "zh-TW", name: "中文 (繁體)", englishName: "Traditional Chinese" },
    { code: "fr", name: "Français", englishName: "French" },
    { code: "de", name: "Deutsch", englishName: "German" },
    { code: "es", name: "Español", englishName: "Spanish" },
    { code: "ru", name: "Русский", englishName: "Russian" },
    { code: "pt", name: "Português", englishName: "Portuguese" },
    { code: "th", name: "ไทย", englishName: "Thai" },
    { code: "id", name: "Bahasa Indonesia", englishName: "Indonesian" }
  ];

  const PURPOSE_PRESETS = [
    {
      id: "general",
      labelVi: "Đọc hiểu chung & Tin tức",
      labelEn: "General Reading & News",
      promptInstruction:
        "General everyday reading, articles, and news. Use clear, natural, easy-to-read phrasing."
    },
    {
      id: "learning",
      labelVi: "Học ngoại ngữ",
      labelEn: "Language Learning",
      promptInstruction:
        "Language learning. Clearly explain word usage, nuance, or common collocations in the sentence."
    },
    {
      id: "tech",
      labelVi: "Lập trình, IT & Kỹ thuật",
      labelEn: "Software, IT & Engineering",
      promptInstruction:
        "Software engineering, computer science, cybersecurity, and technical docs. Keep standard technical terms in parentheses when helpful."
    },
    {
      id: "academic",
      labelVi: "Học thuật & Kinh doanh",
      labelEn: "Academic & Business",
      promptInstruction:
        "Academic papers, research, finance, and formal business communication. Use precise, formal terminology."
    },
    {
      id: "custom",
      labelVi: "Tùy chỉnh lĩnh vực riêng...",
      labelEn: "Custom domain...",
      promptInstruction: ""
    }
  ];

  const DEFAULT_UI_LANG =
    typeof navigator !== "undefined" &&
    typeof navigator.language === "string" &&
    navigator.language.toLowerCase().startsWith("vi")
      ? "vi"
      : "en";

  const DEFAULT_SETTINGS = {
    uiLang: DEFAULT_UI_LANG,
    theme: "auto", // "auto" | "light" | "dark"
    targetLang: DEFAULT_UI_LANG === "vi" ? "vi" : "en",
    reverseLang: DEFAULT_UI_LANG === "vi" ? "en" : "vi",
    autoReverse: true,
    purposeId: "general",
    customDomain: "",
    engineMode: "smart", // "smart" (Free instant + AI if configured) | "free" (Zero-Key only)
    providerMode: "auto", // "auto" | "gemini" | "groq" | "ollama"
    apiKey: "",
    groqApiKey: "",
    model: "gemini-3.5-flash-lite",
    ollamaUrl: "http://localhost:11434",
    ollamaModel: "qwen2.5:7b",
    showFloatingButton: true,
    memoryTtlMinutes: 90
  };

  const I18N = {
    vi: {
      appSubtitle: "Dịch thông minh đúng ngữ cảnh",
      tabGeneral: "Tùy chọn",
      tabAI: "Nâng cấp AI",
      tabVocab: "Từ đã lưu",
      translateBtn: "Dịch",
      autoDetect: "Tự động",
      inThisSentence: "Trong câu này",
      refiningContext: "Đang phân tích sâu ngữ cảnh...",
      translating: "Đang dịch...",
      copy: "Sao chép",
      copied: "Đã chép ✓",
      saveWord: "Lưu",
      savedWord: "Đã lưu ✓",
      retranslate: "Dịch mới",
      close: "Đóng (Esc)",
      badgeMemorySentence: "Bộ nhớ câu",
      badgeMemoryPage: "Bộ nhớ trang",
      badgeFreeInstant: "Dịch nhanh",
      labelTargetLang: "Ngôn ngữ dịch sang (Đích)",
      labelReverseLang: " Tự đảo sang ngôn ngữ này nếu văn bản trùng tiếng đích",
      labelPurpose: "Mục đích sử dụng",
      placeholderCustomDomain: "VD: Y khoa, Luật, An toàn thông tin, Rust...",
      labelTheme: "Giao diện hiển thị",
      themeAuto: "Tự động theo hệ thống (Sáng / Tối)",
      themeLight: "Sáng thanh lịch (Light)",
      themeDark: "Tối dịu mắt (Dark)",
      labelShowFloating: "Hiện nút dịch nhỏ khi bôi đen văn bản",
      labelMemoryTtl: "Tự dọn bộ nhớ tạm khi không dùng",
      ttl60: "Sau 1 giờ không sử dụng",
      ttl90: "Sau 1.5 giờ không sử dụng (Khuyên dùng)",
      ttl120: "Sau 2 giờ không sử dụng",
      clearNow: "Dọn ngay",
      shortcutHint: "Mẹo: Bôi đen chữ rồi nhấn Option + T (Alt + T) hoặc Chuột phải để dịch ngay.",
      saveSettings: "Lưu thay đổi",
      savedToast: "Đã lưu cài đặt!",
      engineSectionDesc:
        "Mặc định công cụ hoạt động NGAY mà không cần API Key. Nếu muốn AI phân tích sâu sắc thái chuyên ngành, bạn có thể bật một trong các nguồn dưới đây:",
      labelEngineMode: "Chế độ hoạt động",
      engineSmart: "Tự động (Dùng ngay miễn phí · Tự bật AI nếu có Key/Ollama)",
      engineFree: "Chỉ dùng Dịch Nhanh Miễn Phí (Không gọi AI)",
      labelProviderOrder: "Nguồn AI ưu tiên (khi bật AI)",
      providerAuto: "Tự động tối ưu & dự phòng chéo",
      providerGemini: "Google Gemini API",
      providerGroq: "Groq LPU (Siêu tốc ~0.3s)",
      providerOllama: "Ollama Local (Chạy trên máy cá nhân)",
      labelGeminiKey: "Gemini API Key (Tùy chọn — Miễn phí)",
      getFreeKey: "Lấy key miễn phí",
      loadModels: "↻ Tải model",
      labelGeminiModel: "Model Gemini",
      customModelOpt: "Tự nhập tên model...",
      labelGroqKey: "Groq API Key (Tùy chọn — Siêu tốc ~0.3s)",
      labelOllama: "Ollama Local (Tùy chọn — Offline không cần key)",
      testAI: "Kiểm tra kết nối AI",
      testingAI: "Đang kiểm tra tốc độ phản hồi...",
      noKeyNeededMsg: "Chế độ Dịch Nhanh Miễn Phí đang sẵn sàng — không cần API Key!",
      searchVocab: "Tìm trong danh sách đã lưu...",
      exportMd: "Xuất .md",
      emptyVocab: "Chưa có mục nào được lưu.\nBấm \"Lưu\" trên bảng dịch để gom từ vựng ôn tập tại đây.",
      memEmpty: "Bộ nhớ tạm đang trống.",
      memStats: "Đang nhớ tạm {entries} câu (~{words} từ tra tức thì 0ms).",
      memCleared: "Đã dọn sạch bộ nhớ ngữ cảnh tạm."
    },
    en: {
      appSubtitle: "Smart context-aware translator",
      tabGeneral: "General",
      tabAI: "AI Engine",
      tabVocab: "Saved",
      translateBtn: "Translate",
      autoDetect: "Auto",
      inThisSentence: "In this sentence",
      refiningContext: "Refining context...",
      translating: "Translating...",
      copy: "Copy",
      copied: "Copied ✓",
      saveWord: "Save",
      savedWord: "Saved ✓",
      retranslate: "Refresh",
      close: "Close (Esc)",
      badgeMemorySentence: "Sentence cache",
      badgeMemoryPage: "Page cache",
      badgeFreeInstant: "Instant",
      labelTargetLang: "Translate into (Target language)",
      labelReverseLang: " Auto-translate into this language if selection matches target",
      labelPurpose: "Translation purpose",
      placeholderCustomDomain: "e.g., Medicine, Law, Cybersecurity, Rust...",
      labelTheme: "Appearance",
      themeAuto: "System Default (Auto Light / Dark)",
      themeLight: "Light",
      themeDark: "Dark",
      labelShowFloating: "Show floating button when selecting text",
      labelMemoryTtl: "Auto-clean temporary memory when idle",
      ttl60: "After 1 hour of inactivity",
      ttl90: "After 1.5 hours of inactivity (Recommended)",
      ttl120: "After 2 hours of inactivity",
      clearNow: "Clear now",
      shortcutHint: "Tip: Highlight text and press Option + T (Alt + T) or Right-click to translate.",
      saveSettings: "Save settings",
      savedToast: "Settings saved!",
      engineSectionDesc:
        "Works out-of-the-box with ZERO API keys. For deep domain-specific nuance & sentence pre-indexing, optionally connect an AI provider below:",
      labelEngineMode: "Translation engine",
      engineSmart: "Smart Hybrid (Works immediately · Uses AI when configured)",
      engineFree: "Free Instant Dictionary Only (Zero AI calls)",
      labelProviderOrder: "Preferred AI provider",
      providerAuto: "Auto-fastest with cross-provider failover",
      providerGemini: "Google Gemini API",
      providerGroq: "Groq LPU (Ultra-fast ~0.3s)",
      providerOllama: "Ollama Local (100% offline, no key)",
      labelGeminiKey: "Gemini API Key (Optional — Free tier)",
      getFreeKey: "Get free key",
      loadModels: "↻ Load models",
      labelGeminiModel: "Gemini Model",
      customModelOpt: "Custom model ID...",
      labelGroqKey: "Groq API Key (Optional — ~0.3s LPU)",
      labelOllama: "Ollama Local (Optional — Local URL & Model)",
      testAI: "Test AI Connection",
      testingAI: "Testing response speed...",
      noKeyNeededMsg: "Free Instant Mode is ready out-of-the-box — no API key needed!",
      searchVocab: "Search saved items...",
      exportMd: "Export .md",
      emptyVocab: "No saved items yet.\nClick \"Save\" on any translation card to build your vocabulary list.",
      memEmpty: "Temporary context memory is empty.",
      memStats: "Holding {entries} sentences (~{words} instant 0ms terms).",
      memCleared: "Temporary context memory cleared."
    }
  };

  function getLanguageMeta(code) {
    return (
      SUPPORTED_LANGUAGES.find((l) => l.code.toLowerCase() === String(code || "").toLowerCase()) ||
      SUPPORTED_LANGUAGES[0]
    );
  }

  function detectHeuristicLang(text) {
    const sample = String(text || "").trim();
    if (!sample) return "";
    // Vietnamese specific diacritics
    if (/[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i.test(sample)) {
      return "vi";
    }
    if (/[\u3040-\u30ff]/.test(sample)) return "ja";
    if (/[\uac00-\ud7af]/.test(sample)) return "ko";
    if (/[\u0e00-\u0e7f]/.test(sample)) return "th";
    if (/[\u0400-\u04ff]/.test(sample)) return "ru";
    if (/[\u4e00-\u9fff]/.test(sample)) return "zh-CN";
    return "";
  }

  globalThis.ContextLensConfig = {
    SUPPORTED_LANGUAGES,
    PURPOSE_PRESETS,
    DEFAULT_SETTINGS,
    I18N,
    getLanguageMeta,
    detectHeuristicLang
  };
})();

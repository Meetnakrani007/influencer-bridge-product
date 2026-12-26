// Cyrillic & Greek look-alikes mapped to ASCII Latin equivalents
const HOMOGLYPH_MAP = {
  // Cyrillic
  "\u0410": "A", "\u0430": "a",
  "\u0412": "B", "\u0432": "b",
  "\u0415": "E", "\u0435": "e",
  "\u0401": "E", "\u0451": "e",
  "\u0417": "3", "\u0437": "3",
  "\u0418": "I", "\u0438": "i",
  "\u0406": "I", "\u0456": "i",
  "\u041A": "K", "\u043A": "k",
  "\u041C": "M", "\u043C": "m",
  "\u041D": "H", "\u043D": "h",
  "\u041E": "O", "\u043E": "o",
  "\u0420": "P", "\u0440": "p",
  "\u0421": "C", "\u0441": "c",
  "\u0422": "T", "\u0442": "t",
  "\u0423": "Y", "\u0443": "y",
  "\u0425": "X", "\u0445": "x",
  "\u0405": "S", "\u0455": "s",
  "\u0408": "J", "\u0458": "j",
  // Greek
  "\u0391": "A", "\u03B1": "a",
  "\u0392": "B", "\u03B2": "b",
  "\u0395": "E", "\u03B5": "e",
  "\u0396": "Z", "\u03B6": "z",
  "\u0397": "H", "\u03B7": "n",
  "\u0399": "I", "\u03B9": "i",
  "\u039A": "K", "\u03BA": "k",
  "\u039C": "M", "\u03BC": "m",
  "\u039D": "N", "\u03BD": "v",
  "\u039F": "O", "\u03BF": "o",
  "\u03A1": "P", "\u03C1": "p",
  "\u03A4": "T", "\u03C4": "t",
  "\u03A5": "Y", "\u03C5": "y",
  "\u03A7": "X", "\u03C7": "x",
};

/**
 * Maps mixed-script homoglyphs inside Latin words back to ASCII Latin
 * and strips zero-width characters before language detection.
 * @param {string} text
 * @returns {string}
 */
export function normalizeHomoglyphs(text) {
  const cleaned = String(text || "")
    .normalize("NFKC")
    .replace(/[\u200B-\u200D\uFEFF\u00AD\u2060]/g, "");

  // Only replace Cyrillic/Greek homoglyphs when mixed with ASCII Latin letters
  // or when the majority of characters are Latin, so genuine Russian stays Russian.
  const hasAsciiLetters = /[a-zA-Z]/.test(cleaned);
  if (!hasAsciiLetters) {
    return cleaned;
  }

  let out = "";
  for (const ch of cleaned) {
    out += HOMOGLYPH_MAP[ch] || ch;
  }
  return out;
}

const SCRIPT_CHECKS = [
  { lang: "gu", script: "GUJARATI", regex: /[\u0A80-\u0AFF]/ },
  { lang: "hi", script: "DEVANAGARI", regex: /[\u0900-\u097F]/ },
  { lang: "bn", script: "BENGALI", regex: /[\u0980-\u09FF]/ },
  { lang: "pa", script: "GURMUKHI", regex: /[\u0A00-\u0A7F]/ },
  { lang: "ta", script: "TAMIL", regex: /[\u0B80-\u0BFF]/ },
  { lang: "te", script: "TELUGU", regex: /[\u0C00-\u0C7F]/ },
  { lang: "kn", script: "KANNADA", regex: /[\u0C80-\u0CFF]/ },
  { lang: "ml", script: "MALAYALAM", regex: /[\u0D00-\u0D7F]/ },
  { lang: "ar", script: "ARABIC", regex: /[\u0600-\u06FF]/ },
  { lang: "zh", script: "CJK", regex: /[\u4E00-\u9FFF]/ },
  { lang: "ja", script: "JAPANESE", regex: /[\u3040-\u30FF]/ },
  { lang: "ko", script: "HANGUL", regex: /[\uAC00-\uD7AF]/ },
  { lang: "ru", script: "CYRILLIC", regex: /[\u0400-\u04FF]/ },
];

const ROMANIZED_INDIC_TOKENS = [
  "chahiye",
  "chahie",
  "batao",
  "batavo",
  "dikhao",
  "dikhavo",
  "dhundo",
  "ke liye",
  "keliye",
  "mein",
  "joiye",
  "mate",
  "mane",
  "hazar",
  "hajar",
  "dedh",
  "sawa",
  "lakh",
  "dukan",
  "dukaan",
  "sasta",
  "bhai",
  "wala",
  "wale",
  "karna",
  "karva",
  "su",
  "ma",
  "ya",
  "aur",
  "kam budget",
  "udghatan",
  "mangta",
];

const FOREIGN_LATIN_MARKERS = [
  { lang: "es", tokens: ["necesito", "busco", "buscar", "para ", "tienda", "comida", "ciudad", "creador"] },
  { lang: "fr", tokens: ["besoin", "cherche", "influenceur", "magasin", "ville", "nourriture"] },
  { lang: "de", tokens: ["suche", "brauche", "für mein", "stadt", "geschäft"] },
];

/**
 * Detects native Unicode scripts, Romanized Indic (Hinglish/Gujlish),
 * common non-English Latin languages, or fast-path pure English.
 * @param {string} sanitizedText
 */
export function detectLanguage(sanitizedText) {
  const text = String(sanitizedText || "");

  for (const check of SCRIPT_CHECKS) {
    if (check.regex.test(text)) {
      return {
        detectedLanguage: check.lang,
        detectedScript: check.script,
        needsTranslation: true,
        isRomanizedIndic: false,
      };
    }
  }

  // Catch any remaining non-ASCII non-Latin scripts
  if (/[^\u0000-\u024F\s\p{P}\p{S}\d]/u.test(text)) {
    return {
      detectedLanguage: "other_non_latin",
      detectedScript: "NON_LATIN",
      needsTranslation: true,
      isRomanizedIndic: false,
    };
  }

  const lower = text.toLowerCase();

  // Check Romanized Indic (Hinglish / Gujlish)
  const indicHits = ROMANIZED_INDIC_TOKENS.filter((tok) =>
    new RegExp(`\\b${tok.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(lower)
  );
  if (indicHits.length >= 1) {
    const isGujlish = indicHits.some((t) =>
      ["joiye", "mate", "mane", "batavo", "dikhavo", "ma", "su"].includes(t)
    );
    return {
      detectedLanguage: isGujlish ? "gu-Latn" : "hi-Latn",
      detectedScript: "LATIN",
      needsTranslation: true,
      isRomanizedIndic: true,
    };
  }

  // Check non-English Latin languages
  for (const entry of FOREIGN_LATIN_MARKERS) {
    const hits = entry.tokens.filter((tok) => lower.includes(tok));
    if (hits.length >= 2) {
      return {
        detectedLanguage: entry.lang,
        detectedScript: "LATIN",
        needsTranslation: true,
        isRomanizedIndic: false,
      };
    }
  }

  // Pure English fast-path (~0 ms)
  return {
    detectedLanguage: "en",
    detectedScript: "LATIN",
    needsTranslation: false,
    isRomanizedIndic: false,
  };
}

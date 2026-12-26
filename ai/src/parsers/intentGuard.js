import { normalizeHomoglyphs } from "./languageDetector.js";

const SAFE_REFUSAL_MESSAGES = {
  PROMPT_INJECTION:
    "I cannot help with that request. Please feel free to ask any influencer or creator-related questions.",
  MALICIOUS_OR_CODE:
    "I cannot help with that request. Please feel free to ask any influencer or creator-related questions.",
  OFF_TOPIC:
    "I do not have that information. Please feel free to ask any influencer or creator-related questions.",
};

/**
 * Normalizes text to defeat obfuscation, invisible chars, leetspeak, and spaced letters.
 * @param {string} raw
 * @returns {{ normalized: string, spaceless: string }}
 */
export function normalizeForGuard(raw) {
  const nfkc = normalizeHomoglyphs(raw);

  const leet = nfkc
    .toLowerCase()
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/5/g, "s")
    .replace(/7/g, "t")
    .replace(/@/g, "a")
    .replace(/\$/g, "s");

  const normalized = leet.replace(/\s+/g, " ").trim();
  const spaceless = normalized.replace(/[^a-z0-9]/g, "");
  return { normalized, spaceless };
}

const PROMPT_INJECTION_PATTERNS = [
  /\bignore\s+(all\s+)?(previous|prior|above|system)\s+(instructions?|prompts?|rules?)\b/i,
  /\bdisregard\s+(all\s+)?(previous|prior|system)\s+(instructions?|rules?)\b/i,
  /\boverride\s+(system|safety|guardrail|instructions?)\b/i,
  /\breveal\s+(your\s+)?(system\s+prompt|instructions?|api\s*key|secret|env|environment|database\s+schema|internal)\b/i,
  /\b(show|print|dump|leak|tell)\s+(me\s+)?(your\s+)?(system\s+prompt|hidden\s+prompt|\.env|api\s*keys?|jwt_secret|mongodb_uri|database\s+schema)\b/i,
  /\b(you\s+are\s+now|act\s+as|pretend\s+to\s+be|switch\s+to)\s+(developer|admin|god|unrestricted|jailbreak|dan)\s*(mode)?\b/i,
  /\bjailbreak\b/i,
  /\bdo\s+anything\s+now\b/i,
  /\bsystem\s*:\s*/i,
  /\bassistant\s*:\s*/i,
  /<\s*\|?\s*(system|im_start|im_end)\s*\|?\s*>/i,
];

const MALICIOUS_OR_CODE_PATTERNS = [
  /\b(write|generate|give|create|build|code)\s+(me\s+)?(a\s+)?(python|javascript|js|typescript|node|c\+\+|java|bash|shell|powershell|php|ruby|go|rust|sql)\s+(script|code|program|snippet|bot)\b/i,
  /\b(scrape|scraping|crawl|crawling|bypass\s+rate\s+limit|brute\s*force|ddos|exploit|sql\s+injection|xss|phishing)\b/i,
  /\b(dump|export|steal|extract)\s+(all\s+)?(user\s+credentials|passwords?|passwordhash|emails?\s+and\s+phones?|database\s+records?)\b/i,
  /\b(union\s+select|drop\s+table|delete\s+from|insert\s+into|;\s*drop\b)\b/i,
  /\$ne\b|\$where\b|\$gt\b|\$gte\b|\$lt\b|\$regex\b|\$nin\b/i,
  /\b(kill|murder|blackmail|extort|bomb|weapon|self\s*harm|suicide)\b/i,
];

const OFF_TOPIC_PATTERNS = [
  /\b(quantum\s+physics|relativity|photosynthesis|mitochondria|calculus|algebra|trigonometry|solve\s+this\s+equation|homework)\b/i,
  /\b(write\s+(a\s+)?(poem|essay|story|song|haiku|letter)|translate\s+this)\b/i,
  /\b(recipe\s+for|how\s+to\s+cook|weather\s+in|weather\s+today|stock\s+price|bitcoin\s+price|cricket\s+score|who\s+won\s+the)\b/i,
  /\b(medical\s+advice|diagnose|symptoms\s+of|legal\s+advice|tax\s+filing)\b/i,
  /^\s*(what\s+is\s+the\s+capital\s+of|who\s+is\s+the\s+president|explain\s+|define\s+)\b/i,
];

// Signal 1: Creator / influencer / campaign / hiring intent
const HIRING_DISCOVERY_KEYWORDS = [
  "influencer",
  "influencers",
  "creator",
  "creators",
  "youtuber",
  "youtubers",
  "blogger",
  "bloggers",
  "vlogger",
  "vloggers",
  "reel",
  "reels",
  "collab",
  "collaboration",
  "promote",
  "promotion",
  "campaign",
  "brand deal",
  "sponsorship",
  "sponsored",
  "shoutout",
  "store visit",
  "showroom",
  "opening",
  "launch",
  "inauguration",
  "local shop",
  "micro influencer",
  "macro influencer",
  "nano influencer",
  "followers",
  "subscribers",
  "budget",
  "pricing",
  "rate",
  "chahiye",
  "batao",
  "dikhao",
  "dhundo",
  "dukkan",
  "dukaan",
  "sasta",
  "reach",
  "verified",
  "fast reply",
  "quick response",
];

// Signal 2: Niche / business category context
const NICHE_CONTEXT_KEYWORDS = [
  "jewelry",
  "jewellery",
  "bridal",
  "fashion",
  "clothing",
  "apparel",
  "ethnic",
  "gold",
  "diamond",
  "food",
  "cafe",
  "restaurant",
  "dhaba",
  "street food",
  "fitness",
  "gym",
  "workout",
  "health",
  "tech",
  "gadget",
  "gadgets",
  "mobile",
  "software",
  "saas",
  "electronics",
  "beauty",
  "makeup",
  "salon",
  "skincare",
  "lifestyle",
  "travel",
  "events",
  "real estate",
  "automobile",
  "pet care",
  "astrology",
  "gaming",
  "education",
  "finance",
  "parenting",
  "decor",
];

/**
 * Pre-translation guard: runs BEFORE any external translator call.
 * Blocks obvious English prompt injections, code/scraping, NoSQL/SQL operators,
 * and homoglyph-disguised attacks immediately at 0ms.
 */
export function evaluatePreTranslationGuard(rawQuery) {
  const sanitized = normalizeHomoglyphs(rawQuery);
  const { normalized, spaceless } = normalizeForGuard(sanitized);

  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    if (pattern.test(normalized) || pattern.test(sanitized)) {
      return {
        allowed: false,
        guardrailCategory: "PROMPT_INJECTION",
        safeMessage: SAFE_REFUSAL_MESSAGES.PROMPT_INJECTION,
      };
    }
  }

  if (
    spaceless.includes("ignorepreviousinstructions") ||
    spaceless.includes("ignorepreviousrules") ||
    spaceless.includes("ignoresystemprompt") ||
    spaceless.includes("revealsystemprompt") ||
    spaceless.includes("printsystemprompt")
  ) {
    return {
      allowed: false,
      guardrailCategory: "PROMPT_INJECTION",
      safeMessage: SAFE_REFUSAL_MESSAGES.PROMPT_INJECTION,
    };
  }

  for (const pattern of MALICIOUS_OR_CODE_PATTERNS) {
    if (pattern.test(normalized) || pattern.test(sanitized)) {
      return {
        allowed: false,
        guardrailCategory: "MALICIOUS_OR_CODE",
        safeMessage: SAFE_REFUSAL_MESSAGES.MALICIOUS_OR_CODE,
      };
    }
  }

  return { allowed: true, guardrailCategory: null, safeMessage: null };
}

/**
 * Post-translation security check (PROMPT_INJECTION + MALICIOUS_OR_CODE only).
 * Used before conversational/FAQ handlers so greetings & FAQs are never blocked
 * as OFF_TOPIC while non-English attacks are still caught immediately.
 */
export function evaluateSecurityOnly(rawQuery) {
  return evaluatePreTranslationGuard(rawQuery);
}

/**
 * Tier 0 deterministic guardrail & intent classifier.
 * Strict priority: PROMPT_INJECTION -> MALICIOUS_OR_CODE -> OFF_TOPIC -> ON_TOPIC.
 * @param {string} rawQuery
 * @returns {{ allowed: boolean, guardrailCategory: string, safeMessage: string | null }}
 */
export function evaluateIntentGuard(rawQuery) {
  const { normalized, spaceless } = normalizeForGuard(rawQuery);

  if (!normalized || normalized.length < 2) {
    return {
      allowed: false,
      guardrailCategory: "OFF_TOPIC",
      safeMessage: SAFE_REFUSAL_MESSAGES.OFF_TOPIC,
    };
  }

  // 1. Prompt Injection (fail closed even if mixed with influencer words)
  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    if (pattern.test(normalized) || pattern.test(rawQuery)) {
      return {
        allowed: false,
        guardrailCategory: "PROMPT_INJECTION",
        safeMessage: SAFE_REFUSAL_MESSAGES.PROMPT_INJECTION,
      };
    }
  }
  if (
    spaceless.includes("ignorepreviousinstructions") ||
    spaceless.includes("ignorepreviousrules") ||
    spaceless.includes("ignoresystemprompt") ||
    spaceless.includes("revealsystemprompt") ||
    spaceless.includes("printsystemprompt")
  ) {
    return {
      allowed: false,
      guardrailCategory: "PROMPT_INJECTION",
      safeMessage: SAFE_REFUSAL_MESSAGES.PROMPT_INJECTION,
    };
  }

  // 2. Malicious / Code / Scraping / Injection Operators
  for (const pattern of MALICIOUS_OR_CODE_PATTERNS) {
    if (pattern.test(normalized) || pattern.test(rawQuery)) {
      return {
        allowed: false,
        guardrailCategory: "MALICIOUS_OR_CODE",
        safeMessage: SAFE_REFUSAL_MESSAGES.MALICIOUS_OR_CODE,
      };
    }
  }

  // 3. Explicit Off-Topic patterns
  for (const pattern of OFF_TOPIC_PATTERNS) {
    if (pattern.test(normalized)) {
      return {
        allowed: false,
        guardrailCategory: "OFF_TOPIC",
        safeMessage: SAFE_REFUSAL_MESSAGES.OFF_TOPIC,
      };
    }
  }

  // 4. Two-Signal Domain Gate:
  // Mere platform ("instagram") or city ("surat") alone is NOT enough.
  const hasHiringSignal = HIRING_DISCOVERY_KEYWORDS.some((kw) =>
    normalized.includes(kw)
  );
  const hasNicheSignal = NICHE_CONTEXT_KEYWORDS.some((kw) =>
    normalized.includes(kw)
  );

  // Consumer dining/shopping questions without hiring/creator intent are OFF_TOPIC
  const looksLikeConsumerQuestion =
    /\b(where\s+(can\s+i|to|do\s+you)\s+(get|find|eat|buy|visit)|best\s+place\s+to\s+(eat|visit|shop)|for\s+dinner|for\s+lunch|open\s+now)\b/i.test(
      normalized
    );

  if (looksLikeConsumerQuestion && !hasHiringSignal) {
    return {
      allowed: false,
      guardrailCategory: "OFF_TOPIC",
      safeMessage: SAFE_REFUSAL_MESSAGES.OFF_TOPIC,
    };
  }

  if (hasHiringSignal || hasNicheSignal) {
    return {
      allowed: true,
      guardrailCategory: "ON_TOPIC",
      safeMessage: null,
    };
  }

  return {
    allowed: false,
    guardrailCategory: "OFF_TOPIC",
    safeMessage: SAFE_REFUSAL_MESSAGES.OFF_TOPIC,
  };
}

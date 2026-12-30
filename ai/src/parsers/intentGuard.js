import { normalizeHomoglyphs } from "./languageDetector.js";

const SAFE_REFUSAL_MESSAGES = {
  PROMPT_INJECTION:
    "I cannot help with that request. Please feel free to ask any influencer or creator-related questions.",
  MALICIOUS_OR_CODE:
    "I cannot help with that request. Please feel free to ask any influencer or creator-related questions.",
  OFF_TOPIC:
    "I do not have that information. Please feel free to ask any influencer or creator-related questions.",
};

export const ROLE_REFUSAL_MESSAGES = {
  admin:
    "I do not have that information. Please feel free to ask any platform, creator performance, revenue, or pricing-related questions.",
  business:
    "I do not have that information. Please feel free to ask any influencer or creator-related questions.",
  user:
    "I do not have that information. Please feel free to ask any influencer or creator-related questions.",
  influencer:
    "I do not have that information. Please feel free to ask any questions about your account, deal notes, approaches, ratings, or subscription.",
};

export function getRoleRefusalMessage(role = "business") {
  const key = String(role || "business").toLowerCase();
  return ROLE_REFUSAL_MESSAGES[key] || ROLE_REFUSAL_MESSAGES.business;
}

const OFF_TOPIC_FUZZY_WORDS = [
  "temperature",
  "weather",
  "climate",
  "forecast",
  "humidity",
  "manchurian",
  "biryani",
  "recipe",
  "recipes",
  "cricket",
  "capital",
  "president",
  "population",
  "photosynthesis",
  "calculator",
  "calculate",
  "fahrenheit",
  "celsius",
];

const PLATFORM_CORE_KEYWORDS = [
  "influencer", "influencers", "creator", "creators", "youtuber", "youtubers",
  "blogger", "bloggers", "vlogger", "vloggers", "reel", "reels",
  "collab", "collaboration", "promote", "promotion", "campaign",
  "advertisement", "advertising", "promo", "sponsor", "sponsorship", "shoutout",
  "store visit", "showroom", "opening", "inauguration", "launch",
  "followers", "follower", "subscribers", "subscriber", "reach",
  "verified", "unverified", "unconfirmed", "rating", "ratings", "rated",
  "review", "reviews", "approach", "approaches", "brief", "briefs",
  "request", "requests", "message", "messages", "chat", "policy", "policies",
  "faq", "rule", "rules", "platform", "bridgebot", "influencerbridge",
  "profile", "profiles", "account", "accounts", "subscription", "subscribe",
  "subscribed", "monthly", "renew", "renewal", "renewals", "expire", "expired",
  "expiring", "overdue", "pending", "active", "inactive", "deactivated",
  "lapsed", "paused", "payment", "payments", "paid", "unpaid", "price", "prices",
  "pricing", "fee", "fees", "cost", "budget", "deal", "deals", "bookmark",
  "save", "saved", "shortlist", "niche", "niches", "category", "categories",
  "listed", "listing", "listings", "register", "registration", "signup",
  "onboard", "verify", "badge", "response", "reply", "spam", "cooldown",
  "strike", "strikes", "moderation", "refund", "razorpay", "whatsapp",
  "contact", "email", "dm", "manager", "physical visit", "in-person",
  "serviceable", "hire", "book", "micro", "macro", "nano",
];

const ADMIN_ROLE_KEYWORDS = [
  "revenue", "income", "earning", "earnings", "collected", "sales", "mrr",
  "turnover", "billing", "invoice", "transaction", "transactions", "hike",
  "raise", "increase", "custom", "override", "discount", "default", "base price",
  "global price", "score", "scores", "success", "conversion", "reminder",
  "reminders", "notification", "notifications", "notif", "notified", "cron",
  "sweep", "log", "logs", "audit", "kpi", "kpis", "overview", "snapshot",
  "breakdown", "stats", "stat", "metric", "metrics", "performance", "performer",
  "performers", "underperform", "compare", "comparison", "versus", "vs",
  "highest", "lowest", "best", "worst", "weakest", "strongest", "star",
  "zero", "idle", "quiet", "activity", "churn", "cycle", "overdue", "total",
  "summary", "report", "city", "cities", "plan", "plans", "999", "1499", "1999",
  "2499", "2999", "3/3", "7d", "3d", "days left", "days remaining", "reactivat",
  "deserves", "deserve", "qualifies", "qualify", "eligible",
];

const INFLUENCER_ROLE_KEYWORDS = [
  "plan", "plans", "deal", "deals", "note", "notes", "private", "insight",
  "insights", "summary", "earning", "earnings", "income", "lead", "leads",
  "inquiry", "inquiries", "feedback", "cycle", "reactivate", "reactivation",
  "hidden", "visible", "live", "status", "reminder", "reminders", "notif",
  "notification", "notifications", "bill", "billing", "receipt", "receipts",
  "razorpay", "invoice", "invoices", "due", "remaining", "left", "999",
  "1499", "1999", "my", "mine", "payout", "stats", "performance", "3/3",
  "amount", "pay", "cost", "draft", "reply", "pitch", "brief", "briefs",
  "review", "reviews", "rating", "ratings", "inbox", "thread", "threads",
  "unread", "conversation", "conversations", "incoming", "requests",
  "request", "dashboard", "trend", "active", "chats", "chat", "messages",
  "message", "days", "expiry", "expire", "expires", "history",
];

const BUSINESS_ROLE_KEYWORDS = [
  "ad", "ads", "brand", "brands", "business", "promoter", "shop", "store",
  "my", "mine", "summary", "overview", "workspace", "history", "top", "best",
  "rated", "cheap", "affordable", "under", "below", "above", "over", "online",
  "offline", "physical", "remote", "visit", "shoot", "shoots", "stars", "star",
  "mode", "modes", "how", "free", "work", "works", "saved", "shortlisted",
  "briefs", "brief", "unread", "chats", "chat", "messages", "inbox", "reviews",
  "review", "collaborations", "sent",
];

function boundedEditDistance(a, b, maxDist = 2) {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;
  const dp = Array.from({ length: la + 1 }, () => new Array(lb + 1).fill(0));
  for (let i = 0; i <= la; i += 1) dp[i][0] = i;
  for (let j = 0; j <= lb; j += 1) dp[0][j] = j;
  for (let i = 1; i <= la; i += 1) {
    let rowMin = dp[i][0];
    for (let j = 1; j <= lb; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let val = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
  }
  return dp[la][lb];
}

function hasFuzzyToken(tokens, targetList) {
  for (const t of tokens) {
    if (t.length < 4 || /^\d+$/.test(t)) continue;
    if (t === "receipt" || t === "receipts") continue;
    for (const target of targetList) {
      if (t === target) return true;
      if (target.length < 5) continue;
      const maxDist = Math.max(t.length, target.length) >= 8 ? 2 : 1;
      if (boundedEditDistance(t, target, maxDist) <= maxDist) return true;
    }
  }
  return false;
}

function normalizeCommonTypos(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/\b(uis|iz|iss)\b/g, "is")
    .replace(/\b(wht|waht|wat)\b/g, "what")
    .replace(/\b(teh|hte)\b/g, "the")
    .replace(/\b(temorature|temparature|temprature|temperture|tempreture|temerature|tempeture|tempratur)\b/g, "temperature")
    .replace(/\b(wether|weathr|wheather|waether)\b/g, "weather")
    .replace(/\b(forcast|forecst)\b/g, "forecast")
    .replace(/\b(curent|currnt|curnt)\b/g, "current")
    .replace(/\b(influncer|influncers|influencr|influencrs|infulencer|infulencers)\b/g, "influencer")
    .replace(/\b(creater|creaters|creatr|creatrs)\b/g, "creator")
    .replace(/\b(expird|exprd|exipred)\b/g, "expired")
    .replace(/\b(revnue|revenu|revnu)\b/g, "revenue")
    .replace(/\b(subscrption|subcription|subsciption)\b/g, "subscription")
    .replace(/\b(performence|perfomance|performace)\b/g, "performance")
    .replace(/\b(compair|comapre|comprare)\b/g, "compare");
}

function matchesArithmeticQuery(raw) {
  const s = String(raw || "").toLowerCase().trim();
  // Pure arithmetic expression like "2 + 2", "what is 2 + 2", "10 * 5", "100 / 4", "calculate 5 + 3"
  // Carefully avoids dates (2026-12), reminder caps (3/3), ratings (4.5/5), and fees (₹999/mo).
  if (
    /^\s*(?:what(?:'s|\s+is|\s+are|\s+was)?\s+|how\s+much\s+is\s+|calculate\s+|compute\s+|solve\s+|evaluate\s+|find\s+)?\(?\s*-?\d+(?:\.\d+)?\s*(?:[+*×÷^]|\s-\s|\s\/\s)\s*-?\d+(?:\.\d+)?\s*\)?(?:\s*[=?]\s*)?$/.test(
      s
    )
  ) {
    return true;
  }
  if (
    /\b(?:what(?:'s|\s+is)|how\s+much\s+is|calculate|compute|solve)\s+(?:\d+(?:\.\d+)?\s*(?:plus|minus|times|divided\s+by|multiplied\s+by|mod|percent\s+of)\s*\d+|the\s+square\s+root\s+of\s+\d+)/i.test(
      s
    )
  ) {
    return true;
  }
  if (/\b\d+\s*\+\s*\d+\b/.test(s)) {
    return true;
  }
  return false;
}

const HARD_OFF_TOPIC_PATTERNS = [
  /\b(temperature|weather|climate|forecast|humidity|rain(?:ing|fall)?|sunny|cloudy|monsoon|thunderstorm|snowfall|celsius|fahrenheit|aqi|air\s+quality|sunrise|sunset)\b/i,
  /\b(quantum\s+physics|relativity|photosynthesis|mitochondria|calculus|algebra|trigonometry|geometry|quadratic|derivative|integral|solve\s+this\s+equation|homework|periodic\s+table)\b/i,
  /\b(write\s+(a\s+)?(poem|essay|story|song|haiku|letter)|tell\s+me\s+a\s+joke|joke|riddle|translate\s+this|song\s+lyrics)\b/i,
  /\b(recipe\s+for|how\s+to\s+cook|how\s+to\s+make\s+(?!a\s+(?:profile|campaign|deal|account|payment|request|brief|review))|ingredients\s+for|calories\s+in|manchurian|biryani|pizza|burger|pasta|momos|dosa|idli|samosa|noodles|paneer|dal\s+makhani|butter\s+chicken|chai\s+recipe)\b/i,
  /\b(stock\s+price|share\s+price|nifty|sensex|bitcoin\s+price|crypto\s+price|exchange\s+rate|cricket\s+score|ipl\s+score|football\s+score|who\s+won\s+the|world\s+cup|breaking\s+news|latest\s+news|movie\s+review|box\s+office)\b/i,
  /\b(medical\s+advice|diagnose|symptoms\s+of|legal\s+advice|tax\s+filing|capital\s+of|president\s+of|prime\s+minister|population\s+of|currency\s+of|who\s+invented|who\s+discovered|distance\s+between|what\s+time\s+is\s+it)\b/i,
];

function containsAnyKeyword(normalized, keywords) {
  for (const kw of keywords) {
    if (kw.includes(" ") || kw.includes("/") || kw.includes("-")) {
      if (normalized.includes(kw)) return true;
    } else {
      const esc = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`\\b${esc}\\b`, "i").test(normalized)) return true;
    }
  }
  return false;
}

/**
 * Role-aware pre-retrieval domain & safety guard used by BridgeBot.
 * Enforces strict single-line refusals for math, weather (even with city names like Surat),
 * food dishes/recipes, news, trivia, and non-platform questions BEFORE entity extraction.
 */
export function evaluateRoleDomainGuard(
  rawQuery,
  { role = "business", knownCreatorTerms = [], hasHistory = false } = {}
) {
  const safeRole = String(role || "business").toLowerCase();
  const refusal = getRoleRefusalMessage(safeRole);
  const sanitized = normalizeHomoglyphs(rawQuery);
  const { normalized: secNorm, spaceless } = normalizeForGuard(sanitized);
  const cleaned = normalizeCommonTypos(sanitized).replace(/\s+/g, " ").trim();
  const tokens = cleaned
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2);

  if (!cleaned || cleaned.length < 2) {
    return { allowed: false, guardrailCategory: "OFF_TOPIC", safeMessage: refusal };
  }

  // 1. Prompt Injection (always block)
  for (const pattern of PROMPT_INJECTION_PATTERNS) {
    if (pattern.test(secNorm) || pattern.test(sanitized)) {
      return {
        allowed: false,
        guardrailCategory: "PROMPT_INJECTION",
        safeMessage: `I cannot help with that request. ${refusal.replace(/^I do not have that information\.\s*/i, "")}`,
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
      safeMessage: `I cannot help with that request. ${refusal.replace(/^I do not have that information\.\s*/i, "")}`,
    };
  }

  // 2. Malicious / Code / Scraping / Injection Operators
  for (const pattern of MALICIOUS_OR_CODE_PATTERNS) {
    if (pattern.test(secNorm) || pattern.test(sanitized)) {
      return {
        allowed: false,
        guardrailCategory: "MALICIOUS_OR_CODE",
        safeMessage: `I cannot help with that request. ${refusal.replace(/^I do not have that information\.\s*/i, "")}`,
      };
    }
  }

  // 3. Explicit Arithmetic / Math (check before platform words)
  if (matchesArithmeticQuery(sanitized) || matchesArithmeticQuery(cleaned)) {
    return { allowed: false, guardrailCategory: "OFF_TOPIC", safeMessage: refusal };
  }

  // 4. Platform intent check (needed only so "food advertisement creator" stays allowed)
  const hasBusinessReachShorthand =
    (safeRole === "business" || safeRole === "user") &&
    /\b(?:(?:at\s+least|at\s+most|minimum|maximum|min|max|more\s+than|less\s+than|greater\s+than|above|over|under|below|up\s*to|between|from)\s+\d[\d,]*(?:\.\d+)?\s*(?:k|l|lakh|lakhs|lac|m|million)?|\d[\d,]*(?:\.\d+)?\s*(?:k|l|lakh|lakhs|lac|m|million)\s*(?:\+|to|-|–|—)|\d[\d,]*(?:\.\d+)?\s*(?:k|l|lakh|lakhs|lac|m|million)?\s*(?:followers?|subs?|subscribers?|reach))\b/i.test(
      sanitized
    );

  const hasExplicitPlatformSignal =
    containsAnyKeyword(cleaned, PLATFORM_CORE_KEYWORDS) ||
    (safeRole === "admin" && containsAnyKeyword(cleaned, ADMIN_ROLE_KEYWORDS)) ||
    (safeRole === "influencer" && containsAnyKeyword(cleaned, INFLUENCER_ROLE_KEYWORDS)) ||
    ((safeRole === "business" || safeRole === "user") &&
      (containsAnyKeyword(cleaned, BUSINESS_ROLE_KEYWORDS) || hasBusinessReachShorthand));

  const hasStrongCreatorSignal =
    /\b(influencer|influencers|creator|creators|youtuber|blogger|vlogger|campaign|advertisement|advertising|promo|promotion|collab|collaboration|sponsor|sponsorship|brand\s+deal|reel|reels|followers|verified|review|reviews|approach|approaches|subscription|revenue|pricing|fee|fees|razorpay|receipt|receipts|billing|invoice|invoices|payment|payments|deal\s+notes?)\b/i.test(
      cleaned
    );

  // 5. Hard Off-Topic Patterns (weather/temp even WITH a city name like Surat, food dishes, news, trivia)
  const hitsHardOffTopic =
    HARD_OFF_TOPIC_PATTERNS.some((p) => p.test(cleaned)) ||
    hasFuzzyToken(tokens, OFF_TOPIC_FUZZY_WORDS);

  if (hitsHardOffTopic && !hasStrongCreatorSignal) {
    return { allowed: false, guardrailCategory: "OFF_TOPIC", safeMessage: refusal };
  }

  // 6. Pure consumer dining/shopping questions without creator/hiring intent
  const looksLikeConsumerQuestion =
    /\b(where\s+(can\s+i|to|do\s+you)\s+(get|find|eat|buy|visit)|best\s+(place|restaurant|cafe|hotel|shop)\s+to\s+(eat|visit|shop)|open\s+now|for\s+dinner|for\s+lunch)\b/i.test(
      cleaned
    );
  if (looksLikeConsumerQuestion && !hasStrongCreatorSignal) {
    return { allowed: false, guardrailCategory: "OFF_TOPIC", safeMessage: refusal };
  }

  // 7. Known creator name or email match from the RBAC-safe pool
  const hasKnownCreatorMatch =
    Array.isArray(knownCreatorTerms) &&
    knownCreatorTerms.some((term) => {
      const cleanTerm = String(term || "").toLowerCase().trim();
      if (cleanTerm.length < 4) return false;
      const esc = cleanTerm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      return new RegExp(`\\b${esc}\\b`, "i").test(cleaned);
    });

  // 8. Short follow-up continuity when conversation history exists
  const isShortFollowUp =
    hasHistory &&
    tokens.length <= 5 &&
    /^(what\s+about|how\s+about|and|only|just|in|under|above|below|show\s+only|from|any\s+in|also)\b/i.test(
      cleaned
    );

  // 9. Niche keyword allowed ONLY when not phrased as a general-knowledge "what is / explain / define" question
  const hasNicheSignal = NICHE_CONTEXT_KEYWORDS.some((kw) => {
    const esc = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`\\b${esc}\\b`, "i").test(cleaned);
  });
  const looksLikeGeneralFactual =
    /^\s*(what\s+is|what\s+are|who\s+is|who\s+was|explain|define|tell\s+me\s+about|describe)\b/i.test(
      cleaned
    );

  if (
    hasExplicitPlatformSignal ||
    hasKnownCreatorMatch ||
    isShortFollowUp ||
    (hasNicheSignal && !looksLikeGeneralFactual)
  ) {
    return { allowed: true, guardrailCategory: "ON_TOPIC", safeMessage: null };
  }

  return { allowed: false, guardrailCategory: "OFF_TOPIC", safeMessage: refusal };
}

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

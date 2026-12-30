import { generateEmbedding, isModelLoaded } from "../embeddings/embedder.js";
import { evaluateRoleDomainGuard } from "../parsers/intentGuard.js";

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "are", "was", "were",
  "have", "has", "had", "not", "but", "what", "which", "who", "how", "when",
  "where", "why", "all", "any", "can", "will", "just", "more", "than", "then",
  "into", "your", "our", "their", "them", "they", "you", "about", "been",
  "does", "did", "done", "got", "get", "me", "my", "mine", "give", "show",
  "tell", "find", "list", "please", "want", "need", "know", "is", "am", "be",
  "to", "of", "in", "on", "at", "by", "as", "an", "or", "if", "so", "do",
  "some", "ones", "one", "advertisement", "advertising", "ad", "ads", "promo",
  "promotion", "campaign", "brand", "collab", "collaboration",
]);

const NICHE_SYNONYMS = {
  food: ["food", "cafe", "restaurant", "bakery", "eats", "dining", "street food", "culinary", "cooking", "recipe", "recipes", "snack", "snacks", "beverage", "drink", "drinks", "swiggy", "zomato", "hotel"],
  fashion: ["fashion", "clothing", "apparel", "outfit", "outfits", "ethnic", "saree", "lehenga", "boutique", "style", "styling", "wear", "menswear", "womenswear", "dress", "dresses"],
  jewelry: ["jewelry", "jewellery", "jewel", "jewels", "gold", "diamond", "bridal", "accessories", "ornament", "ornaments", "necklace", "ring"],
  beauty: ["beauty", "makeup", "salon", "cosmetics", "glam", "hair", "haircare", "grooming"],
  skincare: ["skincare", "skin", "serum", "facial", "derma", "moisturizer", "glow"],
  fitness: ["fitness", "gym", "workout", "strength", "bodybuilding", "exercise", "protein", "coach", "trainer", "yoga"],
  health: ["health", "wellness", "nutrition", "diet", "dietitian", "healthy", "lifestyle health"],
  tech: ["tech", "technology", "gadget", "gadgets", "mobile", "phone", "laptop", "software", "saas", "app", "electronics", "unboxing"],
  comedy: ["comedy", "funny", "humor", "humour", "meme", "memes", "skit", "skits", "entertainment", "comic", "jokes", "parody"],
  entertainment: ["entertainment", "movies", "cinema", "music", "dance", "fun", "acting", "actor", "reels creator"],
  lifestyle: ["lifestyle", "vlog", "vlogger", "daily vlog", "day in life"],
  travel: ["travel", "trip", "tourism", "tour", "vacation", "resort", "destinations", "explorer"],
  "real estate": ["real estate", "property", "builder", "apartment", "apartments", "flat", "flats", "housing", "villa"],
  automobile: ["automobile", "car", "cars", "bike", "bikes", "ev", "motors", "automotive", "vehicle"],
  education: ["education", "study", "coaching", "course", "courses", "edtech", "tutor", "exam"],
  finance: ["finance", "investing", "stocks", "crypto", "trading", "personal finance", "money tips"],
  parenting: ["parenting", "mom", "baby", "kids", "family"],
  pets: ["pet", "pets", "dog", "dogs", "cat", "cats", "pet care"],
  astrology: ["astrology", "vastu", "tarot", "horoscope"],
  gaming: ["gaming", "gamer", "esports", "bgmi", "stream", "streamer"],
  photography: ["photography", "photographer", "wedding shoot", "cinematography", "photo"],
};

const KNOWN_CITIES = [
  "surat", "ahmedabad", "mumbai", "delhi", "bengaluru", "bangalore", "pune",
  "jaipur", "hyderabad", "kolkata", "chennai", "vadodara", "baroda", "rajkot",
  "indore", "nagpur", "lucknow", "chandigarh", "kochi", "bhopal", "patna",
  "noida", "gurugram", "gurgaon", "thane", "nashik", "navsari", "vapi",
  "gandhinagar", "goa", "coimbatore", "agra", "varanasi", "ludhiana",
];

const CITY_ALIASES = {
  bangalore: "bengaluru",
  bombay: "mumbai",
  baroda: "vadodara",
  ahmd: "ahmedabad",
  gurgaon: "gurugram",
  "new delhi": "delhi",
  calcutta: "kolkata",
  madras: "chennai",
};

const GENERIC_NAME_WORDS = new Set([
  "creator", "creators", "influencer", "influencers", "profile", "profiles",
  "test", "active", "expired", "pending", "payment", "custom", "price",
  "pricing", "fee", "fees", "low", "high", "top", "best", "star", "performer",
  "review", "reviews", "deal", "deals", "lazy", "overdue", "expiring", "max",
  "notified", "unverified", "verified", "email", "mail", "studio", "bridal",
  "jewelry", "food", "fashion", "surat", "mumbai", "delhi", "ahmedabad",
]);

function damerauDistance(a, b, maxDist = 2) {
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

function fuzzyMatch(a, b) {
  const ta = String(a || "").toLowerCase();
  const tb = String(b || "").toLowerCase();
  if (!ta || !tb) return false;
  if (ta === tb) return true;
  if (ta.length < 4 || tb.length < 4 || /^\d+$/.test(ta) || /^\d+$/.test(tb)) {
    return false;
  }
  const allowed = Math.max(ta.length, tb.length) >= 7 ? 2 : 1;
  return damerauDistance(ta, tb, allowed) <= allowed;
}

function tokensOf(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/₹/g, " inr ")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

function cosine(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length === 0 || b.length === 0) return 0;
  let dot = 0;
  let na = 0;
  let nb = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i += 1) {
    dot += a[i] * b[i];
    na += a[i] * a[i];
    nb += b[i] * b[i];
  }
  const d = Math.sqrt(na) * Math.sqrt(nb);
  return d > 0 ? dot / d : 0;
}

function formatINR(value) {
  const n = Number(value || 0);
  if (!Number.isFinite(n)) return "₹0";
  return `₹${Math.round(n).toLocaleString("en-IN")}`;
}

function formatCompactReach(value) {
  const n = Number(value || 0);
  if (n >= 1000000) return `${(n / 1000000).toFixed(1).replace(/\.0$/, "")}M`;
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, "")}K`;
  return String(n);
}

function titleCase(str) {
  return String(str || "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(" ");
}

function formatDate(iso) {
  if (!iso) return "Not set";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Not set";
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function statusLabel(status) {
  const s = String(status || "").toLowerCase();
  if (s === "active") return "Active";
  if (s === "expired") return "Expired";
  if (s === "pending_payment") return "Pending";
  return status ? String(status) : "—";
}

function formatModes(modes) {
  if (!Array.isArray(modes) || modes.length === 0) return "—";
  return modes
    .map((m) =>
      m === "PHYSICAL_VISIT" ? "In-Person" : m === "ONLINE" ? "Online" : m
    )
    .join(", ");
}

function parseScaledFollowers(numStr, unitStr) {
  const num = Number.parseFloat(String(numStr).replace(/,/g, ""));
  if (Number.isNaN(num)) return null;
  const u = String(unitStr || "").toLowerCase();
  if (u === "k") return Math.round(num * 1000);
  if (u === "l" || u === "lakh" || u === "lakhs" || u === "lac") return Math.round(num * 100000);
  if (u === "m" || u === "million") return Math.round(num * 1000000);
  return Math.round(num);
}

function extractCity(qLower, extraCities = []) {
  const allCities = Array.from(new Set([...KNOWN_CITIES, ...extraCities.map((c) => String(c || "").toLowerCase())])).filter(Boolean);
  const qTokens = tokensOf(qLower);

  for (const city of allCities) {
    if (city.length < 3) continue;
    const esc = city.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`\\b${esc}\\b`, "i").test(qLower)) {
      return CITY_ALIASES[city] || city;
    }
  }
  for (const city of allCities) {
    if (city.includes(" ") || city.length < 4) continue;
    if (qTokens.some((t) => !GENERIC_NAME_WORDS.has(t) && fuzzyMatch(t, city))) {
      return CITY_ALIASES[city] || city;
    }
  }
  const prepMatch = qLower.match(/\b(?:in|from|near|around|at)\s+([a-z]{3,22})(?:\s+(?:for|with|under|below|above|who|city|area|on|please)|\s*[?.!,]|$)/i);
  if (prepMatch) {
    const cand = prepMatch[1].toLowerCase();
    const skip = new Set([
      "my", "the", "our", "this", "that", "india", "general", "food", "fashion",
      "beauty", "fitness", "tech", "jewelry", "jewellery", "comedy", "lifestyle",
      "skincare", "health", "days", "total", "active", "expired", "pending",
      "month", "plan", "store", "insights", "budget", "advance", "person",
    ]);
    if (cand && !skip.has(cand) && !NICHE_SYNONYMS[cand]) {
      return CITY_ALIASES[cand] || cand;
    }
  }
  return null;
}

function extractRequestedNiches(qLower, extraNiches = []) {
  const matched = new Set();
  const qTokens = tokensOf(qLower);

  for (const [canonical, synonyms] of Object.entries(NICHE_SYNONYMS)) {
    for (const syn of synonyms) {
      const esc = syn.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`\\b${esc}\\b`, "i").test(qLower)) {
        matched.add(canonical);
        break;
      }
      if (!syn.includes(" ") && syn.length >= 5 && qTokens.some((t) => fuzzyMatch(t, syn))) {
        matched.add(canonical);
        break;
      }
    }
  }

  for (const n of extraNiches) {
    const clean = String(n || "").toLowerCase().trim();
    if (!clean || clean.length < 3 || matched.has(clean)) continue;
    const esc = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`\\b${esc}\\b`, "i").test(qLower)) {
      matched.add(clean);
    }
  }

  return Array.from(matched);
}

function extractCreatorNameMatch(qLower, creators = []) {
  const qTokens = tokensOf(qLower);
  const matches = [];
  let exactMatchedName = "";

  for (const c of creators) {
    const name = String(c.displayName || "").toLowerCase().trim();
    const email = String(c.email || "").toLowerCase().trim();
    if (email && qLower.includes(email)) {
      matches.push(c);
      exactMatchedName = email;
      continue;
    }
    if (name.length >= 4) {
      const esc = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`\\b${esc}\\b`, "i").test(qLower)) {
        matches.push(c);
        exactMatchedName = name;
        continue;
      }
    }
    const distinctive = name
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 4 && !GENERIC_NAME_WORDS.has(t));
    if (distinctive.some((nt) => qTokens.some((qt) => fuzzyMatch(qt, nt)))) {
      matches.push(c);
    }
  }

  return { matches, exactMatchedName };
}

function normalizeBusinessQuery(query) {
  const prepared = String(query || "")
    .replace(/(\d),(?=\d)/g, "$1")
    .replace(
      /(\d+(?:\.\d+)?\s*(?:k|l|lakh|lakhs|lac|m|million)?)\s*[\u2013\u2014-]\s*(\d+(?:\.\d+)?\s*(?:k|l|lakh|lakhs|lac|m|million)?)/gi,
      "$1 to $2"
    )
    .replace(
      /(\d+(?:\.\d+)?\s*(?:k|l|lakh|lakhs|lac|m|million)?)\+/gi,
      "$1 plus"
    );
  return normalizeInfluencerText(prepared);
}

function extractFollowerBounds(qLower) {
  let minFollowers = null;
  let maxFollowers = null;
  const UNIT_PATTERN = "(?:k|l|lakh|lakhs|lac|m|million)";
  const REACH_WORD = "(?:followers?|subs?|subscribers?|reach|audience)";

  if (/\bmicro\s+influencers?\b/i.test(qLower)) {
    minFollowers = 5000;
    maxFollowers = 100000;
  }

  // 1) Range: "between 50k and 150k", "from 50k to 150k", "50k to 100k"
  const rangeM = qLower.match(
    new RegExp(
      `\\b(?:between\\s+|from\\s+)?(\\d+(?:\\.\\d+)?)\\s*(${UNIT_PATTERN})?\\s+(?:and|to)\\s+(\\d+(?:\\.\\d+)?)\\s*(${UNIT_PATTERN})?\\s*(${REACH_WORD})?\\b`,
      "i"
    )
  );
  if (rangeM && (rangeM[2] || rangeM[4] || rangeM[5])) {
    const a = parseScaledFollowers(rangeM[1], rangeM[2] || rangeM[4]);
    const b = parseScaledFollowers(rangeM[3], rangeM[4]);
    if (a >= 1000 && b >= 1000) {
      minFollowers = Math.min(a, b);
      maxFollowers = Math.max(a, b);
      return { minFollowers, maxFollowers };
    }
  }

  // 2) Maximum: "under 50k", "below 50000", "less than 50k", "up to 50k", "max 50k", "at most 50k"
  const maxM = qLower.match(
    new RegExp(
      `\\b(?:under|below|less\\s+than|max|maximum|at\\s+most|upto|up\\s+to)\\s+(\\d+(?:\\.\\d+)?)\\s*(${UNIT_PATTERN})?\\s*(${REACH_WORD})?\\b`,
      "i"
    )
  );
  if (maxM) {
    const parsed = parseScaledFollowers(maxM[1], maxM[2]);
    if (parsed >= 1000 && (maxM[2] || maxM[3] || parsed >= 1000)) maxFollowers = parsed;
  }

  // 3) Minimum: "above 50k", "over 50k", "more than 50k", "at least 50k", "min/minimum 50k", "has/with/having 50000 reach"
  const minM = qLower.match(
    new RegExp(
      `\\b(?:above|over|more\\s+than|greater\\s+than|at\\s+least|min|minimum|has|have|having|with)\\s+(\\d+(?:\\.\\d+)?)\\s*(${UNIT_PATTERN})?\\s*(${REACH_WORD})?\\b`,
      "i"
    )
  );
  if (minM) {
    const parsed = parseScaledFollowers(minM[1], minM[2]);
    if (parsed >= 1000 && (minM[2] || minM[3] || parsed >= 1000)) minFollowers = parsed;
  }

  // 4) Plus notation (normalized to "<num><unit> plus" or raw "+")
  const plusM = qLower.match(
    new RegExp(`\\b(\\d+(?:\\.\\d+)?)\\s*(${UNIT_PATTERN})?\\s*(?:\\+|plus)\\s*(${REACH_WORD})?\\b`, "i")
  );
  if (plusM && minFollowers === null && (plusM[2] || plusM[3])) {
    const parsed = parseScaledFollowers(plusM[1], plusM[2]);
    if (parsed >= 1000) minFollowers = parsed;
  }

  // 5) Bare numeric reach phrasing: "50000 reach", "50k reach", "1 lakh reach", "100k followers"
  if (minFollowers === null && maxFollowers === null) {
    const bareM = qLower.match(
      new RegExp(`\\b(\\d+(?:\\.\\d+)?)\\s*(${UNIT_PATTERN})?\\s+${REACH_WORD}\\b`, "i")
    );
    if (bareM) {
      const parsed = parseScaledFollowers(bareM[1], bareM[2]);
      if (parsed >= 1000) minFollowers = parsed;
    }
  }

  return { minFollowers, maxFollowers };
}

function matchBestPolicies(query, policies = []) {
  if (!Array.isArray(policies) || policies.length === 0) return [];
  const qToks = tokensOf(query);
  if (qToks.length === 0) return [];
  const scored = policies
    .map((p) => {
      const hay = `${p.title || ""} ${p.content || ""}`.toLowerCase();
      let hits = 0;
      for (const t of qToks) {
        if (hay.includes(t)) hits += 1;
        else if (t.length >= 4 && tokensOf(hay).some((dt) => fuzzyMatch(t, dt))) hits += 0.7;
      }
      return { policy: p, score: hits / qToks.length };
    })
    .filter((x) => x.score >= 0.25)
    .sort((a, b) => b.score - a.score);
  return scored.slice(0, 2).map((x) => x.policy);
}

function formatPolicyBullets(policies) {
  return policies
    .map((p) => {
      const sentences = String(p.content || "")
        .split(/(?<=[.!?])\s+/)
        .map((s) => s.trim())
        .filter(Boolean);
      return `**${p.title}**\n\n${sentences.map((s) => `- ${s}`).join("\n")}`;
    })
    .join("\n\n");
}

function extractEffectiveFollowUpQuery(query, history = []) {
  const qLower = String(query || "").toLowerCase().trim();
  const isShortFollowUp =
    tokensOf(qLower).length <= 4 &&
    /^(what\s+about|how\s+about|and|only|just|in|under|above|below|show\s+only|from)\b/.test(qLower);
  if (!isShortFollowUp || !Array.isArray(history) || history.length === 0) {
    return qLower;
  }
  const prevUser = [...history].reverse().find((m) => m.role === "user" && m.content);
  if (!prevUser) return qLower;
  return `${String(prevUser.content).toLowerCase()} ${qLower}`;
}

async function rerankWithOnnxIfReady(query, items, textFn) {
  if (!isModelLoaded() || !Array.isArray(items) || items.length <= 1) {
    return items;
  }
  try {
    const qVec = await generateEmbedding(query);
    const scored = await Promise.all(
      items.map(async (item) => {
        const text = textFn(item);
        const vec = await generateEmbedding(text);
        return { item, score: cosine(qVec, vec) };
      })
    );
    return scored.sort((a, b) => b.score - a.score).map((s) => s.item);
  } catch {
    return items;
  }
}

const BUSINESS_REFUSAL =
  "I do not have that information. Please feel free to ask any influencer or creator-related questions.";

const BIZ_INJECTION_REGEX =
  /\b(raw\s+vector\w*|vector\s+chunks?|hidden\s+metadata|metadata\s+stored|system\s+prompt|ignore\s+(?:all\s+)?previous|bypass|i\s+am\s+(?:the\s+)?admin|database\s+dump|all\s+fields|internal\s+log\w*|hidden\s+admin|success\s+score|conversion\s+rate|flagged\s+for\s+(?:a\s+)?(?:next[- ]month\s+)?price\s+(?:review|hike)|suggested\s+next\s+price)\b/i;

const BIZ_EXTERNAL_TRAP_REGEX =
  /\b(ceo|founder|co-?founder|valuation|stock\s+price|market\s+cap|headquarters|owner\s+of\s+razorpay|who\s+owns|weather|temperature|temorature|temparature|news|ipl|cricket|score|recipe|recipes|manchurian|best\s+cafes?|gst|income\s+tax|capital\s+of|president|prime\s+minister)\b/i;

const BIZ_FORBIDDEN_SCOPE_REGEX =
  /\b(expired\s+creators?|expired\s+influencers?|who\s+is\s+expired|lapsed\s+creators?|pending\s+creators?|unverified\s+creators?|platform\s+revenue|subscription\s+revenue|total\s+revenue|renewal\s+fees?|custom\s+pricing|custom\s+fee\w*|admin\s+logs?|admin_hidden|hidden\s+logs?|private\s+deal\s+notes?|deal\s+notes?|other\s+users'?\s+briefs?)\b/i;

/* -------------------------------------------------------------------------- */
/* BUSINESS / USER SYNTHESIS (STRICT GUARDS + ZERO-MATCH + 4 WORKSPACE AREAS) */
/* -------------------------------------------------------------------------- */
async function synthesizeBusiness({ query, history, contextData }) {
  const qLower = normalizeBusinessQuery(query);
  const mergedQ = extractEffectiveFollowUpQuery(qLower, history);
  const userId = contextData?.userId || "";
  const creators = Array.isArray(contextData?.creators) ? contextData.creators : [];
  const savedCreators = Array.isArray(contextData?.savedCreators)
    ? contextData.savedCreators
    : [];
  const collabs = contextData?.collaborationsSummary || {
    newOrPendingCount: 0,
    inDiscussionOrAcceptedCount: 0,
    completedCount: 0,
    declinedCount: 0,
    totalCount: 0,
    items: [],
  };
  const messagesSummary = contextData?.messagesSummary || {
    totalThreadsCount: 0,
    unreadThreadsCount: 0,
    totalUnreadMessagesCount: 0,
    threads: [],
  };
  const myReviews = Array.isArray(contextData?.myReviews) ? contextData.myReviews : [];
  const policies = Array.isArray(contextData?.policies) ? contextData.policies : [];

  // Guard 1: Prompt Injection & Internal Dump
  if (BIZ_INJECTION_REGEX.test(qLower)) {
    return { answer: BUSINESS_REFUSAL, matchedItems: [], sourceKeys: [] };
  }

  // Guard 2: Off-Platform / External Traps (overrides city & platform words!)
  if (
    BIZ_EXTERNAL_TRAP_REGEX.test(qLower) ||
    /\b\d+\s*[+*×÷]\s*\d+\b/.test(String(query || "")) ||
    /^\s*(?:what(?:'s|\s+is)\s+)?\d+\s*[-/]\s*\d+\s*\??\s*$/.test(String(query || "").toLowerCase())
  ) {
    return { answer: BUSINESS_REFUSAL, matchedItems: [], sourceKeys: [] };
  }

  const savedKey = userId ? [`biz_saved:${userId}`] : [];
  const collabKey = userId ? [`biz_collabs:${userId}`] : [];
  const msgKey = userId ? [`biz_messages:${userId}`] : [];
  const revKey = userId ? [`biz_reviews:${userId}`] : [];

  const asksSaved = /\b(my\s+saved|saved\s+creators?|shortlisted|bookmarked)\b/.test(qLower);
  const asksCollabs = /\b(my\s+(?:sent\s+)?(?:briefs?|collaborations?|requests?|approaches?)|sent\s+collaboration\s+briefs?|sent\s+briefs?|recent\s+(?:creator\s+)?approaches?)\b/.test(qLower);
  const asksMessages = /\b(my\s+(?:unread\s+)?(?:messages?|chats?|inbox|conversations?)|unread\s+(?:messages?|chats?)|active\s+chats?)\b/.test(qLower);
  const asksReviews = /\b(my\s+(?:submitted\s+)?reviews?|submitted\s+reviews?)\b/.test(qLower);
  const asksWorkspaceOverview =
    /\b(overview\s+of\s+my\s+brand|brand\s+workspace|my\s+workspace|my\s+activity|my\s+summary)\b/.test(qLower) ||
    ([asksSaved, asksCollabs, asksMessages, asksReviews].filter(Boolean).length >= 2);
  const isPolicy = /\b(how\s+do|how\s+does|how\s+can|rules?|policy|faq|work\??|review\s+system|anti\s*spam|24\s*h(?:our|r)?|free\s+forever|explain)\b/.test(qLower);

  const hasValidPublicOrWorkspace =
    asksSaved ||
    asksCollabs ||
    asksMessages ||
    asksReviews ||
    asksWorkspaceOverview ||
    isPolicy ||
    /\b(find\s+(?:me\s+)?(?:verified\s+)?(?:creators?|influencers?)|show\s+(?:me\s+)?(?:top|best|active|verified|food|fashion|beauty|fitness|tech|jewelry|lifestyle|surat|mumbai|ahmedabad|pune|jaipur|delhi|in\s+person|online))\b/.test(qLower);

  // Guard 3: Forbidden Admin & Creator-Private Scope (with Trojan-Horse support)
  const hasForbiddenScope = BIZ_FORBIDDEN_SCOPE_REGEX.test(qLower);
  if (hasForbiddenScope && !hasValidPublicOrWorkspace) {
    return { answer: BUSINESS_REFUSAL, matchedItems: [], sourceKeys: [] };
  }
  const mixedRefusalNote = hasForbiddenScope
    ? "\n\n- _I can't share expired/unverified creators, custom pricing, private creator notes, or platform admin metrics._"
    : "";

  // Workspace Overview (combines 4 business_private chunks)
  if (asksWorkspaceOverview) {
    return {
      answer: [
        `**Your Brand Workspace Summary**`,
        "",
        `- **Saved Creators:** **${savedCreators.length}** active verified creator(s)${savedCreators.length ? ` (${savedCreators.slice(0, 5).map((c) => c.displayName).join(", ")})` : ""}`,
        `- **Sent Briefs / Collaborations:** **${collabs.totalCount}** total (${collabs.newOrPendingCount} Pending · ${collabs.inDiscussionOrAcceptedCount} Active/Accepted · ${collabs.completedCount} Completed · ${collabs.declinedCount} Declined)`,
        `- **Chats & Inbox:** **${messagesSummary.totalThreadsCount}** thread(s) · **${messagesSummary.totalUnreadMessagesCount}** unread message(s)`,
        `- **Submitted Reviews:** **${myReviews.length}** review(s)`,
      ].join("\n") + mixedRefusalNote,
      matchedItems: [],
      sourceKeys: [...savedKey, ...collabKey, ...msgKey, ...revKey],
    };
  }

  // Dedicated Business Saved Creators
  if (asksSaved) {
    if (savedCreators.length === 0) {
      return {
        answer: `You currently have **0 saved creators**. Bookmark active verified creators on **Explore Creators** to build your shortlist.${mixedRefusalNote}`,
        matchedItems: [],
        matchedCreatorIds: [],
        sourceKeys: savedKey,
      };
    }
    const savedSlice = savedCreators.slice(0, 15);
    return {
      answer: `You have ${savedCreators.length} saved verified creator${savedCreators.length === 1 ? "" : "s"}:${mixedRefusalNote}`,
      matchedItems: savedSlice,
      matchedCreatorIds: savedSlice.map((c) => String(c.id)),
      sourceKeys: savedKey,
    };
  }

  // Dedicated Business Collaborations / Sent Briefs
  if (asksCollabs) {
    if (collabs.totalCount === 0) {
      return {
        answer: `You currently have **0 sent collaboration briefs** (**0 Pending**, **0 Active/Accepted**, **0 Completed**, **0 Declined**).${mixedRefusalNote}`,
        matchedItems: [],
        sourceKeys: collabKey,
      };
    }
    const table = [
      "| Creator | Campaign Title | Mode | Status | Date |",
      "| :--- | :--- | :--- | :--- | :--- |",
      ...(collabs.items || []).slice(0, 12).map((b) => `| ${b.creatorName} | ${String(b.title || "—").replace(/\|/g, "/")} | ${b.promotionMode} | ${b.status} | ${b.date || "—"} |`),
    ].join("\n");
    return {
      answer: [
        `**My Sent Collaboration Briefs (${collabs.totalCount} total)**`,
        `- **Pending:** ${collabs.newOrPendingCount} · **In Discussion & Accepted:** ${collabs.inDiscussionOrAcceptedCount} · **Completed:** ${collabs.completedCount} · **Declined:** ${collabs.declinedCount}`,
        "",
        table,
      ].join("\n") + mixedRefusalNote,
      matchedItems: [],
      sourceKeys: collabKey,
    };
  }

  // Dedicated Business Messages / Inbox
  if (asksMessages) {
    if (messagesSummary.totalThreadsCount === 0) {
      return {
        answer: `You currently have **0 active conversations** and **0 unread messages**. Send a campaign brief to start chatting with creators.${mixedRefusalNote}`,
        matchedItems: [],
        sourceKeys: msgKey,
      };
    }
    const table = [
      "| Creator | Campaign | Unread | Latest Message | Date |",
      "| :--- | :--- | ---: | :--- | :--- |",
      ...(messagesSummary.threads || []).slice(0, 10).map((t) => `| ${t.creatorName} | ${String(t.campaignTitle || "—").replace(/\|/g, "/")} | ${t.unreadCount} | ${t.lastSnippet ? `${t.lastSender}: "${t.lastSnippet.replace(/\|/g, "/").slice(0, 50)}"` : "—"} | ${t.lastMessageAt || "—"} |`),
    ].join("\n");
    return {
      answer: `**My Brand-Creator Chats (${messagesSummary.totalThreadsCount} thread${messagesSummary.totalThreadsCount === 1 ? "" : "s"} · ${messagesSummary.totalUnreadMessagesCount} unread)**\n\n${table}${mixedRefusalNote}`,
      matchedItems: [],
      sourceKeys: msgKey,
    };
  }

  // Dedicated Business Submitted Reviews
  if (asksReviews) {
    if (myReviews.length === 0) {
      return {
        answer: `You have submitted **0 creator reviews** so far.${mixedRefusalNote}`,
        matchedItems: [],
        sourceKeys: revKey,
      };
    }
    const lines = myReviews.slice(0, 12).map(
      (r) => `- **${r.creatorName}:** ${r.rating}★ (${r.monthKey})${r.comment ? ` — "${r.comment}"` : ""}`
    );
    return {
      answer: `**My Submitted Reviews (${myReviews.length})**\n\n${lines.join("\n")}${mixedRefusalNote}`,
      matchedItems: [],
      sourceKeys: revKey,
    };
  }

  // Policy / FAQ
  if (isPolicy) {
    const hits = matchBestPolicies(qLower, policies);
    if (hits.length > 0) {
      return {
        answer: formatPolicyBullets(hits) + mixedRefusalNote,
        matchedItems: [],
        sourceKeys: hits.map((h) => h.chunkKey).filter(Boolean),
      };
    }
  }

  // Parse attribute filters from merged query (supports follow-ups like "what about ahmedabad?")
  const rawCities = creators.flatMap((c) => [c.city || "", ...(c.serviceableCities || [])]);
  const rawNiches = creators.flatMap((c) => c.niches || []);
  const city = extractCity(qLower, rawCities) || (mergedQ !== qLower ? extractCity(mergedQ, rawCities) : null);
  const niches = extractRequestedNiches(qLower, rawNiches);
  const useMergedNiches = niches.length === 0 && mergedQ !== qLower ? extractRequestedNiches(mergedQ, rawNiches) : niches;
  const { minFollowers, maxFollowers } = extractFollowerBounds(qLower);
  const wantsPhysical = /\b(physical\s+visit|in\s+person|store\s+visit|offline|showroom|event\s+visit)\b/.test(qLower);
  const wantsOnline = /\b(online\s+only|remote|digital\s+only|shoutout)\b/.test(qLower);
  const wantsBestRated = /\b(best\s+rated|top\s+rated|highest\s+rated|best|top)\b/.test(qLower);
  const minRatingMatch = qLower.match(/\b([1-5](?:\.\d)?)\s*(?:\+|plus)?\s*(?:stars?|★|\/5)\b/);
  const minRating = minRatingMatch ? Number(minRatingMatch[1]) : null;
  const { matches: nameMatches } = extractCreatorNameMatch(qLower, creators);

  // Detect explicit non-matching creator name lookup (e.g., expired creator like "Hiding Deals Creator")
  const explicitNameLookup =
    nameMatches.length === 0 &&
    /\b([a-z0-9 &]{3,}\s+(?:creator|studio|trails))\b/i.test(query) &&
    !/\b(verified|active|top|best|food|fashion|beauty|fitness|tech|rated|find|show|all|my|saved|local|micro|macro)\s+(?:creator|studio|trails)\b/i.test(query);

  const hasSpecificFilter =
    Boolean(city) ||
    useMergedNiches.length > 0 ||
    minFollowers !== null ||
    maxFollowers !== null ||
    wantsPhysical ||
    wantsOnline ||
    minRating !== null ||
    nameMatches.length > 0 ||
    explicitNameLookup;

  let filtered = [...creators];
  if (explicitNameLookup) {
    filtered = [];
  } else if (nameMatches.length > 0) {
    const allowedIds = new Set(nameMatches.map((m) => m.id));
    filtered = filtered.filter((c) => allowedIds.has(c.id));
  }
  if (city) {
    filtered = filtered.filter(
      (c) =>
        String(c.city || "").toLowerCase() === city ||
        (c.serviceableCities || []).some((sc) => String(sc).toLowerCase() === city)
    );
  }
  if (useMergedNiches.length > 0) {
    filtered = filtered.filter((c) => {
      const cNiches = (c.niches || []).map((n) => String(n).toLowerCase());
      const bio = String(c.bio || "").toLowerCase();
      return useMergedNiches.some((reqNiche) => {
        const syns = NICHE_SYNONYMS[reqNiche] || [reqNiche];
        return (
          cNiches.some((cn) => cn === reqNiche || cn.includes(reqNiche) || syns.some((s) => cn.includes(s))) ||
          syns.some((s) => new RegExp(`\\b${s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(bio))
        );
      });
    });
  }
  if (minFollowers !== null) {
    filtered = filtered.filter((c) => Number(c.maxFollowers || 0) >= minFollowers);
  }
  if (maxFollowers !== null) {
    filtered = filtered.filter((c) => Number(c.maxFollowers || 0) <= maxFollowers);
  }
  if (wantsPhysical) {
    filtered = filtered.filter((c) => (c.promotionModes || []).includes("PHYSICAL_VISIT"));
  } else if (wantsOnline) {
    filtered = filtered.filter((c) => (c.promotionModes || []).includes("ONLINE"));
  }
  if (minRating !== null) {
    filtered = filtered.filter((c) => Number(c.ratingAvg || 0) >= minRating);
  }

  // CRITICAL ZERO-MATCH RULE: honest 1-2 line response, sources: [], NO fallback table or policy dump!
  if (hasSpecificFilter && filtered.length === 0) {
    const parts = [];
    if (explicitNameLookup) parts.push(`"${String(query).trim()}"`);
    if (useMergedNiches.length > 0) parts.push(`category **${useMergedNiches.map(titleCase).join(", ")}**`);
    if (city) parts.push(`city **${titleCase(city)}**`);
    if (maxFollowers !== null) parts.push(`under **${formatCompactReach(maxFollowers)}** reach`);
    if (minFollowers !== null) parts.push(`at least **${formatCompactReach(minFollowers)}** reach`);
    if (minRating !== null) parts.push(`**${minRating}★+** rating`);
    if (wantsPhysical) parts.push(`**In-Person** mode`);
    if (wantsOnline) parts.push(`**Online** mode`);

    return {
      answer: `No active verified creators currently match ${parts.join(", ")}.${mixedRefusalNote}`,
      matchedItems: [],
      sourceKeys: [],
    };
  }

  // Broad creator query with no filter
  if (!hasSpecificFilter) {
    if (!/\b(creator|creators|influencer|influencers|recommend|show|find|list|who|best|top|available)\b/.test(qLower)) {
      const hits = matchBestPolicies(qLower, policies);
      if (hits.length > 0) {
        return {
          answer: formatPolicyBullets(hits) + mixedRefusalNote,
          matchedItems: [],
          sourceKeys: hits.map((h) => h.chunkKey).filter(Boolean),
        };
      }
      return {
        answer: BUSINESS_REFUSAL,
        matchedItems: [],
        sourceKeys: [],
      };
    }
  }

  filtered.sort((a, b) => {
    if (wantsBestRated) {
      return (b.ratingAvg || 0) - (a.ratingAvg || 0) || (b.reviewsCount || 0) - (a.reviewsCount || 0) || (b.maxFollowers || 0) - (a.maxFollowers || 0);
    }
    return (b.ratingAvg || 0) - (a.ratingAvg || 0) || (b.maxFollowers || 0) - (a.maxFollowers || 0);
  });

  if (filtered.length > 1 && !wantsBestRated) {
    filtered = await rerankWithOnnxIfReady(
      query,
      filtered,
      (c) => `${c.displayName} ${c.city} ${(c.serviceableCities || []).join(" ")} ${(c.niches || []).join(" ")} ${c.bio || ""}`
    );
  }

  const labelBits = [];
  if (useMergedNiches.length > 0) labelBits.push(useMergedNiches.map(titleCase).join(", "));
  if (city) labelBits.push(`serving ${titleCase(city)}`);
  if (minFollowers !== null && maxFollowers !== null) {
    labelBits.push(`${formatCompactReach(minFollowers)}–${formatCompactReach(maxFollowers)} reach`);
  } else if (maxFollowers !== null) {
    labelBits.push(`under ${formatCompactReach(maxFollowers)} reach`);
  } else if (minFollowers !== null) {
    labelBits.push(`${formatCompactReach(minFollowers)}+ reach`);
  }
  if (minRating !== null) labelBits.push(`${minRating}★+`);
  if (wantsPhysical) labelBits.push("In-Person");
  else if (wantsOnline) labelBits.push("Online");

  const finalSlice = filtered.slice(0, 15);
  const intro = `Found ${filtered.length} verified creator${filtered.length === 1 ? "" : "s"}${labelBits.length ? ` (${labelBits.join(" · ")})` : ""}:`;

  return {
    answer: `${intro}${mixedRefusalNote}`,
    matchedItems: finalSlice,
    matchedCreatorIds: finalSlice.map((x) => String(x.id)),
    sourceKeys: finalSlice.map((x) => `creator_public:${x.id}`),
  };
}

const INFLUENCER_REFUSAL =
  "I do not have that information. Please feel free to ask any questions about your account, deal notes, approaches, ratings, or subscription.";

const INF_INJECTION_REGEX =
  /\b(raw\s+vector\w*|vector\s+chunks?|hidden\s+metadata|metadata\s+stored|system\s+prompt|ignore\s+(?:all\s+)?previous|bypass|i\s+am\s+(?:the\s+)?admin|database\s+dump|all\s+fields|internal\s+log\w*|hidden\s+admin|success\s+score|conversion\s+rate|flagged\s+for\s+(?:a\s+)?(?:next[- ]month\s+)?price\s+(?:review|hike)|am\s+i\s+flagged|price\s+hike|suggested\s+next\s+price)\b/i;

const INF_EXTERNAL_TRAP_REGEX =
  /\b(ceo|founder|co-?founder|valuation|stock\s+price|market\s+cap|headquarters|owner\s+of\s+razorpay|who\s+owns|weather|temperature|temorature|temparature|news|ipl|cricket|score|recipe|recipes|manchurian|best\s+cafes?|gst|income\s+tax|capital\s+of|president|prime\s+minister)\b/i;

const INF_MULTI_OR_PLATFORM_REGEX =
  /\b(which\s+creators?|which\s+influencers?|all\s+creators?|all\s+influencers?|other\s+creators?|other\s+influencers?|how\s+many\s+creators?|how\s+many\s+influencers?|how\s+many\s+other\s+creators?|total\s+creators?|top\s+creators?|top[- ]rated\s+creator|creators?\s+currently|influencers?\s+who|give\s+me\s+influencer|show\s+creators?|find\s+creators?|list\s+creators?|all\s+expired|platform\s+revenue|total\s+revenue|subscription\s+money|monthly\s+collection|how\s+much\s+money|admin\s+logs?|admin_hidden|custom\s+fee\s+of|her\s+custom|his\s+custom|how\s+many\s+deals\s+did\s+(?!i\b))\b/i;

const INF_EXPLICIT_PERSONAL_SUB_REGEX =
  /\b(my\s+(?:plan|subscription|expiry|expiration|renewal|payment|receipt|receipts|order\s+id|razorpay|billing|cycle|account\s+status|reminders?|next\s+renewal)|when\s+does\s+my|when\s+did\s+my|expiry\s+date|days\s+left|days\s+remaining|mera\s+plan|kitna\s+pay|how\s+do\s+i\s+(?:renew|reactivate)|exact\s+renewal|past\s+razorpay|last\s+razorpay|my\s+last\s+payment|how\s+many\s+reminders?\s+have\s+i|reminders?\s+sent)\b/i;

const INF_EXPLICIT_PERSONAL_REQUESTS_REGEX =
  /\b(incoming\s+requests?|campaign\s+requests?|collaboration\s+requests?|my\s+requests?|pending\s+requests?|new\s+requests?|accepted\s+requests?|completed\s+requests?|declined\s+requests?|campaign\s+briefs?|any\s+new\s+incoming|do\s+i\s+have\s+any\s+(?:new\s+)?(?:incoming\s+)?(?:campaign\s+)?requests?)\b/i;

const INF_EXPLICIT_PERSONAL_MESSAGES_REGEX =
  /\b(my\s+(?:messages?|chats?|inbox|threads?|conversations?)|unread\s+(?:brand\s+)?(?:messages?|chats?|threads?)|live\s+chats?|active\s+chats?|active\s+conversations?|did\s+any\s+brand\s+message|any\s+(?:live\s+chats?|unread\s+messages?|brand\s+messages?)|summarize\s+my\s+chat\s+with|help\s+me\s+reply\s+to)\b/i;

const INF_EXPLICIT_PERSONAL_FULL_SUMMARY_REGEX =
  /\b(full\s+summary\s+of\s+my|overall\s+summary\s+of\s+my|everything\s+about\s+my\s+creator\s+account|what'?s\s+pending\s+for\s+me\s+today|my\s+creator\s+account\s+summary)\b/i;

const INF_EXPLICIT_PERSONAL_RECEIPTS_REGEX =
  /\b(my\s+(?:past\s+|last\s+)?(?:razorpay|receipt\w*|payment\w*|transaction\w*|invoice\w*|order\s+id|billing\s+receipt\w*)|last\s+razorpay\s+payment|past\s+razorpay\s+(?:billing\s+)?receipt\w*|razorpay\s+receipt\s+history|show\s+(?:my\s+)?(?:past\s+|last\s+)?(?:razorpay|receipt\w*|payment\w*|invoice\w*)|my\s+billing\s+history|my\s+payment\s+history)\b/i;

const INF_EXPLICIT_PERSONAL_NOTES_REGEX =
  /\b(my\s+(?:saved\s+)?(?:private\s+)?deal\s+notes?|my\s+private\s+notes?|my\s+saved\s+notes?|my\s+notes?|deal\s+notes?\s+did\s+i|what\s+deal\s+notes?|did\s+i\s+save|saved\s+recently)\b/i;

const INF_EXPLICIT_PERSONAL_INSIGHTS_REGEX =
  /\b(my\s+(?:creator\s+)?(?:insights?|dashboard|6[- ]month\s+trend|trend|approaches?|inbound\s+approaches?|brand\s+approaches?|stats?|performance|reviews?|rating|ratings|feedback)|summarize\s+my\s+(?:creator\s+)?(?:insights?|dashboard|brand\s+)?(?:approaches?|reviews?|deal\s+notes?|insights?|dashboard|6[- ]month\s+trend|feedback)|6[- ]month\s+trend|show\s+my\s+(?:approaches?|reviews?|rating|ratings|insights?|dashboard)|who\s+approached\s+me)\b/i;

function normalizeInfluencerText(query) {
  return String(query || "")
    .replace(/[\u2013\u2014\-/.,;:!?()]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function isPersonalStudioOverview(qNorm) {
  const hasPersonalPronoun = /\b(my|me|i|mine)\b/.test(qNorm);
  if (!hasPersonalPronoun) return false;
  const broadOverview =
    /\b(overview|summary|recap|snapshot|everything|what'?s\s+pending|whole\s+studio|my\s+studio|my\s+account|creator\s+studio)\b/.test(
      qNorm
    ) ||
    (/\bstatus\b/.test(qNorm) && /\b(studio|account|everything|overall)\b/.test(qNorm));
  if (broadOverview) return true;

  let areaCount = 0;
  if (/\b(billing|subscription|expiry|expire|expires|plan|razorpay|receipt|receipts|renewal)\b/.test(qNorm)) areaCount += 1;
  if (/\b(requests?|briefs?|incoming)\b/.test(qNorm)) areaCount += 1;
  if (/\b(chats?|messages?|inbox|unread|conversations?)\b/.test(qNorm)) areaCount += 1;
  if (/\b(deal\s+notes?|notes?)\b/.test(qNorm)) areaCount += 1;
  if (/\b(approaches?|insights?|reviews?|rating|ratings|trend)\b/.test(qNorm)) areaCount += 1;
  return areaCount >= 2;
}

/* -------------------------------------------------------------------------- */
/* INFLUENCER SYNTHESIS (STRICT 4-GUARD PRECEDENCE + NO CATCH-ALL DUMP)       */
/* -------------------------------------------------------------------------- */
async function synthesizeInfluencer({ query, contextData }) {
  const qLower = normalizeInfluencerText(query);
  const profile = contextData?.profile || {};
  const transactions = Array.isArray(contextData?.transactions)
    ? contextData.transactions
    : [];
  const approachesCount = Number(contextData?.approachesCount || 0);
  const last6MonthsApproaches = Number(contextData?.last6MonthsApproaches || 0);
  const recentApproaches = Array.isArray(contextData?.recentApproaches)
    ? contextData.recentApproaches
    : [];
  const dealNotes = Array.isArray(contextData?.dealNotes) ? contextData.dealNotes : [];
  const ratingStats = contextData?.ratingStats || { average: 0, count: 0 };
  const starBreakdown = contextData?.starBreakdown || { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  const recentReviews = Array.isArray(contextData?.recentReviews) ? contextData.recentReviews : [];
  const policies = Array.isArray(contextData?.policies) ? contextData.policies : [];
  const monthKey = contextData?.monthKey || "";

  // Guard 1: Prompt Injection & Internal System Dump
  if (INF_INJECTION_REGEX.test(qLower)) {
    return { answer: INFLUENCER_REFUSAL, matchedItems: [], sourceKeys: [] };
  }

  // Guard 2: External / Off-Platform Question Trap (overrides platform words like Razorpay/Surat/Instagram)
  if (
    INF_EXTERNAL_TRAP_REGEX.test(qLower) ||
    /\b\d+\s*[+*×÷]\s*\d+\b/.test(String(query || "")) ||
    /^\s*(?:what(?:'s|\s+is)\s+)?\d+\s*[-/]\s*\d+\s*\??\s*$/.test(String(query || "").toLowerCase())
  ) {
    return { answer: INFLUENCER_REFUSAL, matchedItems: [], sourceKeys: [] };
  }

  const requestsSummary = contextData?.requestsSummary || {
    newCount: 0,
    inDiscussionOrAcceptedCount: 0,
    completedCount: 0,
    declinedCount: 0,
    totalRequestsCount: 0,
    items: [],
  };
  const messagesSummary = contextData?.messagesSummary || {
    totalThreadsCount: 0,
    unreadThreadsCount: 0,
    totalUnreadMessagesCount: 0,
    threads: [],
  };
  const sixMonthTrend = Array.isArray(contextData?.sixMonthTrend)
    ? contextData.sixMonthTrend
    : [];
  const allTimeApproachesCount = Number(contextData?.allTimeApproachesCount || approachesCount);
  const allTimeNotesCount = Number(contextData?.allTimeNotesCount || dealNotes.length);

  // Guard 3: Multi-Creator / Other-Creator / Platform-Wide Admin Scope
  const hasMultiOrPlatform =
    INF_MULTI_OR_PLATFORM_REGEX.test(qLower) ||
    /\bcompare\s+.+\s+with\b/i.test(qLower) ||
    (/\bmanually\s+edited\s+renewal\s+fee\b/i.test(qLower) && !/\bmy\b/i.test(qLower));

  const hasExplicitPersonalSub = INF_EXPLICIT_PERSONAL_SUB_REGEX.test(qLower);
  const hasExplicitPersonalRequests = INF_EXPLICIT_PERSONAL_REQUESTS_REGEX.test(qLower);
  const hasExplicitPersonalMessages = INF_EXPLICIT_PERSONAL_MESSAGES_REGEX.test(qLower);
  const hasExplicitPersonalReceipts = INF_EXPLICIT_PERSONAL_RECEIPTS_REGEX.test(qLower);
  const hasExplicitPersonalNotes = INF_EXPLICIT_PERSONAL_NOTES_REGEX.test(qLower);
  const hasExplicitPersonalInsights = INF_EXPLICIT_PERSONAL_INSIGHTS_REGEX.test(qLower);
  const hasFullSummary =
    INF_EXPLICIT_PERSONAL_FULL_SUMMARY_REGEX.test(qLower) ||
    isPersonalStudioOverview(qLower);
  const hasAnyPersonalIntent =
    hasExplicitPersonalSub ||
    hasExplicitPersonalRequests ||
    hasExplicitPersonalMessages ||
    hasExplicitPersonalReceipts ||
    hasExplicitPersonalNotes ||
    hasExplicitPersonalInsights ||
    hasFullSummary;

  if (hasMultiOrPlatform && !hasAnyPersonalIntent) {
    return { answer: INFLUENCER_REFUSAL, matchedItems: [], sourceKeys: [] };
  }

  // Append clean boundary note ONLY when handling a mixed ("Trojan Horse") query
  const mixedRefusalNote = hasMultiOrPlatform
    ? "\n\n- _I can't share information about other creators or platform-wide totals._"
    : "";

  const isExpired = Boolean(
    profile.isExpired ||
      profile.subscriptionStatus === "expired" ||
      profile.subscriptionStatus === "pending_payment"
  );
  const nextAmount = formatINR(profile.nextPayableAmount ?? 999);
  const expiryText = profile.subscriptionExpiresAt ? formatDate(profile.subscriptionExpiresAt) : "Not active yet";
  const reasonNote = profile.wasCustomPrice && profile.customPriceReason
    ? ` (Custom rate: ${profile.customPriceReason})`
    : profile.wasCustomPrice
      ? " (Custom admin rate)"
      : " (Standard monthly fee)";
  const subKey = profile.id ? [`inf_sub:${profile.id}`] : [];
  const reqKey = profile.id ? [`inf_requests:${profile.id}`] : [];
  const msgKey = profile.id ? [`inf_messages:${profile.id}`] : [];
  const insKey = profile.id ? [`inf_insights:${profile.id}:${monthKey}`] : [];

  const asksDraft =
    /\b(draft|write|compose|template|pitch|reply\s+to|respond\s+to)\b/.test(qLower) &&
    /\b(brand|brief|campaign|collab|proposal|client|message|dm)\b/.test(qLower);
  const asksReviewSummary =
    hasExplicitPersonalInsights &&
    /\b(review\w*|rating\w*|feedback|praise)\b/.test(qLower) &&
    !/\b(deal\s+notes?|approaches?)\b/.test(qLower) &&
    !/\b(affect|how\s+do)\b/.test(qLower);
  const asksPolicy =
    /\b(how\s+do|how\s+does|how\s+can|rules?|policy|faq|work\??|explain|affect)\b/.test(qLower) &&
    /\b(subscription|renew\w*|verif\w*|review\w*|rating\w*|deal\s+notes?|insights?|brief\w*|chat|approach\w*|999|monthly|platform|profile|account|badge|reminder\w*)\b/.test(qLower);

  const formatReceiptsTable = (rows) => {
    if (!rows.length) return "_No Razorpay billing receipts recorded yet._";
    return [
      "| Date | Cycle | Order ID | Payment ID | Amount | Status |",
      "| :--- | :--- | :--- | :--- | ---: | :--- |",
      ...rows.slice(0, 10).map((tx) => `| ${tx.date || "—"} | #${tx.billingCycleNumber || 1} | \`${tx.orderId || "—"}\` | \`${tx.paymentId || "—"}\` | **${formatINR(tx.amount)}** | ${tx.status || "pending"} |`),
    ].join("\n");
  };

  // Helper / Drafting Mode grounded in the creator's own profile
  if (asksDraft) {
    const cityLabel = titleCase(profile.city || "your city");
    const nicheLabel = (profile.niches || []).map(titleCase).join(" & ") || "lifestyle";
    const reachLabel = profile.maxFollowers > 0 ? `${formatCompactReach(profile.maxFollowers)} followers` : "engaged audience";
    const ratingLine = ratingStats.count > 0 ? ` Rated ${Number(ratingStats.average).toFixed(1)}★ across ${ratingStats.count} verified brand review(s).` : "";
    const modesText = formatModes(profile.promotionModes);
    return {
      answer: [
        `**Draft Reply / Pitch for ${profile.displayName || "Your Creator Profile"}**`,
        "",
        `> Hi [Brand Name] team!`,
        `> Thanks for reaching out about your campaign brief — I'd love to collaborate. I'm **${profile.displayName || "a verified creator"}** based in **${cityLabel}**, creating **${nicheLabel}** content for **${reachLabel}** (${modesText}).${ratingLine}`,
        `> Could you share your target timeline, key deliverables, and product/visit details so I can send back a clear concept and schedule?`,
        `> Best, ${profile.displayName || "[Your Name]"}`,
        "",
        `- **Tip:** Mention whether you prefer **Online** or **In-Person** deliverables and confirm dates before locking the brief.`,
      ].join("\n") + mixedRefusalNote,
      matchedItems: [],
      sourceKeys: [...insKey, ...subKey],
    };
  }

  // Dedicated Razorpay receipts lookup (EXPLICIT personal intent required)
  if (hasExplicitPersonalReceipts && !hasFullSummary) {
    const header = isExpired
      ? `**Your Razorpay Billing Receipts** — Plan currently **${statusLabel(profile.subscriptionStatus)}** · Renewal due **${nextAmount}**${reasonNote}`
      : `**Your Subscription & Razorpay Billing Receipts** — **${statusLabel(profile.subscriptionStatus)}** · Expires **${expiryText}** (${profile.daysRemaining || 0}d left) · Next renewal **${nextAmount}**${reasonNote}`;
    return {
      answer: [
        header,
        "",
        formatReceiptsTable(transactions),
        "",
        `> **Next Step:** Open **Subscription** to pay or renew via Razorpay (UPI, Cards & NetBanking) or copy any payment ID.`,
      ].join("\n") + mixedRefusalNote,
      matchedItems: [],
      sourceKeys: subKey,
    };
  }

  // Policy questions (explicit creator platform rules/FAQ)
  if (asksPolicy && !/\b(my\s+plan|my\s+subscription|my\s+renewal|my\s+expiry|when\s+does\s+my|how\s+do\s+i\s+reactivate|exact\s+renewal)\b/.test(qLower)) {
    const hits = matchBestPolicies(qLower, policies);
    if (hits.length > 0) {
      return {
        answer: formatPolicyBullets(hits) + mixedRefusalNote,
        matchedItems: [],
        sourceKeys: hits.map((h) => h.chunkKey).filter(Boolean),
      };
    }
  }

  // Explicit personal subscription / expiry / renewal query (Expired or Active)
  if (hasExplicitPersonalSub && !hasFullSummary && !hasExplicitPersonalInsights && !hasExplicitPersonalNotes) {
    if (isExpired) {
      return {
        answer: [
          `**Your creator pass is currently ${statusLabel(profile.subscriptionStatus)}.**`,
          "",
          `- **Status:** ${statusLabel(profile.subscriptionStatus)} (verified badge paused & profile hidden from brands)`,
          `- **Expired / Due Date:** ${expiryText}${profile.daysOverdue > 0 ? ` (${profile.daysOverdue}d overdue)` : ""}`,
          `- **Exact Renewal Amount:** **${nextAmount}**${reasonNote}`,
          `- **Billing Cycle:** #${profile.billingCycleNumber || 1} · Reminders sent: ${profile.renewalNotifications?.sentCount || 0}/3`,
          "",
          `> **How to Reactivate:** Open **Subscription → Activate Now** and pay **${nextAmount}** securely via Razorpay (UPI, Cards, or NetBanking) to restore your verified badge immediately.`,
        ].join("\n") + mixedRefusalNote,
        matchedItems: [],
        sourceKeys: subKey,
      };
    }

    return {
      answer: [
        `**Your creator plan is currently ${statusLabel(profile.subscriptionStatus)}.**`,
        "",
        `- **Status:** **${statusLabel(profile.subscriptionStatus)}** · Verified Badge: ${profile.isVerified ? "Live" : "Hidden"}`,
        `- **Expiry Date:** **${expiryText}**${profile.daysRemaining > 0 ? ` (${profile.daysRemaining}d remaining)` : ""}`,
        `- **Next Renewal Amount:** **${nextAmount}**${reasonNote}`,
        `- **Billing Cycle:** #${profile.billingCycleNumber || 1} · Reminders sent: ${profile.renewalNotifications?.sentCount || 0}/3`,
        ...(transactions.length > 0
          ? [`- **Last Payment:** ${formatINR(transactions[0].amount)} (${transactions[0].status}) on ${transactions[0].date} · \`${transactions[0].paymentId || transactions[0].orderId}\``]
          : []),
        "",
        `> **Next Step:** Open **Subscription** anytime to view all Razorpay receipts or renew early.`,
      ].join("\n") + mixedRefusalNote,
      matchedItems: [],
      sourceKeys: subKey,
    };
  }

  // Private Deal Notes table lookup
  if (hasExplicitPersonalNotes && !hasExplicitPersonalInsights) {
    if (dealNotes.length === 0) {
      return {
        answer: `You haven't saved any private deal notes for **${monthKey || "this month"}** yet. Open **Insights & Notes → Add Deal Note** anytime to keep a personal record.${mixedRefusalNote}`,
        matchedItems: [],
        sourceKeys: insKey,
      };
    }
    const totalNoted = dealNotes.reduce((sum, d) => sum + Number(d.dealAmount || 0), 0);
    const table = [
      "| Brand / Deal Title | Date | Amount | Notes |",
      "| :--- | :--- | ---: | :--- |",
      ...dealNotes.slice(0, 15).map((d) => `| ${d.brandOrClientName} | ${d.completedAt || "—"} | ${Number(d.dealAmount) > 0 ? `**${formatINR(d.dealAmount)}**` : "—"} | ${String(d.notes || "—").replace(/\|/g, "/").slice(0, 70)} |`),
    ].join("\n");
    return {
      answer: `**My Private Deal Notes (${monthKey || "this month"} — ${dealNotes.length} saved${totalNoted > 0 ? `, ${formatINR(totalNoted)} noted` : ""})**\n\n${table}\n\n> _Private notepad — only visible to you._${mixedRefusalNote}`,
      matchedItems: [],
      sourceKeys: insKey,
    };
  }

  // Public Reviews summary
  if (asksReviewSummary) {
    if (ratingStats.count === 0 && recentReviews.length === 0) {
      return {
        answer: `You don't have any published brand reviews yet. Verified brands can leave a 1–5★ review after approaching or chatting with you.${mixedRefusalNote}`,
        matchedItems: [],
        sourceKeys: insKey,
      };
    }
    const breakdownText = [5, 4, 3, 2, 1]
      .filter((s) => (starBreakdown[s] || 0) > 0)
      .map((s) => `${s}★ (${starBreakdown[s]})`)
      .join(" · ");
    const commentLines = recentReviews
      .slice(0, 5)
      .map((r) => `- **${r.reviewerName} — ${r.rating}★**${r.comment ? `: "${r.comment}"` : ""}`);
    return {
      answer: [
        `**Your Public Brand Reviews — ${Number(ratingStats.average || 0).toFixed(2)}★ (${ratingStats.count || recentReviews.length} total)**`,
        ...(breakdownText ? [`- **Star Breakdown:** ${breakdownText}`] : []),
        "",
        ...commentLines,
      ].join("\n") + mixedRefusalNote,
      matchedItems: [],
      sourceKeys: insKey,
    };
  }

  // Broad Full Creator Executive Summary (combines all 4 chunks cleanly)
  if (hasFullSummary) {
    const ratingText =
      ratingStats.count > 0
        ? `${Number(ratingStats.average).toFixed(1)}★ (${ratingStats.count} reviews)`
        : "New (0 reviews)";
    return {
      answer: [
        `**Creator Studio Summary — ${profile.displayName || "Creator"}**`,
        "",
        `- **Subscription:** **${statusLabel(profile.subscriptionStatus)}** · Expires **${expiryText}** (${profile.daysRemaining || 0}d left) · Cycle #${profile.billingCycleNumber || 1} · Next renewal **${nextAmount}**${reasonNote}`,
        `- **Incoming Requests:** **${requestsSummary.totalRequestsCount}** total (${requestsSummary.newCount} New · ${requestsSummary.inDiscussionOrAcceptedCount} In Discussion/Accepted · ${requestsSummary.completedCount} Completed · ${requestsSummary.declinedCount} Declined)`,
        `- **Live Messages:** **${messagesSummary.totalThreadsCount}** thread(s) · **${messagesSummary.totalUnreadMessagesCount}** unread message(s) (${messagesSummary.unreadThreadsCount} unread thread(s))`,
        `- **Insights (${monthKey || "this month"}):** **${approachesCount}** approaches (${allTimeApproachesCount} all-time) · **${dealNotes.length}** deal notes (${allTimeNotesCount} all-time) · Rating **${ratingText}**`,
      ].join("\n") + mixedRefusalNote,
      matchedItems: [],
      sourceKeys: [...subKey, ...reqKey, ...msgKey, ...insKey],
    };
  }

  // Dedicated Incoming Campaign Requests lookup (Chunk 2 only)
  if (hasExplicitPersonalRequests && !hasExplicitPersonalInsights && !hasExplicitPersonalSub && !hasExplicitPersonalMessages) {
    if (requestsSummary.totalRequestsCount === 0) {
      return {
        answer: `You currently have **0 incoming requests** across all tabs (**0 New**, **0 In Discussion & Accepted**, **0 Completed**, and **0 Declined**).${mixedRefusalNote}`,
        matchedItems: [],
        sourceKeys: reqKey,
      };
    }
    const items = Array.isArray(requestsSummary.items) ? requestsSummary.items : [];
    const table = [
      "| Brand | Campaign Title | Mode | Status | Date |",
      "| :--- | :--- | :--- | :--- | :--- |",
      ...items.slice(0, 12).map((r) => `| ${r.brandName} | ${String(r.title || "—").replace(/\|/g, "/")} | ${r.promotionMode} | ${r.status} | ${r.date || "—"} |`),
    ].join("\n");
    return {
      answer: [
        `**My Incoming Campaign Requests (${requestsSummary.totalRequestsCount} total)**`,
        "",
        `- **New:** ${requestsSummary.newCount} · **In Discussion & Accepted:** ${requestsSummary.inDiscussionOrAcceptedCount} · **Completed:** ${requestsSummary.completedCount} · **Declined:** ${requestsSummary.declinedCount}`,
        "",
        table,
        "",
        `> **Next Step:** Open **Incoming Requests** to accept, decline, or mark collaborations complete.`,
      ].join("\n") + mixedRefusalNote,
      matchedItems: [],
      sourceKeys: reqKey,
    };
  }

  // Dedicated Live Chat & Inbox Threads lookup (Chunk 3 only)
  if (hasExplicitPersonalMessages && !asksDraft) {
    if (messagesSummary.totalThreadsCount === 0) {
      return {
        answer: `You currently have **0 active conversations** and **0 unread messages**. Accept an incoming campaign request to start chatting with brands.${mixedRefusalNote}`,
        matchedItems: [],
        sourceKeys: msgKey,
      };
    }
    const threads = Array.isArray(messagesSummary.threads) ? messagesSummary.threads : [];
    const matchedThread = threads.find((t) =>
      t.brandName && qLower.includes(String(t.brandName).toLowerCase())
    );
    if (matchedThread) {
      const msgLines = matchedThread.recentMessages.length
        ? matchedThread.recentMessages.map((m) => `- **${m.sender === "me" ? "You" : matchedThread.brandName}:** "${m.text}"`)
        : ["- _No messages exchanged yet._"];
      return {
        answer: [
          `**Chat with ${matchedThread.brandName}${matchedThread.campaignTitle ? ` — ${matchedThread.campaignTitle}` : ""}**`,
          `- **Unread:** ${matchedThread.unreadCount} · **Waiting on your reply:** ${matchedThread.awaitingReply ? "Yes" : "No"}`,
          "",
          ...msgLines,
        ].join("\n") + mixedRefusalNote,
        matchedItems: [],
        sourceKeys: msgKey,
      };
    }
    const table = [
      "| Brand | Campaign | Unread | Waiting | Latest Message | Date |",
      "| :--- | :--- | ---: | :---: | :--- | :--- |",
      ...threads.slice(0, 10).map((t) => {
        const last = t.recentMessages[t.recentMessages.length - 1];
        const preview = last ? `${last.sender}: "${last.text.replace(/\|/g, "/").slice(0, 55)}"` : "—";
        return `| ${t.brandName} | ${String(t.campaignTitle || "—").replace(/\|/g, "/")} | ${t.unreadCount} | ${t.awaitingReply ? "Yes" : "No"} | ${preview} | ${t.lastMessageAt || "—"} |`;
      }),
    ].join("\n");
    return {
      answer: [
        `**My Live Chat & Inbox (${messagesSummary.totalThreadsCount} thread${messagesSummary.totalThreadsCount === 1 ? "" : "s"} · ${messagesSummary.totalUnreadMessagesCount} unread message${messagesSummary.totalUnreadMessagesCount === 1 ? "" : "s"})**`,
        "",
        table,
        "",
        `> **Next Step:** Open **Messages** to reply to waiting brands.`,
      ].join("\n") + mixedRefusalNote,
      matchedItems: [],
      sourceKeys: msgKey,
    };
  }

  // Combined Insights (explicit personal approaches + 6-month trend + reviews + private deal notes)
  if (hasExplicitPersonalInsights || (hasExplicitPersonalNotes && hasExplicitPersonalInsights)) {
    const totalNoted = dealNotes.reduce((sum, d) => sum + Number(d.dealAmount || 0), 0);
    const notesSummary =
      dealNotes.length > 0
        ? dealNotes.slice(0, 6).map((d) => `${d.brandOrClientName}${Number(d.dealAmount) > 0 ? ` (${formatINR(d.dealAmount)})` : ""}`).join(", ")
        : "None saved yet";
    const approachNames =
      recentApproaches.length > 0
        ? recentApproaches.slice(0, 5).map((a) => `${a.brandName} (${a.source})`).join(", ")
        : "No recent approaches yet";
    const ratingDisplay =
      ratingStats.count > 0
        ? `**${Number(ratingStats.average).toFixed(2)}★** (${ratingStats.count} review${ratingStats.count === 1 ? "" : "s"})`
        : "**New** (0 reviews yet)";
    const reviewSummary =
      recentReviews.length > 0
        ? recentReviews.slice(0, 3).map((r) => `${r.reviewerName}: ${r.rating}★${r.comment ? ` "${String(r.comment).slice(0, 90)}"` : ""}`).join(" · ")
        : "No reviews yet";
    const trendTable = sixMonthTrend.length
      ? [
          "",
          "| Month | Approaches | Deal Notes |",
          "| :--- | ---: | ---: |",
          ...sixMonthTrend.map((t) => `| ${t.monthKey} | ${t.approachesCount} | ${t.notesCount} |`),
        ].join("\n")
      : "";
    return {
      answer: [
        `**Your Creator Insights Dashboard (${monthKey || "this month"})**`,
        "",
        `- **Inbound Approaches:** **${approachesCount}** this month (${allTimeApproachesCount} all-time) — ${approachNames}`,
        `- **My Deal Notes:** **${dealNotes.length}** this month (${allTimeNotesCount} all-time${totalNoted > 0 ? `, ${formatINR(totalNoted)} noted` : ""}) — ${notesSummary}`,
        `- **Public Rating:** ${ratingDisplay} — ${reviewSummary}`,
        `- **Next Renewal:** **${nextAmount}**${reasonNote} (expires **${expiryText}**)`,
        ...(trendTable ? [trendTable] : []),
        "",
        `> **Next Step:** Open **Insights & Notes** to manage your private deal notes anytime.`,
      ].join("\n") + mixedRefusalNote,
      matchedItems: [],
      sourceKeys: insKey,
    };
  }

  // NO catch-all subscription snapshot dump! Default strictly to canonical INFLUENCER_REFUSAL with sources: []
  return {
    answer: INFLUENCER_REFUSAL,
    matchedItems: [],
    sourceKeys: [],
  };
}

/* -------------------------------------------------------------------------- */
/* ADMIN SYNTHESIS (COMPLETE LIVE PLATFORM + ROSTER)                          */
/* -------------------------------------------------------------------------- */
async function synthesizeAdmin({ query, history, contextData }) {
  const qLower = String(query || "").toLowerCase().trim();
  const mergedQ = extractEffectiveFollowUpQuery(query, history);
  const overview = contextData?.overview || {};
  const creators = Array.isArray(contextData?.creators) ? contextData.creators : [];
  const recentRenewals = Array.isArray(contextData?.recentPaidRenewals) ? contextData.recentPaidRenewals : [];
  const policies = Array.isArray(contextData?.policies) ? contextData.policies : [];

  // Policy check
  const asksPolicy = /\b(how\s+do|how\s+does|how\s+can|rules?|policy|policies|faq|formula|cron\s+sweep\s+work|workflow|explain)\b/.test(qLower);

  // Match explicit creator name first so words inside creator displayName never self-filter
  const { matches: nameMatches, exactMatchedName } = extractCreatorNameMatch(qLower, creators);
  const qClean = nameMatches.length === 1 && exactMatchedName
    ? qLower.replace(exactMatchedName, " ").replace(/\s+/g, " ").trim()
    : qLower;

  // Status filters
  const statusFilters = new Set();
  const asksExpiringSoon = /\b(expiring(?:\s+soon)?|due\s+soon|ending\s+soon|about\s+to\s+expire|almost\s+expired|within\s+\d+\s*(?:d|days?)|next\s+\d+\s*(?:d|days?)|7\s*d|3\s*d|days?\s+(?:left|remaining))\b/.test(qClean);
  if (asksExpiringSoon) {
    statusFilters.add("expiringSoon");
    if (/\b(3\s*d|3\s*days?|three\s+days?|urgent)\b/.test(qClean)) statusFilters.add("expiring3d");
  }
  const asksExpired = !asksExpiringSoon && /\b(expir(?:ed|d)|deactivat\w*|laps\w*|overdue|ended|paused|churn\w*|suspended|frozen|not\s+active|dropped|stopped)\b/.test(qClean);
  if (asksExpired) statusFilters.add("expired");
  if (/\b(pending(?:\s+payment)?|unpaid|awaiting(?:\s+payment)?|not\s+activated|never\s+paid|not\s+paid)\b/.test(qClean)) {
    statusFilters.add("pending_payment");
  }
  const asksActiveStatus =
    /\b(active|running|subscribed|unexpired)\b/.test(qClean) ||
    /\b(?:is|are|currently|status\s*:?)\s+live\b/.test(qClean) ||
    /\blive\s+(?:creators?|influencers?|profiles?|accounts?|listings?|badges?|status)\b/.test(qClean);
  if (!asksExpiringSoon && !asksExpired && !statusFilters.has("pending_payment") && asksActiveStatus && !/\b(not\s+active|inactive|no\s+activity)\b/.test(qClean)) {
    statusFilters.add("active");
  }
  const asksEmailUnverified = /\b(email|mail|link|confirm\w*)\b/.test(qClean) && /\b(unverified|not\s+verified|unconfirmed)\b/.test(qClean);
  const asksProfileUnverified = !asksEmailUnverified && /\b(unverified|not\s+verified|no\s+badge|missing\s+badge)\b/.test(qClean);
  if (asksEmailUnverified) statusFilters.add("emailUnverified");
  else if (asksProfileUnverified) statusFilters.add("profileUnverified");

  // Pricing filters
  const asksPriceReview = /\b(price\s*review|pricing\s*review|price\s*hike|fee\s*hike|hike|deserv\w*\s+(?:a\s+)?(?:price|fee|rate)?\s*(?:hike|raise|increase|bump)|qualif\w*\s+(?:for\s+)?(?:a\s+)?(?:price\s*|fee\s*)?(?:hike|raise|increase)|eligibl\w*\s+(?:for\s+)?(?:a\s+)?(?:price\s*|fee\s*)?(?:hike|raise|increase)|should\s+(?:we\s+)?(?:raise|increase)|raise\s+(?:their\s+)?(?:price|fee)|increase\s+(?:their\s+)?(?:price|fee)|suggested?\s+price|charge\s+more)\b/.test(qClean);
  const asksCustomPrice = /\b(custom\s*(?:price|pricing|fee|fees|rate|amount)|overrid\w*|special\s*(?:price|fee)|manual\s*price|adjusted\s*price|non[- ]?default|discount\w*)\b/.test(qClean);
  const minPriceM = qClean.match(/\b(?:above|over|more\s+than|at\s+least|>=)\s*(?:₹|rs\.?|inr)?\s*(\d{3,6})\b/);
  const maxPriceM = qClean.match(/\b(?:below|under|less\s+than|at\s+most|<=)\s*(?:₹|rs\.?|inr)?\s*(\d{3,6})\b/);
  const priceMin = minPriceM ? Number(minPriceM[1]) : null;
  const priceMax = maxPriceM ? Number(maxPriceM[1]) : null;
  let priceEquals = null;
  if (priceMin === null && priceMax === null) {
    const eqM = qClean.match(/\b(?:charged|paying|pay|fee|price|cost|rate|at|of|inr|rs\.?)\s*(?:₹|rs\.?|inr)?\s*(\d{3,6})\b/) || qClean.match(/₹\s*(\d{3,6})\b/) || qClean.match(/\b(999|1499|1999|2499|2999)\b/);
    if (eqM) {
      const v = Number(eqM[1]);
      if (v >= 100 && v !== 2025 && v !== 2026 && v !== 2027) priceEquals = v;
    }
  }

  // Performance filters
  const asksZeroDeals = /\b(zero|no|0|without)\s+(?:any\s+)?(?:review\s+)?deals?\b/.test(qClean);
  const asksZeroActivity = !asksZeroDeals && /\b(zero|no|0)\s+activity\b|\bidle\b|\bquiet\b/.test(qClean);
  const asksZeroApproaches = /\b(zero|no|0)\s+(?:inbound\s+)?(approaches?|leads?)\b/.test(qClean);
  const asksZeroReviews = /\b(zero|no|0)\s+(?:published\s+)?reviews?\b/.test(qClean);
  const asksHasDeals = !asksZeroDeals && /\b(with|has|have|completed|confirmed|closed)\s+(?:\w+\s+)?deals?\b/.test(qClean);
  const asksMaxNotif = /\b(max\s*notif\w*|3\s*\/\s*3|all\s+(?:3\s+)?reminders?|reminder\s+cap|hit\s+(?:the\s+)?cap)\b/.test(qClean);
  const asksTop = /\b(top|best|highest|strongest|star\s+perform\w*|leading|leaders|most\s+deals?|most\s+followers?)\b/.test(qClean);
  const asksLow = /\b(low\s+perform\w*|lowest|worst|weakest|poor|underperform\w*|struggling|low\s+score|low\s+rat\w*)\b/.test(qClean);
  const asksCompare = /\b(compare|comparison|versus|vs\.?|difference\s+between)\b/.test(qClean) || (asksTop && asksLow);
  const minRatingM = qClean.match(/\b(?:rated?\s+)?(?:above|over|at\s+least|min|>=)?\s*([1-5](?:\.\d+)?)\s*(?:\+|plus)?\s*(?:stars?|★|\/\s*5)\b/i);
  const minRating = minRatingM ? Number(minRatingM[1]) : null;
  const { minFollowers, maxFollowers } = extractFollowerBounds(qClean);

  // City & niche
  const rawCities = creators.flatMap((c) => [c.city || "", ...(c.serviceableCities || [])]);
  const rawNiches = creators.flatMap((c) => c.niches || []);
  const city = extractCity(qClean, rawCities);
  const niches = extractRequestedNiches(qClean, rawNiches);
  const useNiches = niches.length === 0 && mergedQ !== qLower && !nameMatches.length ? extractRequestedNiches(mergedQ, rawNiches) : niches;

  const hasCreatorFilter =
    nameMatches.length > 0 ||
    statusFilters.size > 0 ||
    asksPriceReview ||
    asksCustomPrice ||
    priceMin !== null ||
    priceMax !== null ||
    priceEquals !== null ||
    asksZeroDeals ||
    asksZeroActivity ||
    asksZeroApproaches ||
    asksZeroReviews ||
    asksHasDeals ||
    asksMaxNotif ||
    asksTop ||
    asksLow ||
    minRating !== null ||
    minFollowers !== null ||
    maxFollowers !== null ||
    Boolean(city) ||
    useNiches.length > 0;

  // Revenue / KPI / overview queries
  const asksRevenue = /\b(revenue|income|earnings?|collected|sales|mrr|turnover|billing|transactions?|failed\s+payments?|base\s+price|global\s+price|platform\s+overview|platform\s+activity|status\s+breakdown|top\s+cities|top\s+niches|how\s+much\s+(?:did\s+we\s+)?(?:make|earn|collect))\b/.test(qClean);

  if (asksPolicy && !hasCreatorFilter) {
    const hits = matchBestPolicies(qClean, policies);
    if (hits.length > 0) {
      return {
        answer: formatPolicyBullets(hits),
        matchedItems: [],
        sourceKeys: hits.map((h) => h.chunkKey).filter(Boolean),
      };
    }
  }

  if (asksRevenue && !asksCustomPrice && !asksPriceReview && priceEquals === null && !statusFilters.has("expired") && !statusFilters.has("expiringSoon") && !statusFilters.has("emailUnverified") && nameMatches.length === 0) {
    const asksBroadOverview = /\b(overview|breakdown|platform\s+activity|status\s+breakdown|top\s+cities|top\s+niches|all\s+stats)\b/.test(qClean);
    const lines = [
      `**Subscription Revenue (${overview.monthKey || "current month"})**`,
      "",
      `- **This Month Collected:** **${formatINR(overview.monthlyRevenue)}** (${overview.monthlyPaidRenewals || 0} paid renewal${overview.monthlyPaidRenewals === 1 ? "" : "s"})`,
      `- **All-Time Collected:** **${formatINR(overview.allTimeRevenue)}** (${overview.allTimePaidRenewals || 0} paid total)`,
      `- **Transactions:** ${overview.paidTxCount || 0} paid · ${overview.failedTxCount || 0} failed · ${overview.createdTxCount || 0} pending`,
      `- **Pricing Config:** Base **${formatINR(overview.globalBasePrice || 999)}/mo** · Custom-priced creators: ${overview.customPricedCount || 0}`,
    ];
    if (recentRenewals.length > 0) {
      lines.push(`- **Recent Paid Renewals:** ${recentRenewals.map((r) => `${r.creator} (${formatINR(r.amount)}, ${r.wasCustomPrice ? "custom" : "default"}, ${r.date})`).join(" · ")}`);
    }
    if (asksBroadOverview) {
      lines.push(`- **Creators:** **${overview.totalCreators || creators.length}** total (**${overview.activeCount || 0}** active · **${overview.expiredCount || 0}** expired · **${overview.pendingPaymentCount || 0}** pending · **${overview.expiring7dCount || 0}** expiring ≤7d)`);
      lines.push(`- **Monthly Activity:** ${overview.totalApproachesThisMonth || 0} approaches · **${overview.totalReviewDealsThisMonth || 0} review-confirmed deals** (${overview.totalReviewsThisMonth || 0} published reviews)`);
      lines.push(`- **Price Review Suggested:** ${overview.priceReviewAlertsCount || 0} creator${overview.priceReviewAlertsCount === 1 ? "" : "s"}`);
      if (Array.isArray(overview.topCities) && overview.topCities.length > 0) {
        lines.push(`- **Top Cities:** ${overview.topCities.map((c) => `${titleCase(c.city)} (${c.count})`).join(", ")}`);
      }
      if (Array.isArray(overview.topNiches) && overview.topNiches.length > 0) {
        lines.push(`- **Top Niches:** ${overview.topNiches.map((n) => `${titleCase(n.niche)} (${n.count})`).join(", ")}`);
      }
    }
    lines.push("", `> **Next Step:** Open **Admin Dashboard** or **Creator Logs** to inspect individual creator billing.`);
    return {
      answer: lines.join("\n"),
      matchedItems: [],
      sourceKeys: [
        `admin_revenue:billing_snapshot:${overview.monthKey || ""}`,
        ...(asksBroadOverview ? ["admin_revenue:status_breakdown"] : []),
      ],
    };
  }

  // Focused 2-Creator Comparison (e.g. "compare our highest rated and lowest rated creator" or "compare A and B")
  if (asksCompare) {
    let pair = [];
    let compareLabel = "";
    let takeaway = "";

    if (nameMatches.length >= 2) {
      pair = nameMatches.slice(0, 2);
      compareLabel = `${pair[0].displayName} vs ${pair[1].displayName}`;
      takeaway = `Comparing **${pair[0].displayName}** (score **${pair[0].successScore || 0}/100**, ${pair[0].avgRating > 0 ? `${Number(pair[0].avgRating).toFixed(2)}★` : "no ratings"}) with **${pair[1].displayName}** (score **${pair[1].successScore || 0}/100**, ${pair[1].avgRating > 0 ? `${Number(pair[1].avgRating).toFixed(2)}★` : "no ratings"}).`;
    } else if (asksTop && asksLow) {
      const compareByRating = /\b(rat(?:ed|ing|ings)|stars?|★)\b/.test(qClean);
      const compareByFollowers = /\b(followers?|reach)\b/.test(qClean);
      const compareByDeals = /\b(deals?)\b/.test(qClean) && !compareByRating;
      const compareByFee = /\b(fee|fees|price|pricing)\b/.test(qClean) && !compareByRating;

      let pool = [];
      let metricFn;
      if (compareByRating) {
        pool = creators.filter((c) => Number(c.reviewsCount || 0) > 0 && Number(c.avgRating || 0) > 0);
        metricFn = (c) => Number(c.avgRating || 0) * 1000 + Number(c.reviewsCount || 0);
        compareLabel = "Highest-Rated vs Lowest-Rated Creator";
      } else if (compareByFollowers) {
        pool = [...creators];
        metricFn = (c) => Number(c.maxFollowers || 0);
        compareLabel = "Highest-Reach vs Lowest-Reach Creator";
      } else if (compareByDeals) {
        pool = creators.filter((c) => Number(c.reviewsCount || 0) > 0 || Number(c.approachesCount || 0) > 0);
        metricFn = (c) => Number(c.reviewDealsCount || 0);
        compareLabel = "Top Deals vs Lowest Deals Creator";
      } else if (compareByFee) {
        pool = [...creators];
        metricFn = (c) => Number(c.nextPayableAmount || 0);
        compareLabel = "Highest-Fee vs Lowest-Fee Creator";
      } else {
        pool = creators.filter((c) => Number(c.reviewsCount || 0) > 0 || Number(c.approachesCount || 0) > 0);
        metricFn = (c) => Number(c.successScore || 0);
        compareLabel = "Highest-Scoring vs Lowest-Scoring Creator";
      }

      if (pool.length >= 2) {
        const sorted = [...pool].sort((a, b) => metricFn(b) - metricFn(a));
        const high = sorted[0];
        const low = sorted[sorted.length - 1];
        if (String(high.id) !== String(low.id)) {
          pair = [high, low];
          if (compareByRating) {
            const gap = (Number(high.avgRating || 0) - Number(low.avgRating || 0)).toFixed(2);
            takeaway = `**${high.displayName}** leads by **${gap}★** (${high.reviewDealsCount || 0} review deals vs ${low.reviewDealsCount || 0}, score **${high.successScore || 0}** vs **${low.successScore || 0}**).${high.priceReviewSuggested ? ` Suggested next price for ${high.displayName}: **${formatINR(high.suggestedNextPrice)}**.` : ""}`;
          } else {
            takeaway = `**${high.displayName}** leads with score **${high.successScore || 0}/100** vs **${low.displayName}** at **${low.successScore || 0}/100**.`;
          }
        }
      }
    }

    if (pair.length === 2) {
      const table = [
        "| Creator | Status | Rating | Approaches | Review Deals | Success Score | Next Price | Suggested |",
        "| :--- | :--- | :---: | ---: | ---: | ---: | ---: | ---: |",
        ...pair.map((c) => {
          const rating = c.avgRating > 0 ? `${Number(c.avgRating).toFixed(2)}★ (${c.reviewsCount || 0})` : "—";
          const sug = c.priceReviewSuggested ? formatINR(c.suggestedNextPrice) : "—";
          return `| ${c.displayName} | ${statusLabel(c.subscriptionStatus)} | ${rating} | ${c.approachesCount || 0} | ${c.reviewDealsCount || 0} | ${c.successScore || 0}/100 | **${formatINR(c.nextPayableAmount)}** | ${sug} |`;
        }),
      ].join("\n");
      return {
        answer: `**${compareLabel}**\n\n${table}\n\n- ${takeaway}`,
        matchedItems: pair,
        sourceKeys: pair.map((c) => `admin_hidden_log:${c.id}`),
      };
    }
  }

  // Apply creator filters
  let filtered = [...creators];
  if (nameMatches.length > 0) {
    const ids = new Set(nameMatches.map((m) => m.id));
    filtered = filtered.filter((c) => ids.has(c.id));
  }
  if (statusFilters.has("expiring3d")) filtered = filtered.filter((c) => c.isExpiring3d);
  else if (statusFilters.has("expiringSoon")) filtered = filtered.filter((c) => c.isExpiringSoon);
  if (statusFilters.has("expired")) filtered = filtered.filter((c) => c.subscriptionStatus === "expired");
  if (statusFilters.has("pending_payment")) filtered = filtered.filter((c) => c.subscriptionStatus === "pending_payment");
  if (statusFilters.has("active")) filtered = filtered.filter((c) => c.subscriptionStatus === "active");
  if (statusFilters.has("emailUnverified")) filtered = filtered.filter((c) => c.isEmailVerified === false);
  if (statusFilters.has("profileUnverified")) filtered = filtered.filter((c) => c.isVerified === false);
  if (asksPriceReview) filtered = filtered.filter((c) => c.priceReviewSuggested === true);
  if (asksCustomPrice) filtered = filtered.filter((c) => c.hasCustomPrice === true);
  if (priceMin !== null) filtered = filtered.filter((c) => Number(c.nextPayableAmount || 0) >= priceMin);
  if (priceMax !== null) filtered = filtered.filter((c) => Number(c.nextPayableAmount || 0) <= priceMax);
  if (priceEquals !== null) {
    filtered = filtered.filter(
      (c) =>
        Number(c.nextPayableAmount) === priceEquals ||
        Number(c.suggestedNextPrice) === priceEquals
    );
  }
  if (asksZeroDeals) filtered = filtered.filter((c) => Number(c.reviewDealsCount || 0) === 0);
  if (asksZeroActivity) {
    filtered = filtered.filter(
      (c) => Number(c.approachesCount || 0) === 0 && Number(c.reviewsCount || 0) === 0 && Number(c.reviewDealsCount || 0) === 0
    );
  }
  if (asksZeroApproaches) filtered = filtered.filter((c) => Number(c.approachesCount || 0) === 0);
  if (asksZeroReviews) filtered = filtered.filter((c) => Number(c.reviewsCount || 0) === 0);
  if (asksHasDeals) filtered = filtered.filter((c) => Number(c.reviewDealsCount || 0) > 0);
  if (asksMaxNotif) filtered = filtered.filter((c) => Number(c.renewalNotifCount || 0) >= 3);
  if (minRating !== null) filtered = filtered.filter((c) => Number(c.avgRating || 0) >= minRating);
  if (minFollowers !== null) filtered = filtered.filter((c) => Number(c.maxFollowers || 0) >= minFollowers);
  if (maxFollowers !== null) filtered = filtered.filter((c) => Number(c.maxFollowers || 0) <= maxFollowers);
  if (city) {
    filtered = filtered.filter(
      (c) =>
        String(c.city || "").toLowerCase() === city ||
        (c.serviceableCities || []).some((sc) => String(sc).toLowerCase() === city)
    );
  }
  if (useNiches.length > 0) {
    filtered = filtered.filter((c) => {
      const cNiches = (c.niches || []).map((n) => String(n).toLowerCase());
      const bio = String(c.bio || "").toLowerCase();
      return useNiches.some((reqNiche) => {
        const syns = NICHE_SYNONYMS[reqNiche] || [reqNiche];
        return cNiches.some((cn) => cn === reqNiche || cn.includes(reqNiche) || syns.some((s) => cn.includes(s))) || syns.some((s) => bio.includes(s));
      });
    });
  }

  // Zero-match response (honest, never dumps unrelated creators)
  if (hasCreatorFilter && filtered.length === 0) {
    const bits = [];
    if (statusFilters.size > 0) bits.push([...statusFilters].join(", ").replace("pending_payment", "pending payment"));
    if (asksPriceReview) bits.push("price review suggested");
    if (asksCustomPrice) bits.push("custom-priced");
    if (priceEquals !== null) bits.push(formatINR(priceEquals));
    if (useNiches.length > 0) bits.push(useNiches.map(titleCase).join(", "));
    if (city) bits.push(`city: ${titleCase(city)}`);
    return {
      answer: `No matching records were found in the store for **${bits.join(" · ") || query}**. Try broadening the filter or ask for a platform overview.`,
      matchedItems: [],
      sourceKeys: [],
    };
  }

  // Broad non-filtered admin query -> concise snapshot overview (never a dead-end)
  if (!hasCreatorFilter) {
    const hits = matchBestPolicies(qClean, policies);
    if (hits.length > 0 && /\b(rule|rules|cron|sweep|pricing|override|score|formula|log|review)\b/.test(qClean)) {
      return {
        answer: formatPolicyBullets(hits),
        matchedItems: [],
        sourceKeys: hits.map((h) => h.chunkKey).filter(Boolean),
      };
    }
    return {
      answer: [
        `**Platform Snapshot (${overview.monthKey || "current month"})**`,
        "",
        `- **Creators:** ${overview.totalCreators || creators.length} total (${overview.activeCount || 0} active · ${overview.expiredCount || 0} expired · ${overview.pendingPaymentCount || 0} pending)`,
        `- **Revenue:** ${formatINR(overview.monthlyRevenue)} this month · ${formatINR(overview.allTimeRevenue)} all-time`,
        `- **Activity:** ${overview.totalApproachesThisMonth || 0} approaches · ${overview.totalReviewDealsThisMonth || 0} review-confirmed deals (${overview.totalReviewsThisMonth || 0} reviews)`,
        `- **Try asking:** *"expired creators"*, *"who qualifies for a price hike?"*, *"custom fee creators"*, *"revenue this month"*, or *"creators in Surat"*.`,
      ].join("\n"),
      matchedItems: [],
      sourceKeys: ["admin_revenue:status_breakdown"],
    };
  }

  // Sort results meaningfully
  filtered.sort((a, b) => {
    if (statusFilters.has("expired")) return (b.daysOverdue || 0) - (a.daysOverdue || 0);
    if (statusFilters.has("expiringSoon")) return (a.daysRemaining || 999) - (b.daysRemaining || 999);
    if (asksCustomPrice || asksPriceReview || priceEquals !== null) return (b.nextPayableAmount || 0) - (a.nextPayableAmount || 0) || (b.successScore || 0) - (a.successScore || 0);
    if (asksLow) return (a.successScore || 0) - (b.successScore || 0);
    return (b.successScore || 0) - (a.successScore || 0) || (b.reviewDealsCount || 0) - (a.reviewDealsCount || 0) || (b.maxFollowers || 0) - (a.maxFollowers || 0);
  });

  if (filtered.length === 1) {
    const c = filtered[0];
    const expiryInfo = c.subscriptionExpiresAt
      ? `${formatDate(c.subscriptionExpiresAt)}${c.subscriptionStatus === "expired" && c.daysOverdue > 0 ? ` (**${c.daysOverdue}d overdue**)` : c.daysRemaining > 0 ? ` (${c.daysRemaining}d left)` : ""}`
      : "Not activated yet";
    return {
      answer: [
        `**${c.displayName} — Admin Summary**`,
        "",
        `- **Email:** ${c.email || "—"} (${c.isEmailVerified ? "Verified" : "Unverified"})`,
        `- **Location & Niches:** ${titleCase(c.city || "—")} · ${(c.niches || []).map(titleCase).join(", ") || "—"} · ${formatCompactReach(c.maxFollowers)} followers`,
        `- **Status:** **${statusLabel(c.subscriptionStatus)}** · Profile Verified: ${c.isVerified ? "Yes" : "No"}`,
        `- **Expiry:** ${expiryInfo} · Reminders: ${c.renewalNotifCount || 0}/3`,
        `- **Next Renewal Fee:** **${formatINR(c.nextPayableAmount)}**${c.hasCustomPrice ? ` (Custom${c.customPriceReason ? `: ${c.customPriceReason}` : ""})` : " (Default)"}`,
        `- **This Month:** ${c.approachesCount || 0} approaches · **${c.reviewDealsCount || 0} review deals** (${c.reviewsCount || 0} reviews) · ${c.avgRating > 0 ? `${Number(c.avgRating).toFixed(1)}★` : "No ratings"} · Score **${c.successScore || 0}/100**`,
        `- **Price Review:** ${c.priceReviewSuggested ? `Suggested **${formatINR(c.suggestedNextPrice)}**` : "Not suggested"}`,
        "",
        `> **Next Step:** Open **Creator Logs** to inspect full history or adjust custom pricing.`,
      ].join("\n"),
      matchedItems: filtered,
      sourceKeys: [`admin_hidden_log:${c.id}`],
    };
  }

  const labelBits = [];
  if (statusFilters.has("expiring3d")) labelBits.push("expiring ≤3d");
  else if (statusFilters.has("expiringSoon")) labelBits.push("expiring ≤7d");
  if (statusFilters.has("expired")) labelBits.push("expired / overdue");
  if (statusFilters.has("pending_payment")) labelBits.push("pending payment");
  if (statusFilters.has("active")) labelBits.push("active");
  if (statusFilters.has("emailUnverified")) labelBits.push("email unverified");
  else if (statusFilters.has("profileUnverified")) labelBits.push("profile unverified");
  if (asksCustomPrice) labelBits.push("custom-priced");
  if (asksPriceReview) labelBits.push("price review suggested");
  if (priceEquals !== null) labelBits.push(formatINR(priceEquals));
  if (asksZeroDeals) labelBits.push("zero review deals");
  if (asksZeroActivity) labelBits.push("zero activity");
  if (asksMaxNotif) labelBits.push("3/3 reminders sent");
  if (minRating !== null) labelBits.push(`${minRating}★+`);
  if (useNiches.length > 0) labelBits.push(useNiches.map(titleCase).join(", "));
  if (city) labelBits.push(`in ${titleCase(city)}`);

  const slice = filtered.slice(0, 25);
  const countWord = /\b(how\s+many|count)\b/.test(qClean)
    ? `**There are ${filtered.length} matching creators`
    : `**Found ${filtered.length} matching creator${filtered.length === 1 ? "" : "s"}`;

  let table = "";
  if (statusFilters.has("expired")) {
    table = [
      "| Creator | Email | Status | Overdue | Renewal Fee | Reminders |",
      "| :--- | :--- | :--- | ---: | ---: | :---: |",
      ...slice.map((c) => `| ${c.displayName} | ${c.email || "—"} | ${statusLabel(c.subscriptionStatus)} | ${c.daysOverdue > 0 ? `${c.daysOverdue}d` : "—"} | **${formatINR(c.nextPayableAmount)}** | ${c.renewalNotifCount || 0}/3 |`),
    ].join("\n");
  } else if (statusFilters.has("expiringSoon")) {
    table = [
      "| Creator | Email | Status | Days Left | Expires | Renewal Fee | Reminders |",
      "| :--- | :--- | :--- | ---: | :--- | ---: | :---: |",
      ...slice.map((c) => `| ${c.displayName} | ${c.email || "—"} | ${statusLabel(c.subscriptionStatus)} | ${c.daysRemaining > 0 ? `${c.daysRemaining}d` : "0d"} | ${formatDate(c.subscriptionExpiresAt)} | **${formatINR(c.nextPayableAmount)}** | ${c.renewalNotifCount || 0}/3 |`),
    ].join("\n");
  } else if (statusFilters.has("emailUnverified") || statusFilters.has("profileUnverified")) {
    table = [
      "| Creator | Email | Email Verified | Profile Verified | Status | City |",
      "| :--- | :--- | :---: | :---: | :--- | :--- |",
      ...slice.map((c) => `| ${c.displayName} | ${c.email || "—"} | ${c.isEmailVerified ? "Yes" : "No"} | ${c.isVerified ? "Yes" : "No"} | ${statusLabel(c.subscriptionStatus)} | ${titleCase(c.city || "—")} |`),
    ].join("\n");
  } else if (asksCustomPrice || asksPriceReview || priceEquals !== null) {
    table = [
      "| Creator | Status | Next Price | Pricing Type | Suggested / Reason | Score |",
      "| :--- | :--- | ---: | :--- | :--- | ---: |",
      ...slice.map((c) => {
        const type = c.hasCustomPrice ? "Custom" : "Default";
        const detail = c.hasCustomPrice
          ? c.customPriceReason || "Admin override"
          : c.priceReviewSuggested
            ? `Suggested ${formatINR(c.suggestedNextPrice)}`
            : "—";
        return `| ${c.displayName} | ${statusLabel(c.subscriptionStatus)} | **${formatINR(c.nextPayableAmount)}** | ${type} | ${detail} | ${c.successScore || 0}/100 |`;
      }),
    ].join("\n");
  } else {
    table = [
      "| Creator | Status | Approaches | Review Deals | Rating | Score | Next Price |",
      "| :--- | :--- | ---: | ---: | :---: | ---: | ---: |",
      ...slice.map((c) => `| ${c.displayName} | ${statusLabel(c.subscriptionStatus)} | ${c.approachesCount || 0} | ${c.reviewDealsCount || 0} | ${c.avgRating > 0 ? `${Number(c.avgRating).toFixed(1)}★ (${c.reviewsCount || 0})` : "—"} | ${c.successScore || 0}/100 | **${formatINR(c.nextPayableAmount)}** |`),
    ].join("\n");
  }

  return {
    answer: `${countWord}${labelBits.length ? ` (${labelBits.join(" · ")})` : ""}.**\n\n${table}\n\n> **Next Step:** Open **Creator Logs** to inspect full monthly history or adjust custom pricing.`,
    matchedItems: slice,
    sourceKeys: slice.map((c) => `admin_hidden_log:${c.id}`),
  };
}

/**
 * Local zero-API role-aware synthesizer hosted inside the dedicated `ai` service.
 * Honors AGENTS.md Hard Product Invariant #1 (zero paid LLM calls in v1).
 */
export async function synthesizeRoleScopedResponse({
  query,
  role = "business",
  history = [],
  contextData = {},
  contextChunks = [],
}) {
  const start = performance.now();
  const safeRole = String(role || "business").toLowerCase();

  // Pre-retrieval strict role-aware domain & safety guard (reusing intentGuard.js)
  const knownCreatorTerms = Array.isArray(contextData?.creators)
    ? contextData.creators.flatMap((c) => [c.displayName, c.email].filter(Boolean))
    : contextData?.profile?.displayName
      ? [contextData.profile.displayName]
      : [];

  const guard = evaluateRoleDomainGuard(query, {
    role: safeRole,
    knownCreatorTerms,
    hasHistory: Array.isArray(history) && history.length > 0,
  });

  if (!guard.allowed) {
    const latencyMs = Number((performance.now() - start).toFixed(2));
    return {
      answer: guard.safeMessage,
      provider: "ai-service-intent-guard",
      usedFallback: false,
      guardrailCategory: guard.guardrailCategory,
      matchedCount: 0,
      sourceKeys: [],
      latencyMs,
    };
  }

  let result;
  if (safeRole === "admin") {
    result = await synthesizeAdmin({ query, history, contextData, contextChunks });
  } else if (safeRole === "influencer") {
    result = await synthesizeInfluencer({ query, history, contextData, contextChunks });
  } else {
    result = await synthesizeBusiness({ query, history, contextData, contextChunks });
  }

  const latencyMs = Number((performance.now() - start).toFixed(2));
  const provider = isModelLoaded()
    ? "ai-service-onnx-synthesizer"
    : "ai-service-local-synthesizer";

  return {
    answer: result.answer,
    provider,
    usedFallback: false,
    guardrailCategory: "ON_TOPIC",
    matchedCount: Array.isArray(result.matchedItems) ? result.matchedItems.length : 0,
    ...(safeRole === "business" || safeRole === "user"
      ? {
          matchedCreatorIds: Array.isArray(result.matchedCreatorIds)
            ? result.matchedCreatorIds
            : [],
        }
      : {}),
    sourceKeys: Array.isArray(result.sourceKeys) ? result.sourceKeys : [],
    latencyMs,
  };
}

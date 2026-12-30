import crypto from "node:crypto";

const VECTOR_DIM = 192;

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "are", "was", "were",
  "have", "has", "had", "not", "but", "what", "which", "who", "how", "when",
  "where", "why", "all", "any", "can", "will", "just", "more", "than", "then",
  "into", "your", "our", "their", "them", "they", "you", "about", "been",
  "does", "did", "done", "got", "get", "me", "my", "mine", "his", "her",
  "she", "him", "its", "it", "is", "am", "be", "being", "to", "of", "in",
  "on", "at", "by", "as", "an", "or", "if", "so", "do", "up", "out", "we",
  "us", "please", "pls", "tell", "give", "show", "can", "could", "would",
  "should", "there", "here", "these", "those", "very", "much", "many", "also",
  "like", "want", "need", "know", "check", "see", "some", "ones", "one",
]);

/**
 * Domain Concept / Synonym Expansion Map (zero paid API calls — AGENTS.md Invariant #1).
 * Maps casual wording, abbreviations, and synonyms onto canonical concept tags so
 * natural-language Admin, Creator, and Business queries match the intended records.
 */
export const DOMAIN_CONCEPTS = {
  sub_active: [
    "active", "activated", "live", "running", "subscribed", "subscriber",
    "unexpired", "healthy", "valid", "current plan", "enabled", "online",
  ],
  sub_expired: [
    "expired", "expire", "expiry", "deactivated", "deactivate", "deactivation",
    "lapsed", "lapse", "inactive", "ended", "end", "overdue", "paused", "pause",
    "churned", "churn", "stopped", "terminated", "suspended", "frozen",
    "hidden", "dropped", "out of date", "not active", "plan over", "expired plan",
  ],
  sub_pending: [
    "pending", "pending payment", "unpaid", "awaiting", "awaiting payment",
    "not activated", "not paid", "never paid", "incomplete", "waiting payment",
    "checkout pending", "draft", "no payment",
  ],
  sub_expiring_soon: [
    "expiring soon", "due soon", "ending soon", "about to expire",
    "almost expired", "renew soon", "renewal due", "upcoming expiry",
    "within 7 days", "next 7 days", "7d", "7 days", "seven days",
    "within 3 days", "next 3 days", "3d", "3 days", "three days",
    "this week", "next week", "days remaining", "days left", "running out",
    "expiring",
  ],
  verification_verified: [
    "verified", "badge", "blue tick", "green tick", "approved", "listed",
    "public", "visible", "searchable", "discoverable",
  ],
  verification_unverified: [
    "unverified", "not verified", "no badge", "email unverified", "unverified email",
    "email not verified", "unconfirmed email", "pending verification", "not confirmed",
    "email pending", "unverified account",
  ],
  pricing_revenue: [
    "revenue", "income", "earning", "earnings", "collection", "collected",
    "sales", "turnover", "mrr", "arr", "money", "earned", "cash", "finance",
    "financial", "subscription revenue", "total revenue", "profit", "received",
    "paid renewals", "billing snapshot", "platform revenue",
  ],
  pricing_fee: [
    "price", "pricing", "fee", "fees", "cost", "rate", "rates", "charge", "charged",
    "tariff", "amount", "monthly", "plan", "base", "global", "default", "standard",
    "payable", "next cycle", "renewal amount", "inr", "rupees", "rs", "999",
    "1499", "1999", "bill", "billing",
  ],
  pricing_custom: [
    "custom", "custom price", "custom fee", "override", "overridden", "special price",
    "special fee", "adjusted", "manual price", "assigned price", "personalized",
    "discount", "discounted", "cheaper", "reduced", "non default",
  ],
  pricing_review: [
    "price review", "pricing review", "review suggested", "hike", "hiked",
    "price hike", "hike suggested", "raise price", "increase price", "bump price",
    "upgrade price", "price suggestion", "suggested price", "recommended price",
    "charge more", "eligible for hike", "qualifies for hike", "worth more",
    "should hike", "higher price", "price update", "raised", "increased",
  ],
  perf_deals: [
    "deal", "deals", "conversion", "conversions", "booking", "bookings",
    "collaboration", "collaborations", "collab", "collabs", "closed",
    "completed", "campaign", "campaigns", "review deal", "review deals",
    "confirmed deal", "confirmed deals", "effective deal",
  ],
  perf_reviews: [
    "review", "reviews", "rating", "ratings", "star", "stars", "feedback",
    "testimonial", "testimonials", "comment", "comments", "satisfaction",
    "avg rating", "average rating", "quality",
  ],
  perf_approaches: [
    "approach", "approaches", "lead", "leads", "inquiry", "inquiries",
    "enquiry", "enquiries", "outreach", "request", "requests", "inbound",
    "contacted", "reached out", "interest",
  ],
  perf_top: [
    "top", "best", "highest", "strong", "strongest", "star", "leading",
    "leader", "leaders", "great", "excellent", "top performing", "performer",
    "performers", "popular", "superstar", "winner", "most deals", "high score",
    "best rated",
  ],
  perf_low: [
    "low", "lowest", "worst", "weak", "weakest", "poor", "underperform",
    "underperforming", "struggling", "bad", "zero", "zero deals", "no deals",
    "no activity", "zero activity", "idle", "quiet", "cold", "no reviews",
    "zero reviews", "no approaches", "zero approaches", "slow", "without deals",
  ],
  account_creator: [
    "creator", "creators", "influencer", "influencers", "talent", "profile",
    "profiles", "account", "accounts", "member", "members", "blogger",
    "vlogger", "youtuber", "instagrammer", "artist", "content creator",
  ],
  account_notify: [
    "notification", "notifications", "notice", "notices", "reminder", "reminders",
    "alert", "alerts", "cron", "sweep", "emailed", "max notified", "3/3",
    "reminder cap", "capped", "sent count", "stages",
  ],
  account_tx: [
    "transaction", "transactions", "tx", "payment", "payments", "receipt",
    "invoice", "gateway", "razorpay", "paid", "failed", "failure", "retry",
    "renewal", "renewals", "order", "orders",
  ],
  entity_location: [
    "city", "cities", "location", "place", "area", "region", "state",
    "based", "serving", "serviceable", "near", "local", "town",
  ],
  entity_niche: [
    "niche", "niches", "category", "categories", "industry", "genre",
    "segment", "topic", "vertical", "field",
  ],
  mode_count: [
    "count", "total", "how many", "number of", "sum", "breakdown", "stats",
    "statistics", "overview", "summary", "snapshot", "metric", "metrics", "kpi",
    "report",
  ],
  mode_list: [
    "list", "show", "display", "fetch", "find", "search", "who", "which",
    "whom", "whose", "view", "every", "lookup", "everyone",
  ],
  policy_rules: [
    "rule", "rules", "policy", "policies", "how does", "how do", "how can",
    "explain", "guide", "faq", "docs", "documentation", "formula", "calculation",
    "threshold", "logic", "workflow", "how it works",
  ],
};

function fnv1aHash(str) {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Lightweight, consistent English stemmer for domain terms (plurals, -ed, -ing, -ies).
 */
export function stemToken(raw) {
  let w = String(raw || "").toLowerCase().trim();
  if (w.length <= 3 || /^\d+$/.test(w)) return w;

  if (w.endsWith("ies") && w.length > 4) {
    return `${w.slice(0, -3)}y`;
  }
  if (w.endsWith("ing") && w.length > 5) {
    let base = w.slice(0, -3);
    if (base.length >= 3 && base[base.length - 1] === base[base.length - 2]) {
      base = base.slice(0, -1);
    }
    return base;
  }
  if (w.endsWith("ed") && w.length > 4) {
    let base = w.slice(0, -2);
    if (base.endsWith("i") && base.length > 3) {
      return `${base.slice(0, -1)}y`;
    }
    if (base.length >= 3 && base[base.length - 1] === base[base.length - 2]) {
      base = base.slice(0, -1);
    }
    return base;
  }
  if (w.endsWith("es") && w.length > 4 && /(ch|sh|x|z|s|o)es$/.test(w)) {
    return w.slice(0, -2);
  }
  if (w.endsWith("s") && !w.endsWith("ss") && w.length > 3) {
    return w.slice(0, -1);
  }
  return w;
}

/**
 * Bounded Damerau-Levenshtein edit distance for fast typo & transposition matching
 * (e.g. "suart" <-> "surat" has distance 1).
 */
function editDistance(a, b, maxDist = 2) {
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
      if (
        i > 1 &&
        j > 1 &&
        a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1]
      ) {
        val = Math.min(val, dp[i - 2][j - 2] + 1);
      }
      dp[i][j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
  }
  return dp[la][lb];
}

/**
 * Returns similarity in [0, 1] between two tokens (exact, stem, prefix, or typo distance).
 */
export function fuzzyTokenMatch(a, b) {
  if (!a || !b) return 0;
  const ta = String(a).toLowerCase();
  const tb = String(b).toLowerCase();
  if (ta === tb) return 1.0;

  const sa = stemToken(ta);
  const sb = stemToken(tb);
  if (sa === sb && sa.length >= 2) return 0.96;

  // Avoid fuzzy false positives on short tokens or pure numbers
  if (ta.length < 4 || tb.length < 4 || /^\d+$/.test(ta) || /^\d+$/.test(tb)) {
    return 0;
  }

  // Prefix similarity (e.g. "expir" ~ "expired", "inact" ~ "inactive")
  const minLen = Math.min(ta.length, tb.length);
  const maxLen = Math.max(ta.length, tb.length);
  if (minLen >= 4 && (ta.startsWith(tb) || tb.startsWith(ta))) {
    const ratio = minLen / maxLen;
    if (ratio >= 0.65) return 0.8;
  }

  const allowedDist = maxLen >= 7 ? 2 : 1;
  const dist = editDistance(ta, tb, allowedDist);
  if (dist <= allowedDist) {
    return Number((1 - dist / Math.max(maxLen, 1)).toFixed(3));
  }

  const sDist = editDistance(sa, sb, Math.min(allowedDist, 2));
  if (sDist <= allowedDist && Math.min(sa.length, sb.length) >= 4) {
    return Number((0.92 - sDist / Math.max(sa.length, sb.length, 1)).toFixed(3));
  }

  return 0;
}

// Precompute stemmed vocabulary for concept expansion (fast O(1) lookup + typo fallback)
const SINGLE_WORD_CONCEPT_INDEX = new Map();
const MULTI_WORD_CONCEPTS = [];
const CONCEPT_VOCAB_LIST = [];

for (const [concept, phrases] of Object.entries(DOMAIN_CONCEPTS)) {
  for (const phrase of phrases) {
    const clean = phrase.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
    if (!clean) continue;
    if (clean.includes(" ")) {
      MULTI_WORD_CONCEPTS.push({ concept, phrase: clean });
    } else {
      const stemmed = stemToken(clean);
      for (const key of [clean, stemmed]) {
        if (!SINGLE_WORD_CONCEPT_INDEX.has(key)) {
          SINGLE_WORD_CONCEPT_INDEX.set(key, new Set());
        }
        SINGLE_WORD_CONCEPT_INDEX.get(key).add(concept);
      }
      if (clean.length >= 5) {
        CONCEPT_VOCAB_LIST.push({ word: clean, concept });
      }
    }
  }
}

export function normalizeText(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/₹/g, " inr ")
    .replace(/[\u2013\u2014\-_/.,:;!?()[\]{}"'`]+/g, " ")
    .replace(/[^a-z0-9\s@]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeAndTokenize(text) {
  const normalized = normalizeText(text);
  if (!normalized) {
    return { normalized: "", tokens: [], stems: [], concepts: [] };
  }

  const rawTokens = normalized.split(" ").filter(Boolean);
  const tokens = [];
  const stems = [];

  for (const t of rawTokens) {
    const cleaned = t.replace(/^@+|@+$/g, "");
    if (!cleaned) continue;
    if (cleaned.length < 2 && !/^\d$/.test(cleaned)) continue;
    if (STOP_WORDS.has(cleaned)) continue;
    tokens.push(cleaned);
    stems.push(stemToken(cleaned));
  }

  const concepts = expandConcepts(tokens, normalized);
  return { normalized, tokens, stems, concepts };
}

/**
 * Expands raw/stemmed tokens and multi-word phrases into canonical domain concept tags.
 * Supports exact, stemmed, and typo-tolerant matching (e.g., "expird", "influncers").
 */
export function expandConcepts(tokensInput = [], normalizedText = "") {
  const tokens = Array.isArray(tokensInput) ? tokensInput : [];
  const text =
    normalizedText ||
    tokens
      .join(" ")
      .toLowerCase()
      .trim();
  const conceptSet = new Set();

  // Multi-word phrase matches first (high precision)
  if (text) {
    const padded = ` ${text} `;
    for (const entry of MULTI_WORD_CONCEPTS) {
      if (padded.includes(` ${entry.phrase} `)) {
        conceptSet.add(entry.concept);
      }
    }
  }

  // Single-word exact & stemmed matches, plus light fuzzy match for typos
  for (const token of tokens) {
    if (token === "not") continue;
    const stemmed = stemToken(token);
    const direct = SINGLE_WORD_CONCEPT_INDEX.get(token);
    const byStem = SINGLE_WORD_CONCEPT_INDEX.get(stemmed);
    if (direct || byStem) {
      if (direct) for (const c of direct) conceptSet.add(c);
      if (byStem) for (const c of byStem) conceptSet.add(c);
      continue;
    }

    if (token.length >= 5 && !/^\d+$/.test(token)) {
      let bestSim = 0;
      let bestConcept = null;
      for (const vocab of CONCEPT_VOCAB_LIST) {
        if (Math.abs(vocab.word.length - token.length) > 2) continue;
        const sim = fuzzyTokenMatch(token, vocab.word);
        if (sim >= 0.78 && sim > bestSim) {
          bestSim = sim;
          bestConcept = vocab.concept;
        }
      }
      if (bestConcept) conceptSet.add(bestConcept);
    }
  }

  // Guard: "expired" and "expiring" share stem "expir" — don't tag sub_expiring_soon on past-tense expired queries
  if (
    /\b(expired|expird|overdue|deactivat\w*|lapsed|ended)\b/.test(text) &&
    !/\b(expiring|soon|due|within\s+\d+|next\s+\d+|days?\s+(?:left|remaining)|3\s*d|7\s*d|this\s+week)\b/.test(
      text
    )
  ) {
    conceptSet.delete("sub_expiring_soon");
  }

  // Guard: "price hike" / "qualifies for a hike" belongs to pricing_review, not pricing_custom
  if (
    /\b(hike|qualif\w*|eligibl\w*|raise|increase|bump|suggest\w*|recommend\w*)\b/.test(text) &&
    !/\b(custom|override|overridden|manual|special|assigned|discount\w*)\b/.test(text)
  ) {
    conceptSet.delete("pricing_custom");
  }

  // Guard against "inactive" / "not active" / "deactivated" or "who live in <city>" falsely tagging sub_active
  if (
    (/\b(not\s+active|inactive|deactivated|deactivate|unexpired\s*no)\b/.test(text) &&
      !/\b(only\s+active|vs\s+active|and\s+active|compare\s+active)\b/.test(text)) ||
    (/\blive\s+(?:in|at|near|from|around)\b/.test(text) &&
      !/\b(active|running|subscribed|unexpired)\b/.test(text))
  ) {
    conceptSet.delete("sub_active");
  }
  // Guard against "not verified" / "unverified" falsely tagging verification_verified
  if (
    /\b(unverified|not\s+verified|no\s+badge|unconfirmed)\b/.test(text) &&
    !/\b(and\s+verified|vs\s+verified)\b/.test(text)
  ) {
    conceptSet.delete("verification_verified");
  }

  return [...conceptSet];
}

export function extractKeywords(text, maxKeywords = 40) {
  const { tokens, stems, concepts } = normalizeAndTokenize(text);
  const freq = new Map();

  for (const t of tokens) {
    freq.set(t, (freq.get(t) || 0) + 2);
  }
  for (const s of stems) {
    if (s.length >= 2) {
      freq.set(s, (freq.get(s) || 0) + 1);
    }
  }
  for (const c of concepts) {
    freq.set(`c_${c}`, (freq.get(`c_${c}`) || 0) + 3);
  }

  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxKeywords)
    .map(([word]) => word);
}

/**
 * Zero-cost deterministic local 192-dim normalized TF + stem + concept + trigram vector.
 * Strictly honors AGENTS.md Hard Invariant #1 (zero paid LLM/embedding calls in v1).
 */
export function embedTextLocal(text) {
  const vec = new Float64Array(VECTOR_DIM);
  const { tokens, stems, concepts } = normalizeAndTokenize(text);

  if (tokens.length === 0 && concepts.length === 0) {
    return Array.from(vec);
  }

  for (const token of tokens) {
    const idx = fnv1aHash(`tok:${token}`) % VECTOR_DIM;
    const sign = (fnv1aHash(`sgn:${token}`) & 1) === 0 ? 1 : -1;
    vec[idx] += sign * 1.6;

    // Character trigrams capture partial & misspelled matches ("expird" ~ "expired")
    const padded = `#${token}#`;
    for (let i = 0; i <= padded.length - 3; i += 1) {
      const tri = padded.slice(i, i + 3);
      const tIdx = fnv1aHash(`tri:${tri}`) % VECTOR_DIM;
      const tSign = (fnv1aHash(`ts:${tri}`) & 1) === 0 ? 1 : -1;
      vec[tIdx] += tSign * 0.45;
    }
  }

  for (const stem of stems) {
    const sIdx = fnv1aHash(`stm:${stem}`) % VECTOR_DIM;
    const sSign = (fnv1aHash(`ssg:${stem}`) & 1) === 0 ? 1 : -1;
    vec[sIdx] += sSign * 2.0;
  }

  // Concept tags bridge synonyms cleanly in vector space
  for (const concept of concepts) {
    const cIdx = fnv1aHash(`con:${concept}`) % VECTOR_DIM;
    const cSign = (fnv1aHash(`csg:${concept}`) & 1) === 0 ? 1 : -1;
    vec[cIdx] += cSign * 2.8;
  }

  let normSq = 0;
  for (let i = 0; i < VECTOR_DIM; i += 1) {
    normSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(normSq);
  if (norm > 0) {
    for (let i = 0; i < VECTOR_DIM; i += 1) {
      vec[i] = Number((vec[i] / norm).toFixed(6));
    }
  }

  return Array.from(vec);
}

/**
 * Hybrid Concept-Expanded BM25 + Fuzzy Overlap Scorer.
 * Returns normalized relevance score in [0, 1].
 */
export function computeBm25ConceptScore({
  queryInfo,
  docTokens = [],
  docStems = [],
  docConcepts = [],
  docRawText = "",
  docFreqMap = new Map(),
  avgDocLen = 60,
  totalDocs = 1,
}) {
  const qStems = queryInfo?.stems || [];
  const qConcepts = queryInfo?.concepts || [];
  if (qStems.length === 0 && qConcepts.length === 0) return 0;

  const k1 = 1.2;
  const b = 0.75;
  const dl = Math.max(1, docStems.length);
  const safeAvgDl = Math.max(10, avgDocLen);
  const safeN = Math.max(1, totalDocs);

  const stemTf = new Map();
  for (const s of docStems) {
    stemTf.set(s, (stemTf.get(s) || 0) + 1);
  }
  const docConceptSet = new Set(docConcepts);
  const docHay = String(docRawText || "").toLowerCase();

  let rawScore = 0;
  let maxPossible = 0;
  const seenQueryStems = new Set();

  for (const qStem of qStems) {
    if (seenQueryStems.has(qStem)) continue;
    seenQueryStems.add(qStem);

    const df = docFreqMap.get(qStem) || 0;
    const idf = Math.log(1 + (safeN - df + 0.5) / (df + 0.5));
    const tf = stemTf.get(qStem) || 0;

    maxPossible += idf * (k1 + 1);

    if (tf > 0) {
      rawScore += idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (dl / safeAvgDl))));
      continue;
    }

    if (qStem.length >= 3 && docHay.includes(qStem)) {
      rawScore += idf * 0.65;
      continue;
    }

    // Typo-tolerant fallback against doc tokens (e.g. "suart" -> "surat", "priy" -> "priya")
    if (qStem.length >= 4 && !/^\d+$/.test(qStem)) {
      let bestSim = 0;
      for (const dt of docTokens) {
        if (dt.length < 4 || Math.abs(dt.length - qStem.length) > 2) continue;
        const sim = fuzzyTokenMatch(qStem, dt);
        if (sim > bestSim) bestSim = sim;
        if (bestSim >= 0.9) break;
      }
      if (bestSim >= 0.72) {
        rawScore += idf * bestSim * 0.75;
      }
    }
  }

  // Concept overlap gives strong synonym recall
  let conceptHits = 0;
  for (const qc of qConcepts) {
    if (docConceptSet.has(qc)) conceptHits += 1;
  }
  const conceptRatio = qConcepts.length > 0 ? conceptHits / qConcepts.length : 0;

  const bm25Norm = maxPossible > 0 ? Math.min(1, rawScore / maxPossible) : 0;
  const combined =
    qConcepts.length > 0 && seenQueryStems.size > 0
      ? bm25Norm * 0.62 + conceptRatio * 0.38
      : qConcepts.length > 0
        ? conceptRatio
        : bm25Norm;

  return Number(Math.min(1, Math.max(0, combined)).toFixed(4));
}

export function cosineSimilarity(vecA, vecB) {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length === 0 || vecB.length === 0) {
    return 0;
  }
  const len = Math.min(vecA.length, vecB.length);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i += 1) {
    const a = Number(vecA[i]) || 0;
    const b = Number(vecB[i]) || 0;
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

export function computeContentHash(content) {
  return crypto
    .createHash("sha256")
    .update(String(content || ""))
    .digest("hex");
}

export async function embedText(text) {
  return embedTextLocal(text);
}

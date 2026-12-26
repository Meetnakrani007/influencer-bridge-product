import Faq from "../config/faqModel.js";
import { redisConnection } from "../config/redis.js";

export const FAQ_CACHE_KEY = "ai:faqs:active:v1";
const FAQ_CACHE_TTL_SECONDS = 300; // 5 minutes

const STOPWORDS = new Set([
  "a", "an", "the", "is", "are", "was", "were", "be", "been", "being",
  "do", "does", "did", "can", "could", "would", "should", "will", "shall",
  "may", "might", "i", "me", "my", "we", "our", "you", "your", "it", "its",
  "this", "that", "these", "those", "to", "of", "in", "on", "at", "for",
  "from", "with", "about", "as", "by", "or", "and", "if", "so", "how",
  "what", "when", "where", "why", "which", "who", "any", "some", "there",
  "here", "get", "have", "has", "had", "much", "many", "tell", "please",
  "want", "need", "know", "explain", "influencerbridge", "platform",
]);

function normalizeText(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/₹/g, " inr ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function stemToken(token) {
  if (token.length <= 3) return token;
  if (token.endsWith("ies") && token.length > 4) return token.slice(0, -3) + "y";
  if (token.endsWith("sses") && token.length > 5) return token.slice(0, -2);
  if (token.endsWith("ing") && token.length > 5) return token.slice(0, -3);
  if (token.endsWith("ed") && token.length > 4) return token.slice(0, -2);
  if (token.endsWith("es") && token.length > 4 && !token.endsWith("ses")) {
    return token.slice(0, -2);
  }
  if (token.endsWith("s") && !token.endsWith("ss") && token.length > 3) {
    return token.slice(0, -1);
  }
  return token;
}

function extractKeywords(text) {
  const norm = normalizeText(text);
  return Array.from(
    new Set(
      norm
        .split(" ")
        .filter((t) => t.length >= 2 && !STOPWORDS.has(t))
        .map(stemToken)
    )
  );
}

/**
 * Loads active FAQs from Redis cache or MongoDB `faqs` collection.
 */
async function getActiveFaqs() {
  try {
    const cached = await redisConnection.get(FAQ_CACHE_KEY);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {
    // Fall through to MongoDB
  }

  try {
    const faqs = await Faq.find({ isActive: true })
      .sort({ displayOrder: 1, createdAt: 1 })
      .select("category question answer")
      .lean();

    try {
      await redisConnection.set(
        FAQ_CACHE_KEY,
        JSON.stringify(faqs),
        "EX",
        FAQ_CACHE_TTL_SECONDS
      );
    } catch {
      // Non-fatal cache write error
    }

    return faqs;
  } catch {
    return [];
  }
}

/**
 * Handles warm conversational greetings, thanks/closing, and platform help queries.
 * Runs at 0ms AFTER security checks and BEFORE Tier 0 OFF_TOPIC blocking.
 */
export function matchConversationalIntent(englishQuery) {
  const norm = normalizeText(englishQuery);
  if (!norm) return null;

  // Avoid swallowing actual creator search queries that merely start with "hi"
  const hasSearchIntent =
    /\b(find|search|show|looking for|need|chahiye|batao|dikhao|hire|book|under|below|followers|reach|budget|surat|mumbai|delhi|ahmedabad|bengaluru|pune|jaipur|hyderabad|fashion|jewelry|food|tech|fitness|beauty|creator|influencer)\b/.test(
      norm
    );

  // 1. Capabilities / Help / Who are you
  if (
    /^(who are you|what are you|what can you do|how to use|how do i use this|how does this work|how does influencerbridge work|help|help me|support|guide me)$/.test(
      norm
    ) ||
    /\b(what can you do|who are you|how to use (this|bridgebot|influencerbridge))\b/.test(
      norm
    )
  ) {
    return {
      intent: "HELP",
      assistantMessage:
        "I'm BridgeBot, your guide on InfluencerBridge. Tell me your city, niche, budget, or campaign mode in any language to find registered creators—you can also ask about the ₹999 creator listing, free business accounts, direct WhatsApp reachout, or chat safety rules.",
    };
  }

  // 2. Greetings (only when not paired with an actual creator search or question)
  const isTimeGreeting = /^(good morning|gm|suprabhat|good afternoon|good evening|good night)\b/.test(
    norm
  );
  const isShortGreeting = /^(h+i+|h+e+y+|hello+|hlo|hola|namaste|namaskar|kem cho|su chale|how are you|whats up|what s up|sup)(\s+(there|bridgebot|bot|friend|bro|sir|mam|team|everyone))?$/.test(
    norm
  );

  if (!hasSearchIntent && (isShortGreeting || (isTimeGreeting && norm.split(" ").length <= 5))) {
    if (/^good morning|^gm\b|^suprabhat/.test(norm)) {
      return {
        intent: "GREETING",
        assistantMessage:
          "Good morning! I'm BridgeBot. Tell me the city, niche, or budget for your campaign—or ask me anything about how InfluencerBridge works.",
      };
    }
    if (/^good afternoon/.test(norm)) {
      return {
        intent: "GREETING",
        assistantMessage:
          "Good afternoon! I'm BridgeBot. How can I help you find creators or answer questions about InfluencerBridge today?",
      };
    }
    if (/^good evening/.test(norm)) {
      return {
        intent: "GREETING",
        assistantMessage:
          "Good evening! I'm BridgeBot. Tell me what kind of creator you're looking for, or ask any question about the platform.",
      };
    }
    if (/how are you|kem cho|su chale/.test(norm)) {
      return {
        intent: "GREETING",
        assistantMessage:
          "Doing great, thanks for asking! I'm BridgeBot—ready to help you discover creators or answer questions about InfluencerBridge.",
      };
    }
    return {
      intent: "GREETING",
      assistantMessage:
        "Hi there! I'm BridgeBot. How can I help you find creators or answer questions about the platform today?",
    };
  }

  // 3. Thanks / Acknowledgments / Goodbye
  if (
    !hasSearchIntent &&
    /^(thanks|thank you|thankyou|thx|ty|ok|okay|okk|cool|great|awesome|got it|nice|perfect|bye|goodbye|see ya|see you)(\s+(so much|a lot|bridgebot|bot|bro))?$/.test(
      norm
    )
  ) {
    if (/^(bye|goodbye|see ya|see you)/.test(norm)) {
      return {
        intent: "CLOSING",
        assistantMessage:
          "Goodbye! Come back anytime you need to discover creators or have a question about InfluencerBridge.",
      };
    }
    return {
      intent: "THANKS",
      assistantMessage:
        "You're welcome! Let me know whenever you're ready to find creators or have another question.",
    };
  }

  return null;
}

const FAQ_INTENT_HINTS = [
  { regex: /\b(999|cost|price|fee|charge|free|pay|payment|plan|pricing|money|subscription)\b/, categories: ["PAYMENTS_999", "FOR_USERS", "FOR_INFLUENCERS"] },
  { regex: /\b(register|signup|sign up|join|onboard|list my profile|become (an? )?(influencer|creator)|how do i start)\b/, categories: ["FOR_INFLUENCERS", "PAYMENTS_999", "FOR_USERS"] },
  { regex: /\b(refund|cancel|razorpay|invoice|receipt|money back)\b/, categories: ["PAYMENTS_999"] },
  { regex: /\b(whatsapp|direct|contact|call|email|dm|phone|outreach)\b/, categories: ["FOR_USERS", "FOR_INFLUENCERS"] },
  { regex: /\b(safe|safety|abuse|abusive|harass|report|purge|delete|strike|suspend|block|ban|cooldown|24\s*h|spam|follow\s*up|moderated|moderation)\b/, categories: ["CHAT_SAFETY"] },
  { regex: /\b(private|hidden|status|note|bookmark|save|track|accept|unlock|instant chat|after accept)\b/, categories: ["FOR_USERS", "FOR_INFLUENCERS", "CHAT_SAFETY"] },
  { regex: /\b(verify|verified|blue tick|badge|response badge|response time)\b/, categories: ["FOR_INFLUENCERS", "FOR_USERS"] },
  { regex: /\b(business|promoter|brand|hire|user)\b/, categories: ["FOR_USERS"] },
];

const QUESTION_STYLE_REGEX =
  /\b(how|why|what|when|where|can i|is it|is there|do i|does|are there|policy|rule|rules|fee|fees|cost|refund|strike|private|whatsapp|verified|verify|register|registration|sign up|free|999|chat|unlock|cooldown|spam|report|suspend|delete|safe|safety|moderate|moderation|badge)\b/;

/**
 * Matches a platform/support question against live active FAQs from MongoDB.
 * Returns null if the query looks like a creator-discovery search instead of an FAQ.
 */
export async function matchFaqAnswer(englishQuery) {
  const norm = normalizeText(englishQuery);
  if (!norm || norm.length < 4) return null;

  // Don't hijack explicit local creator searches (e.g., "Need fashion influencer in Surat under 15000")
  const looksLikeCreatorSearch =
    /\b(in|near|around|from)\s+[a-z]{3,}\b/.test(norm) &&
    /\b(influencer|creator|blogger|youtuber|vlogger)\b/.test(norm) &&
    !/\b(register|cost|fee|999|refund|strike|policy|safe|private|free|whatsapp|rule|how|why)\b/.test(norm);

  if (looksLikeCreatorSearch) return null;

  const isLikelyFaq =
    QUESTION_STYLE_REGEX.test(norm) ||
    FAQ_INTENT_HINTS.some((h) => h.regex.test(norm));

  if (!isLikelyFaq) return null;

  const faqs = await getActiveFaqs();
  if (!faqs.length) return null;

  const queryKeywords = extractKeywords(norm);
  if (queryKeywords.length === 0) return null;

  // Expand query synonyms for cleaner FAQ recall
  const expandedQuery = new Set(queryKeywords);
  if (expandedQuery.has("999") || expandedQuery.has("cost") || expandedQuery.has("fee") || expandedQuery.has("charge") || expandedQuery.has("pric")) {
    expandedQuery.add("999");
    expandedQuery.add("fee");
    expandedQuery.add("pay");
    expandedQuery.add("payment");
    expandedQuery.add("free");
  }
  if (expandedQuery.has("ban") || expandedQuery.has("suspend") || expandedQuery.has("strike") || expandedQuery.has("abus") || expandedQuery.has("harass")) {
    expandedQuery.add("strike");
    expandedQuery.add("moderat");
    expandedQuery.add("report");
    expandedQuery.add("remov");
    expandedQuery.add("suspend");
  }
  if (expandedQuery.has("whatsapp") || expandedQuery.has("call") || expandedQuery.has("contact")) {
    expandedQuery.add("direct");
    expandedQuery.add("contact");
    expandedQuery.add("whatsapp");
  }
  if (expandedQuery.has("creator") || expandedQuery.has("influenc")) {
    expandedQuery.add("influenc");
    expandedQuery.add("creator");
  }
  if (expandedQuery.has("busines") || expandedQuery.has("brand") || expandedQuery.has("promot") || expandedQuery.has("user")) {
    expandedQuery.add("busines");
    expandedQuery.add("user");
    expandedQuery.add("free");
  }

  let bestFaq = null;
  let bestScore = 0;

  const hintedCategories = new Set(
    FAQ_INTENT_HINTS.filter((h) => h.regex.test(norm)).flatMap((h) => h.categories)
  );

  for (const faq of faqs) {
    const qTokens = extractKeywords(faq.question);
    const aTokens = extractKeywords(faq.answer);
    const qSet = new Set(qTokens);
    const aSet = new Set(aTokens);

    let score = 0;
    let qMatches = 0;
    let aMatches = 0;

    for (const kw of expandedQuery) {
      if (qSet.has(kw)) {
        score += 3;
        qMatches += 1;
      } else if (aSet.has(kw)) {
        score += 1;
        aMatches += 1;
      }
    }

    // Exact substring boost for crisp numbers/phrases like "999", "3 strike", "24 hour", "private status"
    const qNorm = normalizeText(faq.question);
    const aNorm = normalizeText(faq.answer);
    for (const keyPhrase of ["999", "refund", "private status", "whatsapp", "24 hour", "3 strike", "verified", "instant chat"]) {
      if (norm.includes(keyPhrase) && (qNorm.includes(keyPhrase) || aNorm.includes(keyPhrase))) {
        score += 4;
      }
    }

    if (hintedCategories.has(faq.category) && (qMatches > 0 || aMatches > 0)) {
      score += 1.5;
    }

    // Require strong match against question or combined tokens
    const coverage = qTokens.length > 0 ? qMatches / Math.min(qTokens.length, queryKeywords.length) : 0;
    const adjusted = score + coverage * 2;

    if (adjusted > bestScore) {
      bestScore = adjusted;
      bestFaq = faq;
    }
  }

  // Only answer if we have genuine confidence
  if (bestFaq && bestScore >= 4.5) {
    return {
      intent: "FAQ",
      faqId: bestFaq._id,
      assistantMessage: bestFaq.answer,
    };
  }

  // Deterministic grounded fallback for core platform pricing / account questions
  if (
    /\b(free|cost|pay|fee|charge)\b/.test(norm) &&
    /\b(business|businesses|brand|brands|promoter|promoters|user|users|hire|browse)\b/.test(norm)
  ) {
    return {
      intent: "FAQ",
      assistantMessage:
        "Yes! InfluencerBridge is completely free for businesses, brands, and promoters to browse creators, bookmark profiles, and send collaboration requests. Only influencers pay a one-time ₹999 onboarding fee.",
    };
  }

  if (/\b(register|sign up|join)\b/.test(norm) && /\b(influencer|creator)\b/.test(norm)) {
    return {
      intent: "FAQ",
      assistantMessage:
        "Click Create Account and choose Influencer / Creator to complete the 3-step profile form and one-time ₹999 Razorpay payment. Your public profile activates immediately after payment verification.",
    };
  }

  return null;
}

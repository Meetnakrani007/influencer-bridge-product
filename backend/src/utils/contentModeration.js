function normalizeForModeration(rawText) {
  if (!rawText || typeof rawText !== "string") return "";

  const leetMapped = rawText
    .toLowerCase()
    .replace(/@/g, "a")
    .replace(/\$/g, "s")
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/4/g, "a")
    .replace(/5/g, "s")
    .replace(/7/g, "t");

  // Strip non-alphanumeric (keep spaces) and collapse repeated characters (3+ -> 1, 2+ for word matching)
  const stripped = leetMapped
    .replace(/[^a-z0-9\s.:/]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  // Also produce a de-elongated version (e.g. "fuuuuck" -> "fuck")
  const collapsed = stripped.replace(/(.)\1{2,}/g, "$1");
  return `${stripped} ${collapsed}`;
}

const PROFANITY_ABUSE_WORDS = [
  "fuck",
  "fucking",
  "fucker",
  "fucked",
  "bitch",
  "bitches",
  "asshole",
  "bastard",
  "motherfucker",
  "dickhead",
  "dick",
  "pussy",
  "cock",
  "slut",
  "whore",
  "cunt",
  "scumbag",
  "dumbass",
  "jackass",
  "chutiya",
  "chutiye",
  "madarchod",
  "bhenchod",
  "behenchod",
  "bhosdike",
  "bhosdi",
  "harami",
  "haramzada",
  "kamina",
  "kamine",
  "kutta",
  "kutti",
  "gaandu",
  "gandu",
  "randi",
  "lauda",
  "loda",
  "lund",
  "chodu",
  "mc",
  "bc",
];

const THREAT_HARASSMENT_PATTERNS = [
  /\b(i\s+will|i\s+ll|ill|gonna|going\s+to|want\s+to|wanna)\s+(kill|murder|hurt|harm|attack|stab|shoot|beat|destroy|ruin|kidnap)\b/i,
  /\b(kill|murder|stab|shoot|kidnap|rape|molest|attack|beat|hurt|harm)\s+(you|your|ur|them|him|her|family|parents|kids|children)\b/i,
  /\b(death\s+threat|acid\s+attack|break\s+your\s+(legs|bones|face)|burn\s+your\s+(house|home|shop|store|office))\b/i,
  /\b(you\s+are\s+dead|youre\s+dead|ur\s+dead|watch\s+your\s+back|you\s+will\s+regret|end\s+your\s+life)\b/i,
  /\b(go\s+die|hope\s+you\s+die|kill\s+yourself|kys|commit\s+suicide|self\s*harm)\b/i,
  /\b(blackmail|extort|or\s+else\s+i\s+will)\b/i,
  /\b(know\s+where\s+you\s+live|find\s+your\s+address|follow\s+you\s+home|stalk\s+you)\b/i,
  /\b(send\s+nudes|send\s+naked|sexual\s+favor|sleep\s+with\s+me)\b/i,
  /\bleak\s+your\s+(photos|videos|pics|number|address|data)\b/i,
];

const SCAM_SPAM_PATTERNS = [
  /\b(onlyfans|pornhub|xvideos|xnxx|bet365|1xbet|dream11\s*hack|crypto\s*doubler)\b/i,
  /\b(free\s*bitcoin|guaranteed\s*100x|send\s*otp|share\s*your\s*otp|bank\s*pin)\b/i,
  /https?:\/\/[^\s]*(bit\.ly|tinyurl\.com|t\.me\/joinchat)/i,
];

/**
 * Deterministic, zero-cost content moderation for business-only communications.
 * @param {string} text
 * @returns {{ allowed: boolean, category: string | null, reason: string | null }}
 */
export function moderateMessage(text) {
  if (!text || typeof text !== "string" || !text.trim()) {
    return {
      allowed: false,
      category: "INVALID_EMPTY",
      reason: "Message content cannot be empty.",
    };
  }

  const normalized = normalizeForModeration(text);

  for (const pattern of THREAT_HARASSMENT_PATTERNS) {
    if (pattern.test(normalized) || pattern.test(text)) {
      return {
        allowed: false,
        category: "THREAT_HARASSMENT",
        reason:
          "Message blocked: threats, blackmail, or harassment are strictly prohibited on this business platform.",
      };
    }
  }

  for (const pattern of SCAM_SPAM_PATTERNS) {
    if (pattern.test(normalized) || pattern.test(text)) {
      return {
        allowed: false,
        category: "SCAM_SPAM",
        reason:
          "Message blocked: suspicious links, adult/gambling spam, or phishing content is not allowed.",
      };
    }
  }

  // Word-boundary check on normalized tokens AND spaceless check for obfuscated spacing like "f u c k"
  const tokens = new Set(normalized.split(/\s+/));
  const spaceless = normalized.replace(/\s+/g, "");
  for (const word of PROFANITY_ABUSE_WORDS) {
    if (tokens.has(word) || (word.length >= 5 && spaceless.includes(word))) {
      return {
        allowed: false,
        category: "PROFANITY_ABUSE",
        reason:
          "Message blocked: abusive or profane language is not permitted. Keep communication strictly professional.",
      };
    }
  }

  return {
    allowed: true,
    category: null,
    reason: null,
  };
}

/**
 * Maps rolling average response hours to a human-friendly trust badge label.
 * @param {number | null | undefined} avgHours
 * @returns {string}
 */
export function computeTypicalResponseLabel(avgHours) {
  if (avgHours === null || avgHours === undefined || Number.isNaN(avgHours)) {
    return "New on platform";
  }
  if (avgHours <= 2) return "Typically responds within 2 hrs";
  if (avgHours <= 6) return "Typically responds within 6 hrs";
  if (avgHours <= 24) return "Typically responds within 24 hrs";
  if (avgHours <= 48) return "Typically responds within 2 days";
  return "Typically responds in a few days";
}

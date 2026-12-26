const INDIAN_CITIES = [
  "surat",
  "ahmedabad",
  "ahmd",
  "mumbai",
  "bombay",
  "delhi",
  "new delhi",
  "bengaluru",
  "bangalore",
  "pune",
  "jaipur",
  "hyderabad",
  "kolkata",
  "calcutta",
  "chennai",
  "madras",
  "vadodara",
  "baroda",
  "rajkot",
  "indore",
  "nagpur",
  "lucknow",
  "chandigarh",
  "kochi",
  "bhopal",
  "patna",
  "noida",
  "gurugram",
  "gurgaon",
  "thane",
  "navi mumbai",
  "nashik",
  "coimbatore",
  "visakhapatnam",
  "ludhiana",
  "agra",
  "varanasi",
  "guwahati",
  "bhubaneswar",
  "navsari",
  "vapi",
  "gandhinagar",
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

const NICHE_SYNONYM_GROUPS = [
  {
    keywords: ["jewelry", "jewellery", "gold", "diamond", "bridal", "jewel"],
    mapped: ["jewelry", "fashion"],
  },
  {
    keywords: ["fashion", "clothing", "apparel", "ethnic", "boutique", "saree", "lehenga"],
    mapped: ["fashion"],
  },
  {
    keywords: ["food", "cafe", "restaurant", "dhaba", "street food", "bakery", "eats"],
    mapped: ["food"],
  },
  {
    keywords: ["fitness", "gym", "workout", "strength", "health", "yoga", "nutrition"],
    mapped: ["fitness", "health"],
  },
  {
    keywords: ["tech", "gadget", "gadgets", "mobile", "software", "saas", "electronics", "reviews"],
    mapped: ["tech", "gadgets"],
  },
  {
    keywords: ["makeup", "salon", "beauty", "skincare", "cosmetics"],
    mapped: ["beauty", "fashion"],
  },
  {
    keywords: ["local events", "events", "pop-up", "exhibition"],
    mapped: ["local events"],
  },
  {
    keywords: ["real estate", "property", "builder", "apartments"],
    mapped: ["real estate"],
  },
  {
    keywords: ["automobile", "car", "bike", "ev", "motors"],
    mapped: ["automobile"],
  },
  {
    keywords: ["pet care", "pets", "dog", "cat"],
    mapped: ["pet care"],
  },
  {
    keywords: ["astrology", "vastu", "tarot"],
    mapped: ["astrology"],
  },
  {
    keywords: ["lifestyle"],
    mapped: ["lifestyle"],
  },
];

const PLATFORMS = ["instagram", "youtube", "facebook", "linkedin", "x", "snapchat"];

const PHYSICAL_VISIT_KEYWORDS = [
  "store",
  "showroom",
  "visit",
  "opening",
  "launch",
  "offline",
  "event",
  "in-person",
  "in person",
  "local shop",
  "cafe",
  "boutique",
  "salon",
  "restaurant",
  "inauguration",
  "dukkan",
  "dukaan",
];

const ONLINE_KEYWORDS = [
  "online",
  "remote",
  "shoutout",
  "pan-india",
  "pan india",
  "nationwide",
  "reel only",
  "digital only",
];

function parseScaledNumber(numStr, unitStr) {
  const num = Number.parseFloat(String(numStr).replace(/,/g, ""));
  if (Number.isNaN(num)) return null;
  const unit = (unitStr || "").toLowerCase().trim();
  if (unit === "k") return Math.round(num * 1000);
  if (unit === "l" || unit === "lakh" || unit === "lakhs" || unit === "lac" || unit === "lacs") {
    return Math.round(num * 100000);
  }
  if (unit === "m" || unit === "million") return Math.round(num * 1000000);
  return Math.round(num);
}

function extractCityAndRequested(rawLower) {
  for (const city of INDIAN_CITIES) {
    const escaped = city.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`\\b${escaped}\\b`, "i");
    if (regex.test(rawLower)) {
      const canonical = CITY_ALIASES[city] || city;
      return { city: canonical, requestedCity: canonical };
    }
  }

  // Detect explicit "in/near/around/from/on <UnknownLocation>" so we never silently drop it
  const prepMatch = rawLower.match(
    /\b(?:in|near|around|from|on|at)\s+([a-z]{3,24})\b/i
  );
  if (prepMatch) {
    const candidate = prepMatch[1].toLowerCase();
    const nonLocationWords = new Set([
      "india",
      "this",
      "that",
      "the",
      "my",
      "our",
      "your",
      "instagram",
      "youtube",
      "facebook",
      "linkedin",
      "snapchat",
      "budget",
      "range",
      "english",
      "hindi",
      "gujarati",
      "marathi",
      "april",
      "may",
      "june",
      "july",
      "march",
      "october",
      "november",
      "december",
      "person",
      "store",
      "showroom",
      "advance",
      "general",
    ]);
    if (!nonLocationWords.has(candidate)) {
      const canonical = CITY_ALIASES[candidate] || candidate;
      return { city: canonical, requestedCity: canonical };
    }
  }

  return { city: null, requestedCity: null };
}

function extractNiches(rawLower) {
  const found = new Set();
  for (const group of NICHE_SYNONYM_GROUPS) {
    for (const kw of group.keywords) {
      const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      if (new RegExp(`\\b${escaped}\\b`, "i").test(rawLower)) {
        for (const m of group.mapped) {
          found.add(m);
        }
        break;
      }
    }
  }
  return Array.from(found);
}

function extractPlatform(rawLower) {
  for (const plat of PLATFORMS) {
    if (new RegExp(`\\b${plat}\\b`, "i").test(rawLower)) {
      return plat;
    }
  }
  return null;
}

function extractFollowerBounds(rawLower) {
  let minFollowers = null;
  let maxFollowers = null;

  if (/\bmicro\s+influencer/i.test(rawLower)) {
    minFollowers = 5000;
    maxFollowers = 100000;
  }

  const maxMatch = rawLower.match(
    /\b(?:under|below|less\s+than|max|upto)\s+(\d+(?:\.\d+)?)\s*(k|l|lakh|lakhs|lac|lacs|m|million)?\s*(?:followers|subs|subscribers)?\b/i
  );
  // Only treat "under X" as maxFollowers if it explicitly mentions followers/subs or is >= 10k with no currency
  if (maxMatch && /followers|subs|subscribers/i.test(maxMatch[0])) {
    maxFollowers = parseScaledNumber(maxMatch[1], maxMatch[2]);
  }

  const minMatch = rawLower.match(
    /\b(\d+(?:\.\d+)?)\s*(k|l|lakh|lakhs|lac|lacs|m|million)?\+?\s*(?:followers|subs|subscribers|reach)\b/i
  );
  if (minMatch && !/\b(?:under|below|less\s+than)\b/i.test(rawLower.slice(Math.max(0, minMatch.index - 12), minMatch.index))) {
    minFollowers = parseScaledNumber(minMatch[1], minMatch[2]);
  } else {
    const plusMatch = rawLower.match(/\b(\d+(?:\.\d+)?)\s*(k|l|m)\+\b/i);
    if (plusMatch) {
      minFollowers = parseScaledNumber(plusMatch[1], plusMatch[2]);
    }
  }

  return { minFollowers, maxFollowers };
}

function extractPriceBounds(rawLower) {
  let minPriceINR = null;
  let maxPriceINR = null;

  const maxMatch = rawLower.match(
    /\b(?:under|below|max|maximum|within|budget|upto|up\s*to)\s*(?:rs\.?|inr|₹)?\s*(\d[\d,]*(?:\.\d+)?)\s*(k|l|lakh|lakhs|lac)?\b/i
  );
  if (maxMatch && !/followers|subs|subscribers/i.test(rawLower.slice(maxMatch.index, maxMatch.index + maxMatch[0].length + 14))) {
    maxPriceINR = parseScaledNumber(maxMatch[1], maxMatch[2]);
  } else {
    const currencyMatch = rawLower.match(
      /(?:₹|rs\.?|inr)\s*(\d[\d,]*(?:\.\d+)?)\s*(k|l|lakh|lakhs|lac)?\b/i
    );
    if (currencyMatch) {
      maxPriceINR = parseScaledNumber(currencyMatch[1], currencyMatch[2]);
    }
  }

  const minMatch = rawLower.match(
    /\b(?:above|min|minimum|starting\s+from|from)\s*(?:rs\.?|inr|₹)\s*(\d[\d,]*(?:\.\d+)?)\s*(k|l|lakh|lakhs|lac)?\b/i
  );
  if (minMatch) {
    minPriceINR = parseScaledNumber(minMatch[1], minMatch[2]);
  }

  return { minPriceINR, maxPriceINR };
}

/**
 * Deterministic zero-cost query parser extracting structured filters and semantic query.
 * @param {string} rawQuery
 * @param {object} explicitFilters
 */
export function parseUserQuery(rawQuery, explicitFilters = {}) {
  const cleaned = String(rawQuery || "")
    .replace(/\s+/g, " ")
    .trim();
  const rawLower = cleaned.toLowerCase();

  const cityExtracted = extractCityAndRequested(rawLower);
  let city = explicitFilters.city
    ? String(explicitFilters.city).trim().toLowerCase()
    : cityExtracted.city;
  if (city && CITY_ALIASES[city]) {
    city = CITY_ALIASES[city];
  }
  const requestedCity = explicitFilters.city
    ? city
    : cityExtracted.requestedCity;

  const niches = extractNiches(rawLower);
  const platform = extractPlatform(rawLower);

  let promotionMode = explicitFilters.promotionMode || null;
  if (!promotionMode) {
    if (PHYSICAL_VISIT_KEYWORDS.some((kw) => rawLower.includes(kw))) {
      promotionMode = "PHYSICAL_VISIT";
    } else if (ONLINE_KEYWORDS.some((kw) => rawLower.includes(kw))) {
      promotionMode = "ONLINE";
    }
  }

  const followerBounds = extractFollowerBounds(rawLower);
  const minFollowers =
    explicitFilters.minFollowers !== undefined &&
    explicitFilters.minFollowers !== null
      ? Number(explicitFilters.minFollowers)
      : followerBounds.minFollowers;
  const maxFollowers = followerBounds.maxFollowers;

  const priceBounds = extractPriceBounds(rawLower);
  const maxPriceINR =
    explicitFilters.maxPriceINR !== undefined &&
    explicitFilters.maxPriceINR !== null
      ? Number(explicitFilters.maxPriceINR)
      : priceBounds.maxPriceINR;
  const minPriceINR = priceBounds.minPriceINR;

  const verifiedOnly =
    explicitFilters.verifiedOnly === true ||
    /\b(verified|trusted|blue\s*tick)\b/i.test(rawLower)
      ? true
      : undefined;

  const fastRespondersOnly = /\b(fast\s*reply|quick\s*response|within\s*24\s*h|within\s*24\s*hours|active\s+responder)\b/i.test(
    rawLower
  )
    ? true
    : undefined;

  return {
    semanticQuery: cleaned,
    extractedFilters: {
      ...(city ? { city } : {}),
      ...(requestedCity ? { requestedCity } : {}),
      ...(niches.length > 0 ? { niches } : {}),
      ...(platform ? { platform } : {}),
      ...(promotionMode ? { promotionMode } : {}),
      ...(minFollowers !== null && !Number.isNaN(minFollowers)
        ? { minFollowers }
        : {}),
      ...(maxFollowers !== null && !Number.isNaN(maxFollowers)
        ? { maxFollowers }
        : {}),
      ...(minPriceINR !== null && !Number.isNaN(minPriceINR)
        ? { minPriceINR }
        : {}),
      ...(maxPriceINR !== null && !Number.isNaN(maxPriceINR)
        ? { maxPriceINR }
        : {}),
      ...(verifiedOnly ? { verifiedOnly: true } : {}),
      ...(fastRespondersOnly ? { fastRespondersOnly: true } : {}),
    },
  };
}

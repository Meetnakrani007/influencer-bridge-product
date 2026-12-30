import { env } from "../config/env.js";
import InfluencerProfile from "../models/InfluencerProfile.model.js";
import {
  buildSearchCacheKey,
  getSearchCache,
  setSearchCache,
} from "./cache.service.js";
import { buildPublicActiveCreatorFilter } from "./subscription.service.js";

const SORT_MAP = {
  followers_desc: { maxFollowers: -1, createdAt: -1 },
  price_asc: { startingPriceINR: 1, maxFollowers: -1 },
  fastest_response: { "responseStats.avgResponseHours": 1, maxFollowers: -1 },
  newest: { createdAt: -1 },
};

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function buildMongoFilter({
  q,
  city,
  niche,
  promotionMode,
  minFollowers,
  maxFollowers,
  maxPriceINR,
  verifiedOnly,
  fastRespondersOnly,
}) {
  const filter = buildPublicActiveCreatorFilter();
  const andConditions = [];

  if (q) {
    const qRegex = new RegExp(escapeRegex(q), "i");
    andConditions.push({
      $or: [
        { displayName: qRegex },
        { bio: qRegex },
        { niches: qRegex },
      ],
    });
  }

  if (city) {
    const cityRegex = new RegExp(`^${escapeRegex(city)}$`, "i");
    andConditions.push({
      $or: [
        { "location.city": cityRegex },
        { "location.serviceableCities": cityRegex },
      ],
    });
  }

  if (niche) {
    filter.niches = niche;
  }

  if (promotionMode) {
    filter.promotionModes = promotionMode;
  }

  if (minFollowers !== undefined || maxFollowers !== undefined) {
    filter.maxFollowers = {};
    if (minFollowers !== undefined) filter.maxFollowers.$gte = minFollowers;
    if (maxFollowers !== undefined) filter.maxFollowers.$lte = maxFollowers;
  }

  if (maxPriceINR !== undefined) {
    filter.startingPriceINR = { $lte: maxPriceINR };
  }

  if (verifiedOnly === true) {
    filter.isVerified = true;
  }

  if (fastRespondersOnly === true) {
    filter["responseStats.avgResponseHours"] = { $ne: null, $lte: 24 };
  }

  if (andConditions.length > 0) {
    filter.$and = andConditions;
  }

  return filter;
}

export async function searchInfluencersByFilters(params) {
  const start = performance.now();
  const {
    page = 1,
    limit = 20,
    sortBy = "followers_desc",
    ...filterParams
  } = params;

  const cacheKey = buildSearchCacheKey("search:filters", {
    page,
    limit,
    sortBy,
    ...filterParams,
  });

  const cached = getSearchCache(cacheKey);
  if (cached) {
    return {
      ...cached,
      meta: {
        cacheHit: true,
        latencyMs: Number((performance.now() - start).toFixed(2)),
      },
    };
  }

  const filter = buildMongoFilter(filterParams);
  const sort = SORT_MAP[sortBy] || SORT_MAP.followers_desc;
  const skip = (page - 1) * limit;

  const [items, totalItems] = await Promise.all([
    InfluencerProfile.find(filter)
      .select("-profileEmbedding -embeddingText -startingPriceINR")
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    InfluencerProfile.countDocuments(filter),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalItems / limit));

  const payload = {
    items,
    pagination: {
      page,
      limit,
      totalItems,
      totalPages,
      hasNextPage: page < totalPages,
    },
  };

  setSearchCache(cacheKey, payload);

  return {
    ...payload,
    meta: {
      cacheHit: false,
      latencyMs: Number((performance.now() - start).toFixed(2)),
    },
  };
}

function sanitizePublicCreator(doc) {
  if (!doc || typeof doc !== "object") return doc;
  const clean = { ...doc };
  delete clean.profileEmbedding;
  delete clean.embeddingText;
  delete clean.startingPriceINR;
  delete clean.vectorScore;
  delete clean.rawCosine;
  delete clean.matchReason;
  delete clean.score;
  return clean;
}

function sanitizePublicChatResponse(raw) {
  const influencers = Array.isArray(raw?.influencers)
    ? raw.influencers.map(sanitizePublicCreator)
    : [];
  return {
    matched: Boolean(raw?.matched),
    assistantMessage: String(raw?.assistantMessage || ""),
    influencers,
    showExploreLink: Boolean(raw?.showExploreLink),
  };
}

async function fallbackKeywordSearch({ query, filters = {}, limit = 10 }) {
  const filter = buildMongoFilter({
    q: query,
    city: filters.city,
    promotionMode: filters.promotionMode,
    minFollowers: filters.minFollowers,
    maxPriceINR: filters.maxPriceINR,
    verifiedOnly: filters.verifiedOnly,
  });

  const items = await InfluencerProfile.find(filter)
    .select("-profileEmbedding -embeddingText -startingPriceINR")
    .sort({ maxFollowers: -1 })
    .limit(limit)
    .lean();

  return sanitizePublicChatResponse({
    matched: items.length > 0,
    showExploreLink: items.length === 0,
    assistantMessage:
      items.length > 0
        ? `Found ${items.length} registered creator${items.length === 1 ? "" : "s"} matching your search.`
        : "No active verified creators match those exact details. Try clearing a filter to explore more creators.",
    influencers: items,
  });
}

async function filterOutExpiredCreators(influencers) {
  if (!Array.isArray(influencers) || influencers.length === 0) return [];
  const ids = influencers.map((i) => i?._id).filter(Boolean);
  if (ids.length === 0) return [];
  const activeDocs = await InfluencerProfile.find({
    _id: { $in: ids },
    ...buildPublicActiveCreatorFilter(),
  })
    .select("_id")
    .lean();
  const allowedIds = new Set(activeDocs.map((d) => String(d._id)));
  return influencers.filter((i) => allowedIds.has(String(i?._id)));
}

export async function searchInfluencersByChat({
  query,
  filters = {},
  limit = 10,
}) {
  const normalizedQuery = query.trim().toLowerCase().replace(/\s+/g, " ");

  const cacheKey = buildSearchCacheKey("search:chat:public", {
    query: normalizedQuery,
    filters,
    limit,
  });

  const cached = getSearchCache(cacheKey);
  if (cached) {
    return sanitizePublicChatResponse(cached);
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch(`${env.AI_SERVICE_URL}/internal/rag/search`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-internal-api-key": env.INTERNAL_API_KEY,
      },
      body: JSON.stringify({ query, filters, limit }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      throw new Error(`AI service returned HTTP ${response.status}`);
    }

    const json = await response.json();
    const data = json?.data;
    if (!data) {
      throw new Error("Invalid response payload from AI service");
    }

    const activeInfluencers = await filterOutExpiredCreators(data.influencers);
    const hadMatches = Array.isArray(data.influencers) && data.influencers.length > 0;
    const sanitized = sanitizePublicChatResponse({
      ...data,
      influencers: activeInfluencers,
      matched: activeInfluencers.length > 0,
      showExploreLink:
        hadMatches && activeInfluencers.length === 0
          ? true
          : Boolean(data.showExploreLink),
      assistantMessage:
        hadMatches && activeInfluencers.length === 0
          ? "No active verified creators match those exact details. Try clearing a filter to explore more creators."
          : data.assistantMessage,
    });
    setSearchCache(cacheKey, sanitized);

    return sanitized;
  } catch (err) {
    clearTimeout(timeoutId);
    console.warn(`[Search Gateway] AI service fallback triggered: ${err.message}`);
    return fallbackKeywordSearch({ query, filters, limit });
  }
}

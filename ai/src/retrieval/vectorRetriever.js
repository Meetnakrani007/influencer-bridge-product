import { env } from "../config/env.js";
import InfluencerProfile from "../config/influencerModel.js";
import { generateEmbedding } from "../embeddings/embedder.js";
import { parseUserQuery } from "../parsers/queryParser.js";

const VECTOR_INDEX_NAME = "influencer_vector_index";

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function toRawCosine(atlasNormalizedScore) {
  return Number((2 * Number(atlasNormalizedScore || 0) - 1).toFixed(4));
}

function hasNicheOverlap(doc, requestedNiches) {
  if (!Array.isArray(requestedNiches) || requestedNiches.length === 0) {
    return true;
  }
  const docNiches = Array.isArray(doc.niches)
    ? doc.niches.map((n) => String(n).toLowerCase())
    : [];
  const bioLower = String(doc.bio || "").toLowerCase();

  return requestedNiches.some((reqNiche) => {
    const lower = reqNiche.toLowerCase();
    return (
      docNiches.some((dn) => dn.includes(lower) || lower.includes(dn)) ||
      bioLower.includes(lower)
    );
  });
}

/**
 * Runs MongoDB Atlas $vectorSearch with strict non-relaxed constraints,
 * raw cosine calibration, niche sanity check, and Closed-World Threshold Gate.
 */
export async function retrieveMatchingInfluencers({
  query,
  explicitFilters = {},
  parsedResult = null,
  limit = 10,
}) {
  const start = performance.now();
  const safeLimit = Math.min(Math.max(Number(limit) || 10, 1), 20);

  const { semanticQuery, extractedFilters } =
    parsedResult || parseUserQuery(query, explicitFilters);

  const queryVector = await generateEmbedding(semanticQuery);

  // Stage 1: Atlas $vectorSearch pre-filter using ONLY declared index fields
  const vectorFilter = { isActive: true };

  if (extractedFilters.promotionMode) {
    vectorFilter.promotionModes = extractedFilters.promotionMode;
  }

  if (typeof extractedFilters.minFollowers === "number") {
    vectorFilter.maxFollowers = { $gte: extractedFilters.minFollowers };
  }

  if (extractedFilters.verifiedOnly === true) {
    vectorFilter.isVerified = true;
  }

  const pipeline = [
    {
      $vectorSearch: {
        index: VECTOR_INDEX_NAME,
        path: "profileEmbedding",
        queryVector,
        numCandidates: 150,
        limit: 30,
        filter: vectorFilter,
      },
    },
    {
      $addFields: {
        vectorScore: { $meta: "vectorSearchScore" },
      },
    },
  ];

  // Stage 3: Strict non-relaxed post-filters
  const postMatch = {};
  const effectiveCity = extractedFilters.city || extractedFilters.requestedCity;
  if (effectiveCity) {
    const cityRegex = new RegExp(`^${escapeRegex(effectiveCity)}$`, "i");
    postMatch.$or = [
      { "location.city": cityRegex },
      { "location.serviceableCities": cityRegex },
    ];
  }

  if (typeof extractedFilters.maxFollowers === "number") {
    postMatch.maxFollowers = {
      ...(postMatch.maxFollowers || {}),
      $lte: extractedFilters.maxFollowers,
    };
  }

  if (
    typeof extractedFilters.minPriceINR === "number" ||
    typeof extractedFilters.maxPriceINR === "number"
  ) {
    postMatch.startingPriceINR = {};
    if (typeof extractedFilters.minPriceINR === "number") {
      postMatch.startingPriceINR.$gte = extractedFilters.minPriceINR;
    }
    if (typeof extractedFilters.maxPriceINR === "number") {
      postMatch.startingPriceINR.$lte = extractedFilters.maxPriceINR;
    }
  }

  if (extractedFilters.platform) {
    postMatch["platforms.name"] = extractedFilters.platform;
  }

  if (extractedFilters.fastRespondersOnly === true) {
    postMatch["responseStats.avgResponseHours"] = { $ne: null, $lte: 24 };
  }

  if (Object.keys(postMatch).length > 0) {
    pipeline.push({ $match: postMatch });
  }

  // Stage 4: Exclude internal fields
  pipeline.push({
    $project: {
      profileEmbedding: 0,
      embeddingText: 0,
    },
  });

  const rawResults = await InfluencerProfile.aggregate(pipeline);

  const topAtlasScore =
    rawResults.length > 0
      ? Number((rawResults[0].vectorScore || 0).toFixed(4))
      : 0;
  const topRawCosine = rawResults.length > 0 ? toRawCosine(topAtlasScore) : 0;

  const threshold = env.VECTOR_SCORE_THRESHOLD;
  const minRawCosine = env.MIN_RAW_COSINE_SIMILARITY;

  // Enforce BOTH Atlas normalized score threshold AND raw cosine threshold
  let candidates = rawResults
    .map((doc) => ({
      ...doc,
      rawCosine: toRawCosine(doc.vectorScore),
    }))
    .filter(
      (doc) => doc.vectorScore >= threshold && doc.rawCosine >= minRawCosine
    );

  let zeroMatchReason = null;

  // Semantic + Niche Sanity Check
  if (
    candidates.length > 0 &&
    Array.isArray(extractedFilters.niches) &&
    extractedFilters.niches.length > 0
  ) {
    const nicheMatched = candidates.filter((doc) =>
      hasNicheOverlap(doc, extractedFilters.niches)
    );

    if (nicheMatched.length > 0) {
      candidates = nicheMatched;
    } else if (topRawCosine < 0.62) {
      candidates = [];
      zeroMatchReason = `No registered influencers matched the requested niche (${extractedFilters.niches.join(", ")}).`;
    }
  }

  candidates = candidates.slice(0, safeLimit);

  if (candidates.length === 0 && !zeroMatchReason && rawResults.length === 0) {
    zeroMatchReason = effectiveCity
      ? `No active registered influencers found in "${effectiveCity}" matching all your constraints.`
      : "No registered influencers matched all your filter constraints.";
  }

  const latencyMs = Number((performance.now() - start).toFixed(2));

  return {
    candidates,
    extractedFilters,
    topAtlasScore,
    topRawCosine,
    threshold,
    minRawCosine,
    zeroMatchReason,
    latencyMs,
  };
}

import { Queue } from "bullmq";
import { z } from "zod";
import { env } from "../config/env.js";
import { isMongoConnected } from "../config/db.js";
import { redisConnection } from "../config/redis.js";
import InfluencerProfile from "../config/influencerModel.js";
import { generateEmbedding, isModelLoaded } from "../embeddings/embedder.js";
import {
  EMBEDDING_QUEUE_NAME,
  isWorkerRunning,
} from "../workers/embedding.worker.js";
import { retrieveMatchingInfluencers } from "../retrieval/vectorRetriever.js";
import { getResponseAdapter } from "../adapters/index.js";
import { synthesizeRoleScopedResponse } from "../adapters/roleSynthesizer.adapter.js";
import {
  evaluateIntentGuard,
  evaluatePreTranslationGuard,
  evaluateSecurityOnly,
} from "../parsers/intentGuard.js";
import {
  matchConversationalIntent,
  matchFaqAnswer,
} from "../parsers/conversationalHandler.js";
import { parseUserQuery } from "../parsers/queryParser.js";
import { routeQuery } from "../parsers/queryRouter.js";
import { translateToEnglish } from "../parsers/translator.js";

const previewSchema = z.object({
  text: z.string().trim().min(1, "Text is required").max(5000),
});

const ragSearchSchema = z.object({
  query: z.string().trim().min(2, "Query must be at least 2 characters").max(400),
  filters: z
    .object({
      city: z.string().trim().toLowerCase().min(1).optional(),
      promotionMode: z.enum(["PHYSICAL_VISIT", "ONLINE"]).optional(),
      minFollowers: z.coerce.number().int().min(0).optional(),
      maxPriceINR: z.coerce.number().min(0).optional(),
      verifiedOnly: z.boolean().optional(),
    })
    .optional()
    .default({}),
  limit: z.coerce.number().int().min(1).max(20).default(10),
});

const statsQueue = new Queue(EMBEDDING_QUEUE_NAME, {
  connection: redisConnection,
});

export function getHealth(_req, res) {
  res.status(200).json({
    success: true,
    service: "ai",
    aiProvider: env.AI_PROVIDER,
    mongoConnected: isMongoConnected(),
    workerRunning: isWorkerRunning(),
    modelLoaded: isModelLoaded(),
    timestamp: new Date().toISOString(),
  });
}

export async function previewEmbedding(req, res, next) {
  try {
    const parsed = previewSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const start = performance.now();
    const vector = await generateEmbedding(parsed.data.text);
    const latencyMs = Number((performance.now() - start).toFixed(2));

    return res.status(200).json({
      success: true,
      data: {
        dimensions: vector.length,
        sampleFirst5: vector.slice(0, 5),
        latencyMs,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function getEmbeddingStats(_req, res, next) {
  try {
    const [ready, pending, failed, total, jobCounts] = await Promise.all([
      InfluencerProfile.countDocuments({ embeddingStatus: "READY" }),
      InfluencerProfile.countDocuments({ embeddingStatus: "PENDING" }),
      InfluencerProfile.countDocuments({ embeddingStatus: "FAILED" }),
      InfluencerProfile.countDocuments(),
      statsQueue.getJobCounts("waiting", "active", "completed", "failed", "delayed"),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        profiles: {
          ready,
          pending,
          failed,
          total,
        },
        queue: jobCounts,
      },
    });
  } catch (err) {
    return next(err);
  }
}

const ragSynthesizeSchema = z.object({
  query: z.string().trim().min(1, "Query is required").max(600),
  role: z.enum(["admin", "influencer", "business", "user"]).default("business"),
  history: z
    .array(
      z.object({
        role: z.enum(["user", "assistant"]),
        content: z.string().max(2000),
      })
    )
    .max(12)
    .optional()
    .default([]),
  systemInstruction: z.string().max(2000).optional().default(""),
  contextData: z.record(z.any()).optional().default({}),
  contextChunks: z.array(z.any()).optional().default([]),
});

export async function ragSynthesize(req, res, next) {
  try {
    const parsed = ragSynthesizeSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const result = await synthesizeRoleScopedResponse(parsed.data);
    console.log(
      `[AI Synthesize] role=${parsed.data.role} provider=${result.provider} matched=${result.matchedCount} latency=${result.latencyMs}ms`
    );

    return res.status(200).json({
      success: true,
      data: result,
    });
  } catch (err) {
    console.error("[AI Synthesize] Error:", err.message);
    return next(err);
  }
}

export async function ragSearch(req, res, next) {
  try {
    const parsed = ragSearchSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: parsed.error.flatten().fieldErrors,
      });
    }

    const { query, filters, limit } = parsed.data;
    const start = performance.now();

    // Step 1: Pre-Translation Guard (homoglyph-normalized; blocks obvious attacks before any external translation)
    const preGuard = evaluatePreTranslationGuard(query);
    if (!preGuard.allowed) {
      const latencyMs = Number((performance.now() - start).toFixed(2));
      return res.status(200).json({
        success: true,
        data: {
          matched: false,
          showExploreLink: false,
          assistantMessage: preGuard.safeMessage,
          extractedFilters: {},
          influencers: [],
          meta: {
            provider: "local",
            routingTier: "TIER_0_BLOCKED",
            escalationEligible: false,
            llmCalled: false,
            guardrailCategory: preGuard.guardrailCategory,
            language: {
              detectedLanguage: "en",
              detectedScript: "LATIN",
              wasTranslated: false,
              translatedQuery: query,
              translationProvider: "none",
              translationCacheHit: false,
              translationLatencyMs: 0,
            },
            threshold: env.VECTOR_SCORE_THRESHOLD,
            minRawCosine: env.MIN_RAW_COSINE_SIMILARITY,
            topAtlasScore: 0,
            topRawCosine: 0,
            totalMatched: 0,
            latencyMs,
          },
        },
      });
    }

    // Step 2: Translate non-English or Romanized Indic queries to English
    const translation = await translateToEnglish(query);
    const englishQuery = translation.englishQuery;
    const languageMeta = {
      detectedLanguage: translation.detectedLanguage,
      detectedScript: translation.detectedScript,
      wasTranslated: translation.wasTranslated,
      translatedQuery: englishQuery,
      translationProvider: translation.translationProvider,
      translationCacheHit: translation.cacheHit,
      ...(translation.translationFailed ? { translationFailed: true } : {}),
      translationLatencyMs: translation.translationLatencyMs,
    };

    // Step 3A: Post-Translation Security Check (catches non-English injections & malicious requests)
    const securityCheck = evaluateSecurityOnly(englishQuery);
    if (!securityCheck.allowed) {
      const latencyMs = Number((performance.now() - start).toFixed(2));
      return res.status(200).json({
        success: true,
        data: {
          matched: false,
          showExploreLink: false,
          assistantMessage: securityCheck.safeMessage,
          extractedFilters: {},
          influencers: [],
          meta: {
            provider: "local",
            routingTier: "TIER_0_BLOCKED",
            escalationEligible: false,
            llmCalled: false,
            guardrailCategory: securityCheck.guardrailCategory,
            language: languageMeta,
            threshold: env.VECTOR_SCORE_THRESHOLD,
            minRawCosine: env.MIN_RAW_COSINE_SIMILARITY,
            topAtlasScore: 0,
            topRawCosine: 0,
            totalMatched: 0,
            latencyMs,
          },
        },
      });
    }

    // Step 3B: Conversational Fast-Path (Greetings, Thanks, Help — 0ms, before OFF_TOPIC)
    const conversational = matchConversationalIntent(englishQuery);
    if (conversational) {
      const latencyMs = Number((performance.now() - start).toFixed(2));
      return res.status(200).json({
        success: true,
        data: {
          matched: false,
          showExploreLink: false,
          assistantMessage: conversational.assistantMessage,
          extractedFilters: {},
          influencers: [],
          meta: {
            provider: "local",
            routingTier: "TIER_0_CONVERSATIONAL",
            escalationEligible: false,
            llmCalled: false,
            guardrailCategory: conversational.intent,
            language: languageMeta,
            threshold: env.VECTOR_SCORE_THRESHOLD,
            minRawCosine: env.MIN_RAW_COSINE_SIMILARITY,
            topAtlasScore: 0,
            topRawCosine: 0,
            totalMatched: 0,
            latencyMs,
          },
        },
      });
    }

    // Step 3C: Live MongoDB FAQ Answer Fast-Path (before OFF_TOPIC blocking)
    const faqHit = await matchFaqAnswer(englishQuery);
    if (faqHit) {
      const latencyMs = Number((performance.now() - start).toFixed(2));
      return res.status(200).json({
        success: true,
        data: {
          matched: false,
          showExploreLink: false,
          assistantMessage: faqHit.assistantMessage,
          extractedFilters: {},
          influencers: [],
          meta: {
            provider: "local",
            routingTier: "TIER_0_FAQ",
            escalationEligible: false,
            llmCalled: false,
            guardrailCategory: "FAQ",
            language: languageMeta,
            threshold: env.VECTOR_SCORE_THRESHOLD,
            minRawCosine: env.MIN_RAW_COSINE_SIMILARITY,
            topAtlasScore: 0,
            topRawCosine: 0,
            totalMatched: 0,
            latencyMs,
          },
        },
      });
    }

    // Step 3D: Post-Translation OFF_TOPIC Domain Guard
    const guardResult = evaluateIntentGuard(englishQuery);
    if (!guardResult.allowed) {
      const latencyMs = Number((performance.now() - start).toFixed(2));
      return res.status(200).json({
        success: true,
        data: {
          matched: false,
          showExploreLink: false,
          assistantMessage: guardResult.safeMessage,
          extractedFilters: {},
          influencers: [],
          meta: {
            provider: "local",
            routingTier: "TIER_0_BLOCKED",
            escalationEligible: false,
            llmCalled: false,
            guardrailCategory: guardResult.guardrailCategory,
            language: languageMeta,
            threshold: env.VECTOR_SCORE_THRESHOLD,
            minRawCosine: env.MIN_RAW_COSINE_SIMILARITY,
            topAtlasScore: 0,
            topRawCosine: 0,
            totalMatched: 0,
            latencyMs,
          },
        },
      });
    }

    // Step 4: Downstream Discovery on clean English
    const parsedQuery = parseUserQuery(englishQuery, filters);
    const routeDecision = routeQuery({
      query: englishQuery,
      guardResult,
      extractedFilters: parsedQuery.extractedFilters,
    });

    const retrieval = await retrieveMatchingInfluencers({
      query: englishQuery,
      explicitFilters: filters,
      parsedResult: parsedQuery,
      limit,
    });

    const adapter = getResponseAdapter(routeDecision.routingTier);
    const formatted = await adapter.formatResponse({
      query: englishQuery,
      candidates: retrieval.candidates,
      extractedFilters: retrieval.extractedFilters,
      zeroMatchReason: retrieval.zeroMatchReason,
    });

    const isMatched = formatted.influencers.length > 0;
    return res.status(200).json({
      success: true,
      data: {
        matched: isMatched,
        showExploreLink: !isMatched,
        assistantMessage: formatted.assistantMessage,
        extractedFilters: retrieval.extractedFilters,
        influencers: formatted.influencers,
        meta: {
          provider: formatted.provider,
          routingTier: routeDecision.routingTier,
          escalationEligible: routeDecision.escalationEligible,
          llmCalled: Boolean(formatted.llmCalled),
          guardrailCategory: guardResult.guardrailCategory,
          language: languageMeta,
          threshold: retrieval.threshold,
          minRawCosine: retrieval.minRawCosine,
          topAtlasScore: retrieval.topAtlasScore,
          topRawCosine: retrieval.topRawCosine,
          totalMatched: formatted.influencers.length,
          latencyMs: retrieval.latencyMs,
        },
      },
    });
  } catch (err) {
    return next(err);
  }
}

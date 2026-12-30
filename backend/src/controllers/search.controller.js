import { env } from "../config/env.js";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import * as searchService from "../services/search.service.js";
import * as vectorStore from "../services/vectorStore.service.js";

export async function filterSearchController(req, res, next) {
  try {
    const data = await searchService.searchInfluencersByFilters(req.query);
    if (env.NODE_ENV !== "production") {
      res.setHeader("X-Cache", data?.meta?.cacheHit ? "HIT" : "MISS");
    }
    if (!req.headers.authorization) {
      res.setHeader(
        "Cache-Control",
        "public, max-age=60, stale-while-revalidate=120"
      );
    }
    res.status(HTTP_STATUS.OK).json({
      success: true,
      data,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Legacy POST /api/v1/search/chat endpoint unified onto the single BridgeBot pipeline.
 * Never returns stale "Browse All Creators" fallback messages.
 */
export async function chatSearchController(req, res, next) {
  try {
    const result = await vectorStore.answerRoleScopedQuery({
      user: req.user,
      query: req.body.query,
      topK: Math.min(Math.max(Number(req.body.limit) || 5, 1), 25),
      history: Array.isArray(req.body.history) ? req.body.history : [],
    });

    res.status(HTTP_STATUS.OK).json({
      success: true,
      data: {
        ...result,
        assistantMessage: result.answer,
        matched: Array.isArray(result.sources) && result.sources.length > 0,
        showExploreLink: false,
        influencers: [],
        deprecatedRoute: true,
      },
    });
  } catch (err) {
    next(err);
  }
}

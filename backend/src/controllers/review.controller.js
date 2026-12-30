import { env } from "../config/env.js";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import * as reviewService from "../services/review.service.js";

export async function createReviewController(req, res, next) {
  try {
    const data = await reviewService.createReview(req.user.userId, req.body);
    return res.status(HTTP_STATUS.CREATED).json({
      success: true,
      message: "Review submitted successfully.",
      data,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getInfluencerReviewsController(req, res, next) {
  try {
    const data = await reviewService.getInfluencerReviews(
      req.params.influencerId,
      req.query
    );
    if (env.NODE_ENV !== "production") {
      res.setHeader("X-Cache", data?.meta?.cacheHit ? "HIT" : "MISS");
    }
    return res.status(HTTP_STATUS.OK).json({
      success: true,
      data,
    });
  } catch (err) {
    return next(err);
  }
}

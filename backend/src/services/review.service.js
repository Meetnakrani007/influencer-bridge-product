import mongoose from "mongoose";
import { env } from "../config/env.js";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import CollaborationRequest from "../models/CollaborationRequest.model.js";
import Conversation from "../models/Conversation.model.js";
import InfluencerProfile from "../models/InfluencerProfile.model.js";
import Review from "../models/Review.model.js";
import { AppError } from "../utils/AppError.js";
import { toMonthKey } from "../utils/monthKey.js";
import { syncMonthlyAdminLog } from "./adminLog.service.js";
import {
  buildReviewCacheKey,
  deleteReviewCache,
  getReviewCache,
  invalidateAllSearchCaches,
  setReviewCache,
} from "./cache.service.js";

export async function recomputeInfluencerRatingStats(influencerId) {
  const infObjId = new mongoose.Types.ObjectId(String(influencerId));
  const agg = await Review.aggregate([
    {
      $match: {
        influencerId: infObjId,
        status: "published",
      },
    },
    {
      $group: {
        _id: null,
        count: { $sum: 1 },
        average: { $avg: "$rating" },
      },
    },
  ]);

  const count = agg[0]?.count || 0;
  const average = count > 0 ? Number((agg[0]?.average || 0).toFixed(2)) : 0;

  await InfluencerProfile.updateOne(
    { _id: infObjId },
    { $set: { ratingStats: { average, count } } }
  );

  return { average, count };
}

export async function createReview(reviewerId, payload) {
  const influencer = await InfluencerProfile.findById(payload.influencerId)
    .select("_id userId displayName")
    .lean();

  if (!influencer) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Influencer profile not found");
  }

  if (String(influencer.userId) === String(reviewerId)) {
    throw new AppError(
      HTTP_STATUS.FORBIDDEN,
      "You cannot review your own profile"
    );
  }

  const [hasRequest, hasConversation] = await Promise.all([
    CollaborationRequest.exists({
      influencerId: influencer._id,
      userId: reviewerId,
    }),
    Conversation.exists({
      influencerProfileId: influencer._id,
      userId: reviewerId,
    }),
  ]);

  const isVerifiedInteraction = Boolean(hasRequest || hasConversation);

  if (env.REQUIRE_APPROACH_FOR_REVIEW && !isVerifiedInteraction) {
    throw new AppError(
      HTTP_STATUS.FORBIDDEN,
      "You can only review a creator after approaching or chatting with them.",
      { code: "APPROACH_REQUIRED_FOR_REVIEW" }
    );
  }

  const monthKey = toMonthKey(payload.monthKey || new Date());

  const existing = await Review.findOne({
    influencerId: influencer._id,
    reviewerId,
    monthKey,
  })
    .select("_id")
    .lean();

  if (existing) {
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      "You have already reviewed this creator for this month.",
      { code: "REVIEW_ALREADY_EXISTS" }
    );
  }

  let review;
  try {
    const resolvedComment = String(
      payload.comment || payload.description || ""
    ).trim();
    review = await Review.create({
      influencerId: influencer._id,
      reviewerId,
      rating: Number(payload.rating),
      comment: resolvedComment,
      dealCompleted:
        payload.dealCompleted !== undefined ? Boolean(payload.dealCompleted) : true,
      monthKey,
      isVerifiedInteraction,
      status: "published",
    });
  } catch (err) {
    if (err?.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        "You have already reviewed this creator for this month.",
        { code: "REVIEW_ALREADY_EXISTS" }
      );
    }
    throw err;
  }

  const ratingStats = await recomputeInfluencerRatingStats(influencer._id);
  deleteReviewCache(influencer._id);
  invalidateAllSearchCaches();
  await syncMonthlyAdminLog(influencer._id, monthKey);
  import("./vectorStore.service.js")
    .then(async (m) => {
      await Promise.allSettled([
        m.syncCreatorPublicChunk(influencer._id),
        m.syncInfluencerPrivateChunks(influencer._id, monthKey),
        m.syncBusinessPrivateChunks(reviewerId),
      ]);
      m.scheduleAdminVectorRefresh({ influencerId: influencer._id, monthKey });
    })
    .catch(() => {});

  return {
    review: review.toObject(),
    ratingStats,
  };
}

export async function getInfluencerReviews(
  influencerId,
  { page = 1, limit = 10 }
) {
  const cacheKey = buildReviewCacheKey(influencerId, page, limit);
  const cached = getReviewCache(cacheKey);
  if (cached) {
    return {
      ...cached,
      meta: { cacheHit: true },
    };
  }

  const infObjId = new mongoose.Types.ObjectId(String(influencerId));
  const exists = await InfluencerProfile.exists({ _id: infObjId });
  if (!exists) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Influencer profile not found");
  }

  const skip = (page - 1) * limit;
  const [items, totalItems, statsAgg] = await Promise.all([
    Review.find({ influencerId: infObjId, status: "published" })
      .populate("reviewerId", "name avatarUrl")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Review.countDocuments({ influencerId: infObjId, status: "published" }),
    Review.aggregate([
      { $match: { influencerId: infObjId, status: "published" } },
      {
        $group: {
          _id: "$rating",
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let weightedSum = 0;
  let totalReviews = 0;
  for (const row of statsAgg) {
    const r = Number(row._id);
    if (r >= 1 && r <= 5) {
      distribution[r] = row.count;
      weightedSum += r * row.count;
      totalReviews += row.count;
    }
  }

  const averageRating =
    totalReviews > 0 ? Number((weightedSum / totalReviews).toFixed(2)) : 0;
  const totalPages = Math.max(1, Math.ceil(totalItems / limit));

  const payload = {
    averageRating,
    totalReviews,
    distribution,
    items,
    pagination: {
      page,
      limit,
      totalItems,
      totalPages,
      hasNextPage: page < totalPages,
    },
  };

  setReviewCache(cacheKey, payload);

  return {
    ...payload,
    meta: { cacheHit: false },
  };
}

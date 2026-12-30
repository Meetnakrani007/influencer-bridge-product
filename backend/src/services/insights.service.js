import mongoose from "mongoose";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import AdminInfluencerLog from "../models/AdminInfluencerLog.model.js";
import DealLog from "../models/DealLog.model.js";
import InfluencerProfile from "../models/InfluencerProfile.model.js";
import Review from "../models/Review.model.js";
import { AppError } from "../utils/AppError.js";
import { getLastNMonthKeys, toMonthKey } from "../utils/monthKey.js";
import { syncMonthlyAdminLog } from "./adminLog.service.js";

async function getInfluencerForUser(userId) {
  const profile = await InfluencerProfile.findOne({ userId })
    .select("_id displayName ratingStats")
    .lean();
  if (!profile) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Influencer profile not found");
  }
  return profile;
}

export async function createDealLog(userId, payload) {
  const profile = await getInfluencerForUser(userId);
  const completedAt = payload.completedAt
    ? new Date(payload.completedAt)
    : new Date();
  if (Number.isNaN(completedAt.getTime())) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, "Invalid completedAt date");
  }

  const monthKey = toMonthKey(completedAt);
  const deal = await DealLog.create({
    influencerId: profile._id,
    brandOrClientName: payload.brandOrClientName,
    dealAmount: Number(payload.dealAmount),
    deliverableType: payload.deliverableType || "reel",
    completedAt,
    monthKey,
    status: payload.status || "completed",
  });

  await syncMonthlyAdminLog(profile._id, monthKey);
  import("./vectorStore.service.js")
    .then((m) => m.syncInfluencerPrivateChunks(profile._id, monthKey))
    .catch(() => {});
  return deal.toObject();
}

export async function listDealLogs(userId, { month, page = 1, limit = 20 }) {
  const profile = await getInfluencerForUser(userId);
  const filter = { influencerId: profile._id };
  if (month) {
    filter.monthKey = toMonthKey(month);
  }

  const skip = (page - 1) * limit;
  const [items, totalItems] = await Promise.all([
    DealLog.find(filter)
      .sort({ monthKey: -1, completedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    DealLog.countDocuments(filter),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalItems / limit));

  return {
    items,
    pagination: {
      page,
      limit,
      totalItems,
      totalPages,
      hasNextPage: page < totalPages,
    },
  };
}

export async function updateDealLog(userId, dealId, payload) {
  const profile = await getInfluencerForUser(userId);
  const deal = await DealLog.findOne({ _id: dealId, influencerId: profile._id });
  if (!deal) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Deal log not found");
  }

  const oldMonthKey = deal.monthKey;

  if (payload.brandOrClientName !== undefined) {
    deal.brandOrClientName = payload.brandOrClientName;
  }
  if (payload.dealAmount !== undefined) {
    deal.dealAmount = Number(payload.dealAmount);
  }
  if (payload.deliverableType !== undefined) {
    deal.deliverableType = payload.deliverableType;
  }
  if (payload.status !== undefined) {
    deal.status = payload.status;
  }
  if (payload.completedAt !== undefined) {
    const parsedDate = new Date(payload.completedAt);
    if (Number.isNaN(parsedDate.getTime())) {
      throw new AppError(HTTP_STATUS.BAD_REQUEST, "Invalid completedAt date");
    }
    deal.completedAt = parsedDate;
    deal.monthKey = toMonthKey(parsedDate);
  }

  await deal.save();

  const monthsToSync = new Set([oldMonthKey, deal.monthKey]);
  for (const mk of monthsToSync) {
    await syncMonthlyAdminLog(profile._id, mk);
    import("./vectorStore.service.js")
      .then((m) => m.syncInfluencerPrivateChunks(profile._id, mk))
      .catch(() => {});
  }

  return deal.toObject();
}

/**
 * STRICT PRIVACY: Returns creator-facing totals only (no recentApproaches, no who-chatted data,
 * and NEVER any hidden AdminInfluencerLog scoring/pricing/under-reporting fields).
 */
export async function getInsightsSummary(userId, month = toMonthKey()) {
  const profile = await getInfluencerForUser(userId);
  const safeMonth = toMonthKey(month);
  const infObjId = new mongoose.Types.ObjectId(String(profile._id));
  const trendMonths = getLastNMonthKeys(6, safeMonth);

  const [
    approachCounters,
    currentMonthDealAgg,
    allTimeDealAgg,
    allTimeReviewAgg,
    trendDealsAgg,
  ] = await Promise.all([
    AdminInfluencerLog.find({ influencerId: infObjId })
      .select("monthKey approachesCount -_id")
      .lean(),
    DealLog.aggregate([
      {
        $match: {
          influencerId: infObjId,
          monthKey: safeMonth,
          status: "completed",
        },
      },
      {
        $group: {
          _id: null,
          dealsDoneCount: { $sum: 1 },
          totalDealValue: { $sum: "$dealAmount" },
        },
      },
    ]),
    DealLog.aggregate([
      {
        $match: {
          influencerId: infObjId,
          status: "completed",
        },
      },
      {
        $group: {
          _id: null,
          dealsDoneCount: { $sum: 1 },
          totalDealValue: { $sum: "$dealAmount" },
        },
      },
    ]),
    Review.aggregate([
      {
        $match: {
          influencerId: infObjId,
          status: "published",
        },
      },
      {
        $group: {
          _id: null,
          totalReviews: { $sum: 1 },
          avgRating: { $avg: "$rating" },
        },
      },
    ]),
    DealLog.aggregate([
      {
        $match: {
          influencerId: infObjId,
          monthKey: { $in: trendMonths },
          status: "completed",
        },
      },
      {
        $group: {
          _id: "$monthKey",
          dealsDoneCount: { $sum: 1 },
          totalDealValue: { $sum: "$dealAmount" },
        },
      },
    ]),
  ]);

  const approachMap = new Map(
    approachCounters.map((r) => [r.monthKey, r.approachesCount || 0])
  );
  const allTimeApproaches = approachCounters.reduce(
    (sum, r) => sum + (r.approachesCount || 0),
    0
  );
  const dealMap = new Map(trendDealsAgg.map((r) => [r._id, r]));

  const monthlyTrend = trendMonths.map((mk) => {
    const dealRow = dealMap.get(mk);
    return {
      monthKey: mk,
      approachesCount: approachMap.get(mk) || 0,
      dealsDoneCount: dealRow?.dealsDoneCount || 0,
      totalDealValue: Number((dealRow?.totalDealValue || 0).toFixed(2)),
    };
  });

  const totalReviews = allTimeReviewAgg[0]?.totalReviews || 0;
  const avgRating =
    totalReviews > 0
      ? Number((allTimeReviewAgg[0]?.avgRating || 0).toFixed(2))
      : 0;

  return {
    monthKey: safeMonth,
    currentMonth: {
      approachesCount: approachMap.get(safeMonth) || 0,
      dealsDoneCount: currentMonthDealAgg[0]?.dealsDoneCount || 0,
      totalDealValue: Number(
        (currentMonthDealAgg[0]?.totalDealValue || 0).toFixed(2)
      ),
    },
    allTime: {
      approachesCount: allTimeApproaches,
      dealsDoneCount: allTimeDealAgg[0]?.dealsDoneCount || 0,
      totalDealValue: Number(
        (allTimeDealAgg[0]?.totalDealValue || 0).toFixed(2)
      ),
      avgRating,
      totalReviews,
    },
    monthlyTrend,
  };
}

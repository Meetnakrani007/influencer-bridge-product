import mongoose from "mongoose";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import AdminInfluencerLog from "../models/AdminInfluencerLog.model.js";
import CollaborationRequest from "../models/CollaborationRequest.model.js";
import DealLog from "../models/DealLog.model.js";
import InfluencerProfile from "../models/InfluencerProfile.model.js";
import Review from "../models/Review.model.js";
import { AppError } from "../utils/AppError.js";
import { getLastNMonthKeys, toMonthKey } from "../utils/monthKey.js";

async function getInfluencerForUser(userId) {
  const profile = await InfluencerProfile.findOne({ userId })
    .select("_id displayName ratingStats")
    .lean();
  if (!profile) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Influencer profile not found");
  }
  return profile;
}

/**
 * Private creator manual deal/note creation.
 * NEVER triggers syncMonthlyAdminLog — completely decoupled from Admin analytics.
 */
export async function createDealLog(userId, payload) {
  const profile = await getInfluencerForUser(userId);
  const completedAt = payload.completedAt
    ? new Date(payload.completedAt)
    : new Date();
  if (Number.isNaN(completedAt.getTime())) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, "Invalid date");
  }

  const monthKey = toMonthKey(completedAt);
  const deal = await DealLog.create({
    influencerId: profile._id,
    brandOrClientName: payload.brandOrClientName,
    notes: payload.notes || "",
    dealAmount: Number(payload.dealAmount || 0),
    deliverableType: payload.deliverableType || "other",
    completedAt,
    monthKey,
    status: payload.status || "note",
  });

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
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Deal note not found");
  }

  const oldMonthKey = deal.monthKey;

  if (payload.brandOrClientName !== undefined) {
    deal.brandOrClientName = payload.brandOrClientName;
  }
  if (payload.notes !== undefined) {
    deal.notes = payload.notes;
  }
  if (payload.dealAmount !== undefined) {
    deal.dealAmount = Number(payload.dealAmount || 0);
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
      throw new AppError(HTTP_STATUS.BAD_REQUEST, "Invalid date");
    }
    deal.completedAt = parsedDate;
    deal.monthKey = toMonthKey(parsedDate);
  }

  await deal.save();

  const monthsToSync = new Set([oldMonthKey, deal.monthKey]);
  for (const mk of monthsToSync) {
    import("./vectorStore.service.js")
      .then((m) => m.syncInfluencerPrivateChunks(profile._id, mk))
      .catch(() => {});
  }

  return deal.toObject();
}

export async function deleteDealLog(userId, dealId) {
  const profile = await getInfluencerForUser(userId);
  const deleted = await DealLog.findOneAndDelete({
    _id: dealId,
    influencerId: profile._id,
  }).lean();

  if (!deleted) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Deal note not found");
  }

  import("./vectorStore.service.js")
    .then((m) => m.syncInfluencerPrivateChunks(profile._id, deleted.monthKey))
    .catch(() => {});

  return { deletedId: String(deleted._id) };
}

/**
 * STRICT PRIVACY: Returns creator-facing totals only (personal notes count, inbound
 * approaches count, and public reviews). Never exposes hidden Admin scoring/pricing.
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
    recentRequests,
  ] = await Promise.all([
    AdminInfluencerLog.find({ influencerId: infObjId })
      .select("monthKey approachesCount -_id")
      .lean(),
    DealLog.aggregate([
      {
        $match: {
          influencerId: infObjId,
          monthKey: safeMonth,
        },
      },
      {
        $group: {
          _id: null,
          notesCount: { $sum: 1 },
          totalDealValue: { $sum: "$dealAmount" },
        },
      },
    ]),
    DealLog.aggregate([
      {
        $match: {
          influencerId: infObjId,
        },
      },
      {
        $group: {
          _id: null,
          notesCount: { $sum: 1 },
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
        },
      },
      {
        $group: {
          _id: "$monthKey",
          notesCount: { $sum: 1 },
          totalDealValue: { $sum: "$dealAmount" },
        },
      },
    ]),
    CollaborationRequest.find({ influencerId: infObjId })
      .populate("userId", "name")
      .sort({ createdAt: -1 })
      .limit(8)
      .select("userId campaignTitle conversationId status createdAt")
      .lean(),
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
      notesCount: dealRow?.notesCount || 0,
      dealsDoneCount: dealRow?.notesCount || 0,
      totalDealValue: Number((dealRow?.totalDealValue || 0).toFixed(2)),
    };
  });

  const totalReviews = allTimeReviewAgg[0]?.totalReviews || 0;
  const avgRating =
    totalReviews > 0
      ? Number((allTimeReviewAgg[0]?.avgRating || 0).toFixed(2))
      : 0;

  const recentApproaches = (recentRequests || []).map((req) => ({
    _id: String(req._id),
    brandName: req.userId?.name || "Business User",
    campaignTitle: req.campaignTitle || "",
    source: req.conversationId ? "Chat Request" : "Campaign Brief",
    status: req.status || "REQUESTED",
    createdAt: req.createdAt,
  }));

  return {
    influencerId: String(profile._id),
    monthKey: safeMonth,
    currentMonth: {
      approachesCount: approachMap.get(safeMonth) || 0,
      notesCount: currentMonthDealAgg[0]?.notesCount || 0,
      dealsDoneCount: currentMonthDealAgg[0]?.notesCount || 0,
      totalDealValue: Number(
        (currentMonthDealAgg[0]?.totalDealValue || 0).toFixed(2)
      ),
    },
    allTime: {
      approachesCount: allTimeApproaches,
      notesCount: allTimeDealAgg[0]?.notesCount || 0,
      dealsDoneCount: allTimeDealAgg[0]?.notesCount || 0,
      totalDealValue: Number(
        (allTimeDealAgg[0]?.totalDealValue || 0).toFixed(2)
      ),
      avgRating,
      totalReviews,
    },
    monthlyTrend,
    recentApproaches,
  };
}

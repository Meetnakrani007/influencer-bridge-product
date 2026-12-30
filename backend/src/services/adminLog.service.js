import mongoose from "mongoose";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import AdminInfluencerLog from "../models/AdminInfluencerLog.model.js";
import DealLog from "../models/DealLog.model.js";
import InfluencerProfile from "../models/InfluencerProfile.model.js";
import Payment from "../models/Payment.model.js";
import Review from "../models/Review.model.js";
import SubscriptionTransaction from "../models/SubscriptionTransaction.model.js";
import { AppError } from "../utils/AppError.js";
import { toMonthKey } from "../utils/monthKey.js";
import {
  getEffectiveRenewalDetails,
  getGlobalPricing,
} from "./subscription.service.js";

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function getMonthDateRange(monthKey) {
  const [yStr, mStr] = monthKey.split("-");
  const year = Number(yStr);
  const monthIdx = Number(mStr) - 1;
  const start = new Date(Date.UTC(year, monthIdx, 1, 0, 0, 0, 0));
  const end = new Date(Date.UTC(year, monthIdx + 1, 1, 0, 0, 0, 0));
  return { start, end };
}

/**
 * STRICTLY ADMIN-ONLY: Computes and upserts the hidden AdminInfluencerLog row
 * for an influencer and monthKey. Never expose these fields to influencers/public.
 */
export async function syncMonthlyAdminLog(
  influencerId,
  monthKey = toMonthKey(),
  globalPriceOverride = null,
  approachesCountOverride = null
) {
  const safeMonth = toMonthKey(monthKey);
  const infObjId = new mongoose.Types.ObjectId(String(influencerId));

  const [existingLog, dealAgg, reviewAgg, globalPricing] = await Promise.all([
    AdminInfluencerLog.findOne({ influencerId: infObjId, monthKey: safeMonth })
      .select("approachesCount")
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
          count: { $sum: 1 },
          totalValue: { $sum: "$dealAmount" },
        },
      },
    ]),
    Review.aggregate([
      {
        $match: {
          influencerId: infObjId,
          monthKey: safeMonth,
          status: "published",
        },
      },
      {
        $group: {
          _id: null,
          reviewsCount: { $sum: 1 },
          completedDealReviewsCount: {
            $sum: { $cond: [{ $eq: ["$dealCompleted", true] }, 1, 0] },
          },
          avgRating: { $avg: "$rating" },
        },
      },
    ]),
    Number.isFinite(globalPriceOverride) && globalPriceOverride > 0
      ? Promise.resolve({ defaultInfluencerMonthlyPrice: globalPriceOverride })
      : getGlobalPricing(),
  ]);

  const approachesCount =
    Number.isFinite(approachesCountOverride) && approachesCountOverride >= 0
      ? Math.round(approachesCountOverride)
      : existingLog?.approachesCount || 0;
  const selfLoggedDealsCount = dealAgg[0]?.count || 0;
  const selfLoggedDealValue = Number((dealAgg[0]?.totalValue || 0).toFixed(2));
  const reviewsCount = reviewAgg[0]?.reviewsCount || 0;
  const completedDealReviewsCount = reviewAgg[0]?.completedDealReviewsCount || 0;
  const avgRating =
    reviewsCount > 0 ? Number((reviewAgg[0]?.avgRating || 0).toFixed(2)) : 0;

  const effectiveDealsCount = Math.max(
    selfLoggedDealsCount,
    completedDealReviewsCount
  );
  const conversionRate = Math.min(
    100,
    Number(((effectiveDealsCount / Math.max(approachesCount, 1)) * 100).toFixed(1))
  );
  const successScore = Math.round(
    0.5 * conversionRate +
      0.3 * ((avgRating / 5) * 100) +
      0.2 * Math.min(100, effectiveDealsCount * 20)
  );
  const underReportingDetected = completedDealReviewsCount > selfLoggedDealsCount;
  const underReportingGap = Math.max(
    0,
    completedDealReviewsCount - selfLoggedDealsCount
  );
  const priceReviewSuggested =
    (effectiveDealsCount >= 3 && avgRating >= 4.0) || successScore >= 70;

  const defaultPrice =
    Number(globalPricing?.defaultInfluencerMonthlyPrice) > 0
      ? Number(globalPricing.defaultInfluencerMonthlyPrice)
      : 999;

  const suggestedNextPrice =
    effectiveDealsCount >= 6 && avgRating >= 4.3
      ? 1999
      : effectiveDealsCount >= 3 && avgRating >= 4.0
        ? 1499
        : defaultPrice;

  const now = new Date();
  const log = await AdminInfluencerLog.findOneAndUpdate(
    { influencerId: infObjId, monthKey: safeMonth },
    {
      $set: {
        approachesCount,
        selfLoggedDealsCount,
        selfLoggedDealValue,
        reviewsCount,
        completedDealReviewsCount,
        avgRating,
        effectiveDealsCount,
        conversionRate,
        successScore,
        underReportingDetected,
        underReportingGap,
        priceReviewSuggested,
        suggestedNextPrice,
        lastSyncedAt: now,
      },
    },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  ).lean();

  import("./vectorStore.service.js")
    .then((m) => m.syncAdminHiddenLogChunk(log))
    .catch(() => {});

  return log;
}

export async function recomputeAllAdminLogs(monthKey = toMonthKey()) {
  const safeMonth = toMonthKey(monthKey);
  const [profiles, globalPricing] = await Promise.all([
    InfluencerProfile.find().select("_id").lean(),
    getGlobalPricing(),
  ]);
  const defaultPrice = globalPricing.defaultInfluencerMonthlyPrice;

  for (const profile of profiles) {
    await syncMonthlyAdminLog(profile._id, safeMonth, defaultPrice);
  }

  return {
    monthKey: safeMonth,
    recomputedCount: profiles.length,
  };
}

export async function getAdminDashboardOverview(monthKey = toMonthKey()) {
  const safeMonth = toMonthKey(monthKey);
  const now = new Date();
  const { start, end } = getMonthDateRange(safeMonth);

  const [
    totalCreators,
    activeCreators,
    expiredCreators,
    pendingPaymentCreators,
    verifiedCreators,
    monthlyTxAgg,
    allTimeTxAgg,
    monthlyLogAgg,
    globalPricing,
  ] = await Promise.all([
    InfluencerProfile.countDocuments(),
    InfluencerProfile.countDocuments({
      subscriptionStatus: "active",
      isVerified: true,
      subscriptionExpiresAt: { $gt: now },
    }),
    InfluencerProfile.countDocuments({
      $or: [
        { subscriptionStatus: "expired" },
        {
          subscriptionStatus: "active",
          subscriptionExpiresAt: { $lte: now },
        },
      ],
    }),
    InfluencerProfile.countDocuments({ subscriptionStatus: "pending_payment" }),
    InfluencerProfile.countDocuments({ isVerified: true }),
    SubscriptionTransaction.aggregate([
      {
        $match: {
          status: "paid",
          createdAt: { $gte: start, $lt: end },
        },
      },
      {
        $group: {
          _id: null,
          revenue: { $sum: "$amount" },
          count: { $sum: 1 },
        },
      },
    ]),
    SubscriptionTransaction.aggregate([
      { $match: { status: "paid" } },
      {
        $group: {
          _id: null,
          revenue: { $sum: "$amount" },
          count: { $sum: 1 },
        },
      },
    ]),
    AdminInfluencerLog.aggregate([
      { $match: { monthKey: safeMonth } },
      {
        $group: {
          _id: null,
          approachesCount: { $sum: "$approachesCount" },
          selfLoggedDealsCount: { $sum: "$selfLoggedDealsCount" },
          selfLoggedDealValue: { $sum: "$selfLoggedDealValue" },
          reviewsCount: { $sum: "$reviewsCount" },
          effectiveDealsCount: { $sum: "$effectiveDealsCount" },
          underReportingAlertsCount: {
            $sum: { $cond: [{ $eq: ["$underReportingDetected", true] }, 1, 0] },
          },
          priceReviewAlertsCount: {
            $sum: { $cond: [{ $eq: ["$priceReviewSuggested", true] }, 1, 0] },
          },
        },
      },
    ]),
    getGlobalPricing(),
  ]);

  const metrics = monthlyLogAgg[0] || {};

  return {
    monthKey: safeMonth,
    defaultInfluencerMonthlyPrice: globalPricing.defaultInfluencerMonthlyPrice,
    creators: {
      total: totalCreators,
      active: activeCreators,
      expired: expiredCreators,
      pendingPayment: pendingPaymentCreators,
      verified: verifiedCreators,
    },
    revenue: {
      monthlySubscriptionRevenue: monthlyTxAgg[0]?.revenue || 0,
      monthlyPaidRenewals: monthlyTxAgg[0]?.count || 0,
      allTimeSubscriptionRevenue: allTimeTxAgg[0]?.revenue || 0,
      allTimePaidRenewals: allTimeTxAgg[0]?.count || 0,
    },
    monthlyTotals: {
      approachesCount: metrics.approachesCount || 0,
      selfLoggedDealsCount: metrics.selfLoggedDealsCount || 0,
      selfLoggedDealValue: Number((metrics.selfLoggedDealValue || 0).toFixed(2)),
      reviewsCount: metrics.reviewsCount || 0,
      effectiveDealsCount: metrics.effectiveDealsCount || 0,
    },
    alerts: {
      underReportingAlertsCount: metrics.underReportingAlertsCount || 0,
      priceReviewAlertsCount: metrics.priceReviewAlertsCount || 0,
    },
  };
}

const CREATOR_SORT_FIELD_MAP = {
  successScore: "log.successScore",
  effectiveDeals: "log.effectiveDealsCount",
  reviewsCount: "log.reviewsCount",
  approachesCount: "log.approachesCount",
  avgRating: "log.avgRating",
};

export async function getAdminDashboardCreators({
  month = toMonthKey(),
  status,
  flaggedOnly,
  priceReviewOnly,
  search,
  sortBy = "successScore",
  page = 1,
  limit = 20,
}) {
  const safeMonth = toMonthKey(month);
  const filter = {};
  if (status) {
    filter.subscriptionStatus = status;
  }
  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    filter.$or = [{ displayName: regex }, { "location.city": regex }];
  }

  const [profiles, logs, globalPricing] = await Promise.all([
    InfluencerProfile.find(filter)
      .select("-profileEmbedding")
      .populate("userId", "name email phone isActive")
      .lean(),
    AdminInfluencerLog.find({ monthKey: safeMonth }).lean(),
    getGlobalPricing(),
  ]);

  const logByCreatorId = new Map(logs.map((l) => [String(l.influencerId), l]));
  const defaultPrice = globalPricing.defaultInfluencerMonthlyPrice;

  let merged = profiles.map((p) => {
    const log = logByCreatorId.get(String(p._id)) || {
      monthKey: safeMonth,
      approachesCount: 0,
      selfLoggedDealsCount: 0,
      selfLoggedDealValue: 0,
      reviewsCount: 0,
      completedDealReviewsCount: 0,
      avgRating: 0,
      effectiveDealsCount: 0,
      conversionRate: 0,
      successScore: 0,
      underReportingDetected: false,
      underReportingGap: 0,
      priceReviewSuggested: false,
      suggestedNextPrice: defaultPrice,
      lastSyncedAt: null,
    };

    const customAmt = Number(p?.customPricing?.nextCycleAmount);
    const hasCustomPrice = Number.isFinite(customAmt) && customAmt > 0;

    return {
      _id: p._id,
      userId: p.userId,
      displayName: p.displayName,
      city: p.location?.city || "",
      niches: p.niches || [],
      maxFollowers: p.maxFollowers || 0,
      isVerified: Boolean(p.isVerified),
      isActive: Boolean(p.isActive),
      subscriptionStatus: p.subscriptionStatus || "pending_payment",
      subscriptionExpiresAt: p.subscriptionExpiresAt || null,
      billingCycleNumber: p.billingCycleNumber || 1,
      ratingStats: p.ratingStats || { average: 0, count: 0 },
      customPricing: p.customPricing || {
        nextCycleAmount: null,
        reason: "",
        resetAfterPayment: false,
      },
      nextPayableAmount: hasCustomPrice ? customAmt : defaultPrice,
      wasCustomPrice: hasCustomPrice,
      defaultMonthlyPrice: defaultPrice,
      // Spread key hidden metrics both nested and top-level for convenient dashboard/Postman inspection
      monthlyLog: log,
      approachesCount: log.approachesCount,
      selfLoggedDealsCount: log.selfLoggedDealsCount,
      selfLoggedDealValue: log.selfLoggedDealValue,
      reviewsCount: log.reviewsCount,
      completedDealReviewsCount: log.completedDealReviewsCount,
      avgRating: log.avgRating,
      effectiveDealsCount: log.effectiveDealsCount,
      conversionRate: log.conversionRate,
      successScore: log.successScore,
      underReportingDetected: Boolean(log.underReportingDetected),
      underReportingGap: log.underReportingGap || 0,
      priceReviewSuggested: Boolean(log.priceReviewSuggested),
      suggestedNextPrice: log.suggestedNextPrice ?? defaultPrice,
    };
  });

  if (flaggedOnly === true) {
    merged = merged.filter((item) => item.underReportingDetected === true);
  }
  if (priceReviewOnly === true) {
    merged = merged.filter((item) => item.priceReviewSuggested === true);
  }

  const sortField = CREATOR_SORT_FIELD_MAP[sortBy]
    ? sortBy === "effectiveDeals"
      ? "effectiveDealsCount"
      : sortBy
    : "successScore";

  merged.sort((a, b) => {
    const diff = Number(b[sortField] || 0) - Number(a[sortField] || 0);
    if (diff !== 0) return diff;
    return Number(b.maxFollowers || 0) - Number(a.maxFollowers || 0);
  });

  const totalItems = merged.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / limit));
  const startIdx = (page - 1) * limit;
  const items = merged.slice(startIdx, startIdx + limit);

  return {
    monthKey: safeMonth,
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

export async function getAdminInfluencerLogs(influencerId) {
  const profile = await InfluencerProfile.findById(influencerId)
    .select("-profileEmbedding")
    .populate("userId", "name email phone isActive createdAt")
    .lean();

  if (!profile) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Influencer profile not found");
  }

  const [pricing, monthlyLogs, dealLogs, reviews, transactions, payments] =
    await Promise.all([
      getEffectiveRenewalDetails(profile),
      AdminInfluencerLog.find({ influencerId: profile._id })
        .sort({ monthKey: -1 })
        .lean(),
      DealLog.find({ influencerId: profile._id })
        .sort({ monthKey: -1, completedAt: -1 })
        .lean(),
      Review.find({ influencerId: profile._id })
        .populate("reviewerId", "name email")
        .sort({ createdAt: -1 })
        .lean(),
      SubscriptionTransaction.find({ influencerId: profile._id })
        .sort({ createdAt: -1 })
        .lean(),
      Payment.find({ userId: profile.userId?._id || profile.userId })
        .sort({ createdAt: -1 })
        .lean(),
    ]);

  return {
    creator: profile,
    subscriptionInfo: {
      planType: profile.planType || "monthly",
      subscriptionStatus: profile.subscriptionStatus || "pending_payment",
      isVerified: Boolean(profile.isVerified),
      subscriptionStartedAt: profile.subscriptionStartedAt || null,
      subscriptionExpiresAt: profile.subscriptionExpiresAt || null,
      billingCycleNumber: profile.billingCycleNumber || 1,
      nextPayableAmount: pricing.amount,
      wasCustomPrice: pricing.wasCustomPrice,
      defaultMonthlyPrice: pricing.defaultPrice,
      customPricing: profile.customPricing || null,
      renewalNotifications: profile.renewalNotifications || null,
    },
    monthlyLogs,
    dealLogs,
    reviews,
    transactions,
    onboardingPayments: payments,
  };
}

import mongoose from "mongoose";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import AdminInfluencerLog from "../models/AdminInfluencerLog.model.js";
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
 * 100% from approach counters & published User Reviews (NEVER reads creator DealLog).
 */
export async function syncMonthlyAdminLog(
  influencerId,
  monthKey = toMonthKey(),
  globalPriceOverride = null,
  approachesCountOverride = null
) {
  const safeMonth = toMonthKey(monthKey);
  const infObjId = new mongoose.Types.ObjectId(String(influencerId));

  const [existingLog, reviewAgg, globalPricing] = await Promise.all([
    AdminInfluencerLog.findOne({ influencerId: infObjId, monthKey: safeMonth })
      .select("approachesCount")
      .lean(),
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
          completedDealReviewsCount: { $sum: 1 },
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
  const reviewsCount = reviewAgg[0]?.reviewsCount || 0;
  const completedDealReviewsCount = reviewAgg[0]?.completedDealReviewsCount || 0;
  const reviewDealsCount = completedDealReviewsCount;
  const effectiveDealsCount = reviewDealsCount;
  const avgRating =
    reviewsCount > 0 ? Number((reviewAgg[0]?.avgRating || 0).toFixed(2)) : 0;

  const conversionRate = Math.min(
    100,
    Number(((reviewDealsCount / Math.max(approachesCount, 1)) * 100).toFixed(1))
  );
  const successScore = Math.round(
    0.5 * conversionRate +
      0.3 * ((avgRating / 5) * 100) +
      0.2 * Math.min(100, reviewDealsCount * 20)
  );
  const priceReviewSuggested =
    (reviewDealsCount >= 3 && avgRating >= 4.0) || successScore >= 70;

  const defaultPrice =
    Number(globalPricing?.defaultInfluencerMonthlyPrice) > 0
      ? Number(globalPricing.defaultInfluencerMonthlyPrice)
      : 999;

  const suggestedNextPrice =
    reviewDealsCount >= 6 && avgRating >= 4.3
      ? 1999
      : reviewDealsCount >= 3 && avgRating >= 4.0
        ? 1499
        : defaultPrice;

  const now = new Date();
  const log = await AdminInfluencerLog.findOneAndUpdate(
    { influencerId: infObjId, monthKey: safeMonth },
    {
      $set: {
        approachesCount,
        reviewsCount,
        completedDealReviewsCount,
        reviewDealsCount,
        effectiveDealsCount,
        avgRating,
        conversionRate,
        successScore,
        priceReviewSuggested,
        suggestedNextPrice,
        lastSyncedAt: now,
      },
    },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  ).lean();

  import("./vectorStore.service.js")
    .then((m) =>
      m.scheduleAdminVectorRefresh({
        influencerId: log.influencerId,
        monthKey: safeMonth,
      })
    )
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
          reviewsCount: { $sum: "$reviewsCount" },
          reviewDealsCount: { $sum: "$completedDealReviewsCount" },
          priceReviewAlertsCount: {
            $sum: { $cond: [{ $eq: ["$priceReviewSuggested", true] }, 1, 0] },
          },
        },
      },
    ]),
    getGlobalPricing(),
  ]);

  const metrics = monthlyLogAgg[0] || {};
  const totalApproachesThisMonth = metrics.approachesCount || 0;
  const totalReviewsThisMonth = metrics.reviewsCount || 0;
  const totalReviewDealsThisMonth = metrics.reviewDealsCount || 0;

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
    totalApproachesThisMonth,
    totalReviewsThisMonth,
    totalReviewDealsThisMonth,
    monthlyTotals: {
      approachesCount: totalApproachesThisMonth,
      reviewsCount: totalReviewsThisMonth,
      reviewDealsCount: totalReviewDealsThisMonth,
      effectiveDealsCount: totalReviewDealsThisMonth,
    },
    alerts: {
      priceReviewAlertsCount: metrics.priceReviewAlertsCount || 0,
    },
  };
}

const CREATOR_SORT_FIELD_MAP = {
  successScore: "successScore",
  effectiveDeals: "reviewDealsCount",
  reviewsCount: "reviewsCount",
  approachesCount: "approachesCount",
  avgRating: "avgRating",
};

export async function getAdminDashboardCreators({
  month = toMonthKey(),
  status,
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
      reviewsCount: 0,
      completedDealReviewsCount: 0,
      reviewDealsCount: 0,
      avgRating: 0,
      effectiveDealsCount: 0,
      conversionRate: 0,
      successScore: 0,
      priceReviewSuggested: false,
      suggestedNextPrice: defaultPrice,
      lastSyncedAt: null,
    };

    const reviewDealsCount =
      log.reviewDealsCount ?? log.completedDealReviewsCount ?? 0;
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
      monthlyLog: {
        ...log,
        reviewDealsCount,
        effectiveDealsCount: reviewDealsCount,
      },
      approachesCount: log.approachesCount || 0,
      reviewsCount: log.reviewsCount || 0,
      completedDealReviewsCount: log.completedDealReviewsCount || 0,
      reviewDealsCount,
      avgRating: log.avgRating || 0,
      effectiveDealsCount: reviewDealsCount,
      conversionRate: log.conversionRate || 0,
      successScore: log.successScore || 0,
      priceReviewSuggested: Boolean(log.priceReviewSuggested),
      suggestedNextPrice: log.suggestedNextPrice ?? defaultPrice,
    };
  });

  if (priceReviewOnly === true) {
    merged = merged.filter((item) => item.priceReviewSuggested === true);
  }

  const sortField = CREATOR_SORT_FIELD_MAP[sortBy] || "successScore";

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

/**
 * STRICTLY REVIEW-BASED: Never returns creator personal DealLog notes.
 */
export async function getAdminInfluencerLogs(influencerId) {
  const profile = await InfluencerProfile.findById(influencerId)
    .select("-profileEmbedding")
    .populate("userId", "name email phone isActive createdAt")
    .lean();

  if (!profile) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Influencer profile not found");
  }

  const [pricing, monthlyLogs, reviews, transactions, payments] =
    await Promise.all([
      getEffectiveRenewalDetails(profile),
      AdminInfluencerLog.find({ influencerId: profile._id })
        .sort({ monthKey: -1 })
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
    monthlyLogs: monthlyLogs.map((l) => ({
      ...l,
      reviewDealsCount: l.reviewDealsCount ?? l.completedDealReviewsCount ?? 0,
      effectiveDealsCount: l.reviewDealsCount ?? l.completedDealReviewsCount ?? 0,
    })),
    reviews,
    transactions,
    onboardingPayments: payments,
  };
}

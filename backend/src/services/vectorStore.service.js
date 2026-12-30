import { env } from "../config/env.js";
import AdminInfluencerLog from "../models/AdminInfluencerLog.model.js";
import BotVectorChunk from "../models/BotVectorChunk.model.js";
import CollaborationRequest from "../models/CollaborationRequest.model.js";
import DealLog from "../models/DealLog.model.js";
import InfluencerProfile from "../models/InfluencerProfile.model.js";
import Review from "../models/Review.model.js";
import User from "../models/User.model.js";
import { toMonthKey } from "../utils/monthKey.js";
import {
  buildBotCacheKey,
  getBotCache,
  invalidateBotCache,
  setBotCache,
} from "./cache.service.js";
import {
  computeContentHash,
  cosineSimilarity,
  embedText,
  extractKeywords,
} from "./embedding.service.js";
import { getEffectiveRenewalDetails } from "./subscription.service.js";

export async function upsertVectorChunk({
  chunkKey,
  title,
  content,
  category,
  visibilityScope,
  allowedRoles,
  ownerId = null,
  sourceModel = null,
  sourceId = null,
  monthKey = null,
  metadata = {},
}) {
  const cleanContent = String(content || "").trim();
  const contentHash = computeContentHash(`${title}\n${cleanContent}`);

  const existing = await BotVectorChunk.findOne({ chunkKey })
    .select("contentHash visibilityScope allowedRoles ownerId metadata")
    .lean();

  if (existing && existing.contentHash === contentHash) {
    return { chunkKey, skipped: true };
  }

  const embedding = await embedText(`${title}\n${cleanContent}`);
  const keywords = extractKeywords(`${title} ${cleanContent}`);

  await BotVectorChunk.findOneAndUpdate(
    { chunkKey },
    {
      $set: {
        title,
        content: cleanContent,
        contentHash,
        category,
        visibilityScope,
        allowedRoles,
        ownerId: ownerId || null,
        sourceModel,
        sourceId: sourceId || null,
        monthKey: monthKey || null,
        metadata,
        embedding,
        keywords,
      },
    },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  );

  invalidateBotCache();
  return { chunkKey, skipped: false };
}

export async function deleteVectorChunk(chunkKey) {
  const res = await BotVectorChunk.deleteOne({ chunkKey });
  if (res.deletedCount > 0) {
    invalidateBotCache();
  }
  return res.deletedCount > 0;
}

export async function seedRolePolicyKnowledgeBase() {
  const policies = [
    // Public / Business guide
    {
      chunkKey: "policy:public:business_free_discovery",
      title: "Free Forever Business Tier & Verified Creator Discovery",
      content:
        "Businesses and promoters use InfluencerBridge free forever (₹0). You can browse and search ONLY active, verified creators whose monthly subscription is active and unexpired. Filter by city, serviceable cities, niche, promotion mode (PHYSICAL_VISIT or ONLINE), follower count, and fast-reply badges.",
      category: "policy",
      visibilityScope: "business_guide",
      allowedRoles: ["business", "user", "influencer", "admin"],
    },
    {
      chunkKey: "policy:public:briefs_chat_reviews",
      title: "Campaign Briefs, 24-Hr Anti-Spam Chat & Verified Reviews",
      content:
        "Businesses send campaign briefs and chat 1-on-1 once unlocked (INSTANT or AFTER_ACCEPT). While awaiting a creator reply, a business may send only 1 follow-up after 24 hours. Abusive messages are blocked pre-save with 3-strike moderation. Reviews (1–5 stars, 1 per creator per month) require a prior collaboration request or chat interaction.",
      category: "policy",
      visibilityScope: "public_guide",
      allowedRoles: ["business", "user", "influencer", "admin"],
    },
    // Influencer guide
    {
      chunkKey: "policy:influencer:monthly_subscription",
      title: "Monthly ₹999 Creator Subscription, Expiry & Renewal",
      content:
        "Influencer listings run on a 30-day monthly subscription (default ₹999/month unless an admin assigns custom next-cycle pricing). When a cycle expires, your verified badge is removed and your profile is hidden from public search until renewed. You receive up to 3 renewal notices per cycle (7d_before, 3d_before, expired) and can reactivate anytime via Activate Now (/subscription/status and /subscription/renew).",
      category: "policy",
      visibilityScope: "influencer_guide",
      allowedRoles: ["influencer", "admin"],
    },
    {
      chunkKey: "policy:influencer:insights_and_deals",
      title: "Creator Insights & Self-Reported Deal Logs (Edit-Only)",
      content:
        "Active creators can log completed brand deals with brand/client name, amount, deliverable type, and date via /insights/deals. Once added, a logged deal cannot be deleted — only edited. Your Insights summary (/insights/summary) shows monthly and all-time approachesCount, dealsDoneCount, totalDealValue, rating averages, and a 6-month trend.",
      category: "policy",
      visibilityScope: "influencer_guide",
      allowedRoles: ["influencer", "admin"],
    },
    // Admin guide
    {
      chunkKey: "policy:admin:pricing_and_cron",
      title: "Admin Global/Custom Pricing & Subscription Cron Sweep",
      content:
        "Admins configure defaultInfluencerMonthlyPrice (default ₹999) via PATCH /api/v1/admin/pricing/global and per-creator overrides via PATCH /api/v1/admin/influencers/:id/custom-price (with optional resetAfterPayment). Clearing nextCycleAmount reverts a creator to default ₹999. POST /api/v1/internal/cron/subscription-sweep (x-cron-secret) bulk-expires overdue creators and sends capped 3-step renewal notifications.",
      category: "policy",
      visibilityScope: "admin_guide",
      allowedRoles: ["admin"],
    },
    {
      chunkKey: "policy:admin:hidden_logs_scoring",
      title: "Hidden AdminInfluencerLog Metrics & Under-Reporting Detection",
      content:
        "Strictly hidden AdminInfluencerLog documents track approachesCount, selfLoggedDealsCount, selfLoggedDealValue, reviewsCount, completedDealReviewsCount, avgRating, effectiveDealsCount = max(selfLoggedDealsCount, completedDealReviewsCount), conversionRate, and successScore (50% conversion + 30% rating + 20% volume). underReportingDetected is true when completedDealReviewsCount > selfLoggedDealsCount (gap = completedDealReviewsCount - selfLoggedDealsCount). priceReviewSuggested triggers when (effectiveDealsCount >= 3 and avgRating >= 4.0) or successScore >= 70; suggestedNextPrice is ₹1999 (6+ deals & 4.3+), ₹1499 (3+ deals & 4.0+), else default ₹999.",
      category: "policy",
      visibilityScope: "admin_guide",
      allowedRoles: ["admin"],
    },
  ];

  let updated = 0;
  for (const p of policies) {
    const res = await upsertVectorChunk(p);
    if (!res.skipped) updated += 1;
  }
  return { count: policies.length, updated };
}

export async function syncCreatorPublicChunk(influencerInput) {
  const inf =
    influencerInput && influencerInput._id && influencerInput.displayName
      ? influencerInput
      : await InfluencerProfile.findById(influencerInput)
          .select("-profileEmbedding")
          .lean();

  if (!inf) return false;

  const chunkKey = `creator_public:${inf._id}`;
  const isPubliclyVisible =
    inf.isActive === true &&
    inf.isVerified === true &&
    inf.subscriptionStatus === "active" &&
    inf.subscriptionExpiresAt &&
    new Date(inf.subscriptionExpiresAt).getTime() > Date.now();

  if (!isPubliclyVisible) {
    await deleteVectorChunk(chunkKey);
    return false;
  }

  const platformsText = (inf.platforms || [])
    .map((p) => `${p.name} @${p.handle} (${p.followers} followers)`)
    .join(", ");

  await upsertVectorChunk({
    chunkKey,
    title: `${inf.displayName} — Verified Creator (${inf.location?.city || "India"})`,
    content: `Verified active creator ${inf.displayName} based in ${inf.location?.city || ""}, ${inf.location?.state || ""}. Serviceable cities: ${(inf.location?.serviceableCities || []).join(", ")}. Niches: ${(inf.niches || []).join(", ")}. Promotion modes: ${(inf.promotionModes || []).join(", ")}. Max followers: ${inf.maxFollowers || 0}. Platforms: ${platformsText}. Starting price: ₹${inf.startingPriceINR || 0}. Rating: ${inf.ratingStats?.average || 0}/5 (${inf.ratingStats?.count || 0} reviews). Bio: ${inf.bio || ""}`,
    category: "creator_profile",
    visibilityScope: "public_creator",
    allowedRoles: ["business", "user", "influencer", "admin"],
    ownerId: null,
    sourceModel: "InfluencerProfile",
    sourceId: inf._id,
    metadata: {
      influencerId: String(inf._id),
      city: inf.location?.city || "",
      subscriptionStatus: inf.subscriptionStatus,
      isVerified: Boolean(inf.isVerified),
      maxFollowers: inf.maxFollowers || 0,
      avgRating: inf.ratingStats?.average || 0,
    },
  });

  return true;
}

export async function syncInfluencerPrivateChunks(
  influencerId,
  monthKey = toMonthKey()
) {
  const inf = await InfluencerProfile.findById(influencerId)
    .select(
      "_id userId displayName subscriptionStatus isVerified subscriptionExpiresAt billingCycleNumber customPricing renewalNotifications ratingStats"
    )
    .lean();

  if (!inf) return false;

  const safeMonth = toMonthKey(monthKey);
  const [pricing, deals, approachRow] = await Promise.all([
    getEffectiveRenewalDetails(inf),
    DealLog.find({ influencerId: inf._id, monthKey: safeMonth }).lean(),
    AdminInfluencerLog.findOne({ influencerId: inf._id, monthKey: safeMonth })
      .select("approachesCount -_id")
      .lean(),
  ]);

  const approachesCount = approachRow?.approachesCount || 0;
  const completedDeals = deals.filter((d) => d.status === "completed");
  const totalDealValue = completedDeals.reduce(
    (sum, d) => sum + Number(d.dealAmount || 0),
    0
  );
  const dealsList = completedDeals
    .slice(0, 15)
    .map((d) => `${d.brandOrClientName} (₹${d.dealAmount}, ${d.deliverableType})`)
    .join("; ");

  // Subscription private chunk (accessible even when expired so expired creator sees renewal info)
  await upsertVectorChunk({
    chunkKey: `inf_sub:${inf._id}`,
    title: `My Subscription Status (${inf.displayName})`,
    content: `Creator ${inf.displayName} monthly subscription status is ${inf.subscriptionStatus}. Verified: ${inf.isVerified}. Expires at: ${inf.subscriptionExpiresAt ? new Date(inf.subscriptionExpiresAt).toISOString() : "none"}. Billing cycle: ${inf.billingCycleNumber || 1}. Next payable renewal amount: ₹${pricing.amount} (${pricing.wasCustomPrice ? `custom price: ${pricing.reason}` : "standard default"}). Notifications sent this cycle: ${inf.renewalNotifications?.sentCount || 0}/3.`,
    category: "subscription",
    visibilityScope: "influencer_guide",
    allowedRoles: ["influencer", "admin"],
    ownerId: inf.userId,
    sourceModel: "InfluencerProfile",
    sourceId: inf._id,
    metadata: {
      influencerId: String(inf._id),
      subscriptionStatus: inf.subscriptionStatus,
      nextPayableAmount: pricing.amount,
      wasCustomPrice: pricing.wasCustomPrice,
    },
  });

  // Private insights & deals chunk (STRICTLY NO hidden admin metrics!)
  await upsertVectorChunk({
    chunkKey: `inf_insights:${inf._id}:${safeMonth}`,
    title: `My Insights & Logged Deals — ${safeMonth}`,
    content: `For ${safeMonth}, ${inf.displayName} received ${approachesCount} approaches, logged ${completedDeals.length} completed deals worth ₹${totalDealValue}. Rating: ${inf.ratingStats?.average || 0}/5 (${inf.ratingStats?.count || 0} reviews). Logged deals: ${dealsList || "none logged yet"}.`,
    category: "insights_summary",
    visibilityScope: "influencer_private",
    allowedRoles: ["influencer", "admin"],
    ownerId: inf.userId,
    sourceModel: "DealLog",
    sourceId: inf._id,
    monthKey: safeMonth,
    metadata: {
      influencerId: String(inf._id),
      approachesCount,
      dealsDoneCount: completedDeals.length,
      totalDealValue,
    },
  });

  return true;
}

export async function syncBusinessPrivateChunks(businessUserId) {
  const user = await User.findById(businessUserId).select("_id name role").lean();
  if (!user) return false;

  const [requests, reviews] = await Promise.all([
    CollaborationRequest.find({ userId: user._id })
      .populate("influencerId", "displayName")
      .sort({ createdAt: -1 })
      .limit(15)
      .lean(),
    Review.find({ reviewerId: user._id })
      .populate("influencerId", "displayName")
      .sort({ createdAt: -1 })
      .limit(15)
      .lean(),
  ]);

  const reqSummary = requests
    .map((r) => `${r.influencerId?.displayName || "Creator"} (${r.status})`)
    .join("; ");
  const revSummary = reviews
    .map(
      (r) =>
        `${r.influencerId?.displayName || "Creator"}: ${r.rating}/5 (${r.dealCompleted ? "deal completed" : "no deal"})`
    )
    .join("; ");

  await upsertVectorChunk({
    chunkKey: `biz_private:${user._id}`,
    title: `My Business Activity (${user.name})`,
    content: `Business ${user.name} has sent ${requests.length} collaboration request(s): ${reqSummary || "none"}. Submitted ${reviews.length} review(s): ${revSummary || "none"}.`,
    category: "approach_log",
    visibilityScope: "business_private",
    allowedRoles: ["business", "user", "admin"],
    ownerId: user._id,
    sourceModel: "User",
    sourceId: user._id,
    metadata: {
      requestsCount: requests.length,
      reviewsCount: reviews.length,
    },
  });

  return true;
}

export async function syncAdminHiddenLogChunk(adminLogDoc) {
  if (!adminLogDoc?.influencerId) return false;
  const inf = await InfluencerProfile.findById(adminLogDoc.influencerId)
    .select("displayName userId location.city subscriptionStatus customPricing")
    .lean();

  const name = inf?.displayName || String(adminLogDoc.influencerId);
  const safeMonth = adminLogDoc.monthKey || toMonthKey();

  await upsertVectorChunk({
    chunkKey: `admin_hidden_log:${adminLogDoc.influencerId}:${safeMonth}`,
    title: `[ADMIN HIDDEN] ${name} — ${safeMonth} Performance & Pricing Audit`,
    content: `Hidden admin log for ${name} (${safeMonth}, city: ${inf?.location?.city || "n/a"}, status: ${inf?.subscriptionStatus || "n/a"}): approachesCount=${adminLogDoc.approachesCount}, selfLoggedDealsCount=${adminLogDoc.selfLoggedDealsCount}, selfLoggedDealValue=₹${adminLogDoc.selfLoggedDealValue}, reviewsCount=${adminLogDoc.reviewsCount}, completedDealReviewsCount=${adminLogDoc.completedDealReviewsCount}, avgRating=${adminLogDoc.avgRating}, effectiveDealsCount=${adminLogDoc.effectiveDealsCount}, conversionRate=${adminLogDoc.conversionRate}%, successScore=${adminLogDoc.successScore}. underReportingDetected=${adminLogDoc.underReportingDetected}, underReportingGap=${adminLogDoc.underReportingGap}. priceReviewSuggested=${adminLogDoc.priceReviewSuggested}, suggestedNextPrice=₹${adminLogDoc.suggestedNextPrice}.`,
    category: "admin_hidden_log",
    visibilityScope: "admin_hidden",
    allowedRoles: ["admin"],
    ownerId: null,
    sourceModel: "AdminInfluencerLog",
    sourceId: adminLogDoc._id || null,
    monthKey: safeMonth,
    metadata: {
      influencerId: String(adminLogDoc.influencerId),
      displayName: name,
      subscriptionStatus: inf?.subscriptionStatus || null,
      underReportingDetected: Boolean(adminLogDoc.underReportingDetected),
      underReportingGap: adminLogDoc.underReportingGap || 0,
      priceReviewSuggested: Boolean(adminLogDoc.priceReviewSuggested),
      suggestedNextPrice: adminLogDoc.suggestedNextPrice || 999,
      successScore: adminLogDoc.successScore || 0,
      effectiveDealsCount: adminLogDoc.effectiveDealsCount || 0,
    },
  });

  return true;
}

export async function reindexAllVectorChunks(monthKey = toMonthKey()) {
  const safeMonth = toMonthKey(monthKey);
  await seedRolePolicyKnowledgeBase();

  const [profiles, bizUsers, adminLogs] = await Promise.all([
    InfluencerProfile.find().select("-profileEmbedding").lean(),
    User.find({ role: "BUSINESS" }).select("_id").lean(),
    AdminInfluencerLog.find().lean(),
  ]);

  for (const inf of profiles) {
    await syncCreatorPublicChunk(inf);
    await syncInfluencerPrivateChunks(inf._id, safeMonth);
  }
  for (const biz of bizUsers) {
    await syncBusinessPrivateChunks(biz._id);
  }
  for (const log of adminLogs) {
    await syncAdminHiddenLogChunk(log);
  }

  const stats = await getVectorStoreStats();
  return {
    totalIndexed: stats.totalChunks,
    byScope: stats.byScope,
    byCategory: stats.byCategory,
  };
}

export async function getVectorStoreStats() {
  const [scopeAgg, catAgg, totalChunks] = await Promise.all([
    BotVectorChunk.aggregate([
      { $group: { _id: "$visibilityScope", count: { $sum: 1 } } },
    ]),
    BotVectorChunk.aggregate([
      { $group: { _id: "$category", count: { $sum: 1 } } },
    ]),
    BotVectorChunk.countDocuments(),
  ]);

  return {
    totalChunks,
    byScope: Object.fromEntries(scopeAgg.map((r) => [r._id, r.count])),
    byCategory: Object.fromEntries(catAgg.map((r) => [r._id, r.count])),
  };
}

function buildRoleFilter({ user, isExpiredInfluencer = false }) {
  const role = String(user?.role || "business").toLowerCase();

  if (role === "admin") {
    return {
      appliedRoleScope: "admin_full",
      mongoFilter: { allowedRoles: "admin" },
    };
  }

  if (role === "influencer") {
    if (isExpiredInfluencer) {
      return {
        appliedRoleScope: "influencer_expired_restricted",
        mongoFilter: {
          allowedRoles: "influencer",
          visibilityScope: "influencer_guide",
          $or: [{ ownerId: null }, { ownerId: user.userId }],
        },
      };
    }
    return {
      appliedRoleScope: "influencer_active",
      mongoFilter: {
        allowedRoles: "influencer",
        visibilityScope: {
          $in: [
            "public_guide",
            "influencer_guide",
            "public_creator",
            "influencer_private",
          ],
        },
        $or: [{ ownerId: null }, { ownerId: user.userId }],
      },
    };
  }

  // business / user
  return {
    appliedRoleScope: "business_standard",
    mongoFilter: {
      allowedRoles: { $in: ["business", "user"] },
      visibilityScope: {
        $in: [
          "public_guide",
          "business_guide",
          "public_creator",
          "business_private",
        ],
      },
      $or: [{ ownerId: null }, { ownerId: user.userId }],
    },
  };
}

export async function retrieveRoleScopedContext({
  user,
  query,
  topK = 5,
  monthKey = null,
}) {
  const role = String(user?.role || "business").toLowerCase();
  let isExpiredInfluencer = false;

  if (role === "influencer") {
    const inf = await InfluencerProfile.findOne({ userId: user.userId })
      .select("subscriptionStatus isVerified subscriptionExpiresAt")
      .lean();
    const active =
      inf &&
      inf.subscriptionStatus === "active" &&
      inf.isVerified === true &&
      inf.subscriptionExpiresAt &&
      new Date(inf.subscriptionExpiresAt).getTime() > Date.now();
    isExpiredInfluencer = !active;
  }

  const cacheKey = buildBotCacheKey({
    role: isExpiredInfluencer ? "influencer_expired" : role,
    userId: user.userId,
    query,
    monthKey: monthKey || "",
  });

  const cached = getBotCache(cacheKey);
  if (cached) {
    return { ...cached, cacheHit: true };
  }

  const { appliedRoleScope, mongoFilter } = buildRoleFilter({
    user,
    isExpiredInfluencer,
  });
  const finalFilter = { ...mongoFilter };
  if (monthKey) {
    finalFilter.$and = [
      { $or: [{ monthKey: null }, { monthKey: toMonthKey(monthKey) }] },
    ];
  }

  const queryVec = await embedText(query);
  const queryKeywords = new Set(extractKeywords(query, 24));

  const candidates = await BotVectorChunk.find(finalFilter).lean();

  const scored = candidates.map((chunk) => {
    const cos = cosineSimilarity(queryVec, chunk.embedding);
    let kwHits = 0;
    const hay = `${chunk.title} ${chunk.content}`.toLowerCase();
    for (const kw of queryKeywords) {
      if (hay.includes(kw)) kwHits += 1;
    }
    const kwBoost =
      queryKeywords.size > 0 ? (kwHits / queryKeywords.size) * 0.45 : 0;
    const score = Number(Math.min(1, Math.max(0, cos + kwBoost)).toFixed(4));
    return {
      chunkKey: chunk.chunkKey,
      title: chunk.title,
      category: chunk.category,
      visibilityScope: chunk.visibilityScope,
      score,
      content: chunk.content,
    };
  });

  scored.sort((a, b) => b.score - a.score);
  const safeTopK = Math.max(1, Math.min(20, Number(topK) || 5));
  const chunks = scored.slice(0, safeTopK);

  const result = {
    appliedRoleScope,
    totalCandidates: candidates.length,
    chunks,
  };
  setBotCache(cacheKey, result);
  return { ...result, cacheHit: false };
}

export async function answerRoleScopedQuery({
  user,
  query,
  topK = 5,
  monthKey = null,
}) {
  const retrieved = await retrieveRoleScopedContext({
    user,
    query,
    topK,
    monthKey,
  });

  const chunks = retrieved.chunks || [];
  let answer = "";
  let usedFallback = true;

  // Optional zero-cost local AI microservice forwarding (never calls paid LLM APIs)
  if (env.AI_SERVICE_URL && env.INTERNAL_API_KEY) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    try {
      const resp = await fetch(
        `${env.AI_SERVICE_URL.replace(/\/+$/, "")}/internal/rag/synthesize`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-internal-api-key": env.INTERNAL_API_KEY,
          },
          body: JSON.stringify({
            query,
            role: String(user.role).toLowerCase(),
            contextChunks: chunks,
          }),
          signal: controller.signal,
        }
      );
      if (resp.ok) {
        const json = await resp.json();
        if (json?.data?.answer || json?.answer) {
          answer = json?.data?.answer || json?.answer;
          usedFallback = false;
        }
      }
    } catch {
      // Fall back gracefully to deterministic synthesis below
    } finally {
      clearTimeout(timer);
    }
  }

  if (!answer) {
    if (chunks.length === 0) {
      answer =
        "I do not have any matching information available for your account scope. Please feel free to ask another question.";
    } else {
      const summaryLines = chunks
        .slice(0, 3)
        .map((c) => `• ${c.title}: ${c.content}`);
      answer = `Here is what I found for your query:\n\n${summaryLines.join("\n\n")}`;
    }
  }

  return {
    answer,
    roleScope: retrieved.appliedRoleScope,
    sources: chunks,
    usedFallback,
  };
}

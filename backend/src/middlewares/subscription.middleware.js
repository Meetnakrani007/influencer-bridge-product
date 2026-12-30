import { ROLES } from "../constants/roles.js";
import InfluencerProfile from "../models/InfluencerProfile.model.js";
import {
  getSubStatusCache,
  invalidateAllSearchCaches,
  setSubStatusCache,
} from "../services/cache.service.js";
import {
  buildSubCacheEntry,
  buildSubscriptionExpiredResponse,
  clearInfluencerSubCache,
  getEffectiveRenewalPrice,
} from "../services/subscription.service.js";

/**
 * Zero-DB fast-path subscription guard for INFLUENCER routes.
 * Non-influencers (BUSINESS / ADMIN) bypass immediately.
 */
export async function requireActiveInfluencerSubscription(req, res, next) {
  if (!req.user || req.user.role !== ROLES.INFLUENCER) {
    return next();
  }

  const nowMs = Date.now();
  const cacheKey = req.user.influencerId || req.user.userId;

  // 1. Check in-process LRU cache (0 DB hits)
  const cached = getSubStatusCache(cacheKey);
  if (cached) {
    const cacheActive =
      cached.subscriptionStatus === "active" &&
      cached.isVerified === true &&
      cached.subscriptionExpiresAtMs > nowMs;
    if (cacheActive) {
      return next();
    }
  } else {
    // 2. Cold cache fast-path: trust valid short-lived JWT claims (0 DB hits)
    if (
      req.user.isVerified === true &&
      typeof req.user.subExp === "number" &&
      req.user.subExp > nowMs
    ) {
      return next();
    }
  }

  // 3. Cold miss or expired claim/cache -> single DB lookup + lazy deactivation if overdue
  try {
    const profile = await InfluencerProfile.findOne({ userId: req.user.userId })
      .select(
        "_id userId subscriptionStatus isVerified subscriptionExpiresAt customPricing billingCycleNumber renewalNotifications"
      )
      .lean();

    if (!profile) {
      return res.status(403).json({
        success: false,
        code: "SUBSCRIPTION_EXPIRED",
        message:
          "Your monthly creator subscription has expired. Activate now to restore verification and visibility.",
        data: {
          subscriptionStatus: "expired",
          isVerified: false,
          expiredAt: null,
          payableAmount: 999,
          customPriceReason: "",
        },
      });
    }

    const expiresAtMs = profile.subscriptionExpiresAt
      ? new Date(profile.subscriptionExpiresAt).getTime()
      : 0;
    const isActive =
      profile.subscriptionStatus === "active" &&
      profile.isVerified === true &&
      expiresAtMs > nowMs;

    if (isActive) {
      const entry = buildSubCacheEntry(profile);
      setSubStatusCache(profile._id, entry);
      setSubStatusCache(profile.userId, entry);
      return next();
    }

    // Lazily flip DB status once if overdue while still marked active/verified
    if (
      profile.subscriptionStatus !== "expired" ||
      profile.isVerified === true
    ) {
      await InfluencerProfile.updateOne(
        { _id: profile._id },
        { $set: { subscriptionStatus: "expired", isVerified: false } }
      );
      profile.subscriptionStatus = "expired";
      profile.isVerified = false;
      invalidateAllSearchCaches();
    }

    clearInfluencerSubCache(profile);
    const expiredEntry = buildSubCacheEntry(profile);
    setSubStatusCache(profile._id, expiredEntry);
    setSubStatusCache(profile.userId, expiredEntry);

    // Immediately drop expired creator from public BridgeBot chunks & refresh private subscription chunk
    import("../services/vectorStore.service.js")
      .then(async (m) => {
        await Promise.allSettled([
          m.syncCreatorPublicChunk(profile._id),
          m.syncInfluencerPrivateChunks(profile._id),
        ]);
        m.scheduleAdminVectorRefresh({ influencerId: profile._id });
      })
      .catch(() => {});

    const payableAmount = await getEffectiveRenewalPrice(profile);
    return res.status(403).json(
      buildSubscriptionExpiredResponse(profile, payableAmount)
    );
  } catch (err) {
    return next(err);
  }
}

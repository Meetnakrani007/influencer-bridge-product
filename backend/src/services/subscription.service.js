import crypto from "node:crypto";
import { env } from "../config/env.js";
import { hasRealRazorpayKeys, razorpayClient } from "../config/razorpay.js";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import InfluencerProfile from "../models/InfluencerProfile.model.js";
import PlatformConfig from "../models/PlatformConfig.model.js";
import SubscriptionTransaction from "../models/SubscriptionTransaction.model.js";
import User from "../models/User.model.js";
import { AppError } from "../utils/AppError.js";
import {
  verifyPaymentSignature,
  verifyWebhookSignature,
} from "../utils/razorpaySignature.js";
import {
  deleteSubStatusCache,
  invalidateAllSearchCaches,
  setSubStatusCache,
} from "./cache.service.js";
import { sendEmail } from "./email.service.js";
import { createAndEmitNotification } from "./notification.service.js";

export const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const MAX_RENEWAL_NOTIFICATIONS = 3;
const DEFAULT_GLOBAL_PRICE = 999;

export function buildPublicActiveCreatorFilter(now = new Date()) {
  return {
    isActive: true,
    isVerified: true,
    subscriptionStatus: "active",
    subscriptionExpiresAt: { $gt: now },
  };
}

export async function getGlobalPricing() {
  const config = await PlatformConfig.findOneAndUpdate(
    { key: "global" },
    { $setOnInsert: { key: "global", defaultInfluencerMonthlyPrice: DEFAULT_GLOBAL_PRICE } },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  ).lean();

  return {
    key: "global",
    defaultInfluencerMonthlyPrice:
      Number(config?.defaultInfluencerMonthlyPrice) > 0
        ? Number(config.defaultInfluencerMonthlyPrice)
        : DEFAULT_GLOBAL_PRICE,
    updatedAt: config?.updatedAt || null,
  };
}

export async function updateGlobalPricing(defaultInfluencerMonthlyPrice) {
  const price = Number(defaultInfluencerMonthlyPrice);
  if (!Number.isFinite(price) || price < 1) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      "defaultInfluencerMonthlyPrice must be at least 1"
    );
  }

  const config = await PlatformConfig.findOneAndUpdate(
    { key: "global" },
    { $set: { defaultInfluencerMonthlyPrice: Math.round(price) } },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  ).lean();

  // Auto-sync creators without a custom override so BridgeBot reflects new default price
  import("./vectorStore.service.js")
    .then(async (m) => {
      const defaults = await InfluencerProfile.find({
        $or: [
          { "customPricing.nextCycleAmount": null },
          { "customPricing.nextCycleAmount": { $exists: false } },
        ],
      })
        .select("_id")
        .lean();
      for (const inf of defaults) {
        await m.syncInfluencerPrivateChunks(inf._id).catch(() => {});
        await m.syncAdminHiddenLogChunk(inf._id).catch(() => {});
      }
      m.scheduleAdminVectorRefresh({ refreshSnapshots: true });
    })
    .catch(() => {});

  return {
    key: "global",
    defaultInfluencerMonthlyPrice: config.defaultInfluencerMonthlyPrice,
    updatedAt: config.updatedAt,
  };
}

export async function getEffectiveRenewalDetails(
  influencer,
  globalPriceOverride = null
) {
  const defaultPrice =
    Number.isFinite(globalPriceOverride) && globalPriceOverride > 0
      ? Number(globalPriceOverride)
      : (await getGlobalPricing()).defaultInfluencerMonthlyPrice || DEFAULT_GLOBAL_PRICE;

  const customAmount = Number(influencer?.customPricing?.nextCycleAmount);
  if (Number.isFinite(customAmount) && customAmount > 0) {
    return {
      amount: customAmount,
      wasCustomPrice: true,
      reason: String(influencer?.customPricing?.reason || ""),
      defaultPrice,
    };
  }

  return {
    amount: defaultPrice,
    wasCustomPrice: false,
    reason: "",
    defaultPrice,
  };
}

/**
 * Returns the authoritative server-side renewal price in INR.
 * Priority: customPricing.nextCycleAmount -> PlatformConfig.defaultInfluencerMonthlyPrice -> 999
 */
export async function getEffectiveRenewalPrice(
  influencer,
  globalPriceOverride = null
) {
  const details = await getEffectiveRenewalDetails(influencer, globalPriceOverride);
  return details.amount;
}

export function buildSubCacheEntry(profile) {
  const expiresAtMs = profile?.subscriptionExpiresAt
    ? new Date(profile.subscriptionExpiresAt).getTime()
    : 0;
  return {
    influencerId: String(profile._id),
    userId: String(profile.userId),
    subscriptionStatus: profile.subscriptionStatus || "pending_payment",
    isVerified: Boolean(profile.isVerified),
    subscriptionExpiresAt: profile.subscriptionExpiresAt || null,
    subscriptionExpiresAtMs: expiresAtMs,
  };
}

export function clearInfluencerSubCache(profileOrIds) {
  if (!profileOrIds) return;
  if (typeof profileOrIds === "string" || profileOrIds._bsontype === "ObjectId") {
    deleteSubStatusCache(String(profileOrIds));
    return;
  }
  if (profileOrIds._id) deleteSubStatusCache(String(profileOrIds._id));
  if (profileOrIds.influencerId) deleteSubStatusCache(String(profileOrIds.influencerId));
  if (profileOrIds.userId) deleteSubStatusCache(String(profileOrIds.userId));
}

export function computeDaysRemaining(expiresAt, now = new Date()) {
  if (!expiresAt) return 0;
  const diff = new Date(expiresAt).getTime() - now.getTime();
  if (diff <= 0) return 0;
  return Math.ceil(diff / ONE_DAY_MS);
}

export function buildSubscriptionExpiredResponse(profile, payableAmount) {
  return {
    success: false,
    code: "SUBSCRIPTION_EXPIRED",
    message:
      "Your monthly creator subscription has expired. Activate now to restore verification and visibility.",
    data: {
      subscriptionStatus: "expired",
      isVerified: false,
      expiredAt: profile?.subscriptionExpiresAt
        ? new Date(profile.subscriptionExpiresAt).toISOString()
        : null,
      payableAmount,
      customPriceReason: String(profile?.customPricing?.reason || ""),
    },
  };
}

function getNoticeCopy({ stage, amount, expiresAt, reason, displayName }) {
  const name = displayName || "Creator";
  const expiryText = expiresAt
    ? new Date(expiresAt).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "soon";

  switch (stage) {
    case "7d_before":
      return {
        title: "Creator subscription renews in 7 days",
        body: `Hi ${name}, your monthly creator listing expires on ${expiryText}. Next renewal amount: ₹${amount}. Renew anytime to keep your verified badge and search visibility.`,
        subject: "InfluencerBridge — Subscription expiring in 7 days",
      };
    case "3d_before":
      return {
        title: "Action needed: Subscription expires in 3 days",
        body: `Hi ${name}, your monthly creator listing expires on ${expiryText}. Renew for ₹${amount} now to avoid deactivation and loss of verified status.`,
        subject: "InfluencerBridge — Subscription expiring in 3 days",
      };
    case "expired":
      return {
        title: "Your creator subscription has expired",
        body: `Hi ${name}, your verified badge and public listing are paused because your monthly subscription expired on ${expiryText}. Renew for ₹${amount} to restore full visibility immediately.`,
        subject: "InfluencerBridge — Your creator subscription expired",
      };
    case "price_updated":
      return {
        title: "Your next-cycle subscription price was updated",
        body: `Hi ${name}, an admin updated your next monthly renewal amount to ₹${amount}${reason ? ` (${reason})` : ""}. This price will apply on your next renewal.`,
        subject: "InfluencerBridge — Next-cycle subscription price updated",
      };
    default:
      return {
        title: "Subscription update",
        body: `Hi ${name}, your current renewal amount is ₹${amount}.`,
        subject: "InfluencerBridge — Subscription update",
      };
  }
}

async function sendSubscriptionNotice({
  userId,
  email,
  profileId,
  displayName,
  stage,
  amount,
  expiresAt,
  reason,
}) {
  const copy = getNoticeCopy({ stage, amount, expiresAt, reason, displayName });
  const results = { notificationSent: false, emailSent: false };

  if (userId) {
    try {
      await createAndEmitNotification({
        recipientId: userId,
        type: "SYSTEM",
        title: copy.title,
        body: copy.body,
        entityId: profileId,
        entityType: "InfluencerProfile",
      });
      results.notificationSent = true;
    } catch (err) {
      console.warn("[Subscription] Notification emit failed:", err.message);
    }
  }

  if (email) {
    try {
      await sendEmail({
        to: email,
        subject: copy.subject,
        text: copy.body,
        htmlContent: `
          <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; max-width: 520px; margin: 0 auto; background: #0f172a; color: #f8fafc; padding: 28px; border-radius: 16px; border: 1px solid #1e293b;">
            <div style="font-size: 16px; font-weight: 700; color: #818cf8; margin-bottom: 12px;">InfluencerBridge</div>
            <h2 style="margin: 0 0 10px; font-size: 19px; color: #ffffff;">${copy.title}</h2>
            <p style="margin: 0 0 18px; font-size: 14px; line-height: 1.6; color: #cbd5e1;">${copy.body}</p>
            <div style="background: #1e293b; border: 1px solid #334155; border-radius: 10px; padding: 14px; font-size: 14px; color: #a5b4fc; font-weight: 700;">
              Next Payable Amount: ₹${amount} / month
            </div>
          </div>
        `,
      });
      results.emailSent = true;
    } catch (err) {
      console.warn("[Subscription] Email send failed:", err.message);
    }
  }

  return results;
}

function getNormalizedNotificationState(profile) {
  const currentCycle = Number(profile?.billingCycleNumber || 1);
  const rn = profile?.renewalNotifications || {};
  if (Number(rn.cycleNumber) !== currentCycle) {
    return {
      cycleNumber: currentCycle,
      sentCount: 0,
      sentStages: [],
      lastSentAt: null,
      outOfSync: true,
    };
  }
  return {
    cycleNumber: currentCycle,
    sentCount: Number(rn.sentCount || 0),
    sentStages: Array.isArray(rn.sentStages) ? [...rn.sentStages] : [],
    lastSentAt: rn.lastSentAt || null,
    outOfSync: false,
  };
}

export async function activateOrRenewSubscription(
  influencerId,
  paymentDetails = {}
) {
  const profile = await InfluencerProfile.findById(influencerId);
  if (!profile) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Influencer profile not found");
  }

  const now = new Date();
  const pricing = await getEffectiveRenewalDetails(profile);
  const currentExpMs = profile.subscriptionExpiresAt
    ? new Date(profile.subscriptionExpiresAt).getTime()
    : 0;
  const isCurrentlyActive =
    profile.subscriptionStatus === "active" && currentExpMs > now.getTime();

  const periodStart = isCurrentlyActive
    ? profile.subscriptionStartedAt || now
    : now;
  const periodEnd = isCurrentlyActive
    ? new Date(currentExpMs + THIRTY_DAYS_MS)
    : new Date(now.getTime() + THIRTY_DAYS_MS);

  const newCycle = Number(profile.billingCycleNumber || 0) + 1;
  const wasCustomPrice =
    paymentDetails.wasCustomPrice !== undefined
      ? Boolean(paymentDetails.wasCustomPrice)
      : pricing.wasCustomPrice;
  const chargedAmount =
    Number.isFinite(paymentDetails.amount) && paymentDetails.amount > 0
      ? Number(paymentDetails.amount)
      : pricing.amount;

  if (!isCurrentlyActive) {
    profile.subscriptionStartedAt = now;
  }
  profile.subscriptionStatus = "active";
  profile.isVerified = true;
  profile.isActive = true;
  profile.subscriptionExpiresAt = periodEnd;
  profile.billingCycleNumber = newCycle;
  profile.renewalNotifications = {
    cycleNumber: newCycle,
    sentCount: 0,
    sentStages: [],
    lastSentAt: null,
  };

  if (profile.customPricing?.resetAfterPayment === true) {
    profile.customPricing.nextCycleAmount = null;
    profile.customPricing.reason = "";
    profile.customPricing.resetAfterPayment = false;
  }

  await profile.save();

  const gatewayOrderId =
    paymentDetails.gatewayOrderId ||
    `order_manual_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;

  const transaction = await SubscriptionTransaction.findOneAndUpdate(
    { gatewayOrderId },
    {
      $set: {
        influencerId: profile._id,
        userId: profile.userId,
        amount: chargedAmount,
        amountPaise:
          Number.isFinite(paymentDetails.amountPaise) && paymentDetails.amountPaise > 0
            ? Number(paymentDetails.amountPaise)
            : Math.round(chargedAmount * 100),
        currency: "INR",
        billingCycleNumber: newCycle,
        periodStart,
        periodEnd,
        wasCustomPrice,
        gatewayPaymentId: paymentDetails.gatewayPaymentId || null,
        ...(paymentDetails.gatewaySignature
          ? { gatewaySignature: paymentDetails.gatewaySignature }
          : {}),
        paidAt: paymentDetails.paidAt || now,
        failureReason: "",
        status: "paid",
      },
    },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  ).lean();

  clearInfluencerSubCache(profile);
  setSubStatusCache(profile._id, buildSubCacheEntry(profile));
  invalidateAllSearchCaches();
  import("./vectorStore.service.js")
    .then(async (m) => {
      await Promise.allSettled([
        m.syncCreatorPublicChunk(profile),
        m.syncInfluencerPrivateChunks(profile._id),
      ]);
      m.scheduleAdminVectorRefresh({ influencerId: profile._id });
    })
    .catch(() => {});

  return {
    profile,
    transaction,
  };
}

export async function getSubscriptionStatusForUser(userId) {
  const profile = await InfluencerProfile.findOne({ userId })
    .select("-profileEmbedding")
    .lean();
  if (!profile) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Influencer profile not found");
  }

  const [pricing, transactions] = await Promise.all([
    getEffectiveRenewalDetails(profile),
    SubscriptionTransaction.find({ influencerId: profile._id })
      .sort({ createdAt: -1 })
      .limit(20)
      .lean(),
  ]);

  const now = new Date();
  const isOverdue =
    profile.subscriptionExpiresAt &&
    new Date(profile.subscriptionExpiresAt).getTime() <= now.getTime();
  const effectiveStatus =
    profile.subscriptionStatus === "active" && isOverdue
      ? "expired"
      : profile.subscriptionStatus;

  return {
    influencerId: profile._id,
    planType: profile.planType || "monthly",
    subscriptionStatus: effectiveStatus,
    isVerified: effectiveStatus === "active" ? Boolean(profile.isVerified) : false,
    subscriptionStartedAt: profile.subscriptionStartedAt || null,
    subscriptionExpiresAt: profile.subscriptionExpiresAt || null,
    daysRemaining: computeDaysRemaining(profile.subscriptionExpiresAt, now),
    billingCycleNumber: profile.billingCycleNumber || 1,
    nextPayableAmount: pricing.amount,
    wasCustomPrice: pricing.wasCustomPrice,
    customPriceReason: pricing.reason,
    customPricing: profile.customPricing || {
      nextCycleAmount: null,
      reason: "",
      resetAfterPayment: false,
    },
    renewalNotifications: profile.renewalNotifications || {
      cycleNumber: profile.billingCycleNumber || 1,
      sentCount: 0,
      sentStages: [],
      lastSentAt: null,
    },
    transactions,
  };
}

function isSubscriptionTestMode() {
  // Real Razorpay is used whenever RAZORPAY_KEY_ID & RAZORPAY_KEY_SECRET exist
  // and SUBSCRIPTION_TEST_MODE is NOT explicitly "true".
  return env.SUBSCRIPTION_TEST_MODE === true;
}

export async function createRenewalOrder(userId) {
  const [profile, user] = await Promise.all([
    InfluencerProfile.findOne({ userId })
      .select("userId displayName billingCycleNumber customPricing subscriptionStatus")
      .lean(),
    User.findById(userId).select("name email phone").lean(),
  ]);
  if (!profile) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Influencer profile not found");
  }

  // Strictly server-computed price — NEVER trust client-submitted amount/currency
  const pricing = await getEffectiveRenewalDetails(profile);
  const payableAmountInr = pricing.amount;
  const amountPaise = Math.round(payableAmountInr * 100);
  const nextCycle = Number(profile.billingCycleNumber || 0) + 1;
  const testMode = isSubscriptionTestMode();

  if (testMode) {
    const orderId = `order_test_${Date.now()}_${crypto.randomBytes(3).toString("hex")}`;
    await SubscriptionTransaction.create({
      influencerId: profile._id,
      userId: profile.userId,
      amount: payableAmountInr,
      amountPaise,
      currency: "INR",
      billingCycleNumber: nextCycle,
      wasCustomPrice: pricing.wasCustomPrice,
      gatewayOrderId: orderId,
      status: "pending",
    });

    return {
      mode: "test",
      testMode: true,
      orderId,
      amount: amountPaise,
      amountInr: payableAmountInr,
      currency: "INR",
      wasCustomPrice: pricing.wasCustomPrice,
      prefill: {
        name: user?.name || profile.displayName || "",
        email: user?.email || "",
        contact: user?.phone || "",
      },
    };
  }

  if (!hasRealRazorpayKeys || !razorpayClient) {
    throw new AppError(
      HTTP_STATUS.SERVICE_UNAVAILABLE,
      "Razorpay keys are not configured on the server.",
      { code: "RAZORPAY_NOT_CONFIGURED" }
    );
  }

  let order;
  try {
    order = await razorpayClient.orders.create({
      amount: amountPaise,
      currency: "INR",
      receipt: `sub_${String(userId).slice(-8)}_${Date.now()}`,
      notes: {
        userId: String(userId),
        email: String(user?.email || ""),
        cycleNumber: String(nextCycle),
        purpose: "creator_monthly_subscription",
      },
    });
  } catch (err) {
    const msg =
      err?.error?.description ||
      err?.message ||
      "Failed to create Razorpay order.";
    throw new AppError(HTTP_STATUS.BAD_GATEWAY, msg, {
      code: "RAZORPAY_ORDER_FAILED",
    });
  }

  await SubscriptionTransaction.create({
    influencerId: profile._id,
    userId: profile.userId,
    amount: payableAmountInr,
    amountPaise: order.amount,
    currency: order.currency || "INR",
    billingCycleNumber: nextCycle,
    wasCustomPrice: pricing.wasCustomPrice,
    gatewayOrderId: order.id,
    status: "pending",
  });

  // Never expose RAZORPAY_KEY_SECRET in any response
  return {
    mode: "razorpay",
    keyId: env.RAZORPAY_KEY_ID,
    orderId: order.id,
    amount: order.amount,
    amountInr: payableAmountInr,
    currency: order.currency || "INR",
    wasCustomPrice: pricing.wasCustomPrice,
    prefill: {
      name: user?.name || profile.displayName || "",
      email: user?.email || "",
      contact: user?.phone || "",
    },
  };
}

export async function verifyRenewalOrder(userId, { orderId, paymentId, signature }) {
  const profile = await InfluencerProfile.findOne({ userId })
    .select("_id userId")
    .lean();
  if (!profile) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Influencer profile not found");
  }

  const tx = await SubscriptionTransaction.findOne({
    gatewayOrderId: orderId,
    $or: [{ userId }, { influencerId: profile._id }],
  });
  if (!tx) {
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      "Subscription order not found for this creator",
      { code: "ORDER_NOT_FOUND" }
    );
  }

  // Idempotent guard: never extend +30 days twice for the same order
  if (tx.status === "paid") {
    const currentProfile = await InfluencerProfile.findById(profile._id)
      .select("-profileEmbedding")
      .lean();
    return {
      profile: currentProfile,
      transaction: tx.toObject(),
      alreadyPaid: true,
    };
  }

  const isAcceptedTestPayment =
    isSubscriptionTestMode() &&
    tx.gatewayOrderId.startsWith("order_test_") &&
    String(paymentId || "").trim().length > 0;

  if (!isAcceptedTestPayment) {
    if (!signature || !paymentId) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        "razorpay_payment_id and razorpay_signature are required to verify payment.",
        { code: "INVALID_PAYMENT_SIGNATURE" }
      );
    }

    // Strict HMAC-SHA256 verification using tx.gatewayOrderId stored in OUR DB
    const valid = verifyPaymentSignature({
      storedOrderId: tx.gatewayOrderId,
      paymentId,
      signature,
    });
    if (!valid) {
      tx.failureReason = "Invalid payment signature";
      await tx.save();
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        "Payment signature verification failed.",
        { code: "INVALID_PAYMENT_SIGNATURE" }
      );
    }
  }

  const { profile: updatedProfile, transaction } =
    await activateOrRenewSubscription(profile._id, {
      gatewayOrderId: tx.gatewayOrderId,
      gatewayPaymentId: paymentId,
      gatewaySignature: signature || null,
      amount: tx.amount,
      amountPaise: tx.amountPaise,
      wasCustomPrice: tx.wasCustomPrice,
      paidAt: new Date(),
    });

  const cleanProfile = updatedProfile.toObject();
  delete cleanProfile.profileEmbedding;

  return {
    profile: cleanProfile,
    transaction,
    alreadyPaid: false,
  };
}

/**
 * Raw-body Razorpay webhook safety net for creator subscription renewals.
 * Idempotent with /subscription/renew/verify so closed browser tabs still activate safely.
 */
export async function handleSubscriptionWebhook(rawBodyBuffer, signature) {
  const isValid = verifyWebhookSignature(rawBodyBuffer, signature);
  if (!isValid) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      "Invalid Razorpay webhook signature.",
      { code: "INVALID_WEBHOOK_SIGNATURE" }
    );
  }

  let event;
  try {
    event = JSON.parse(rawBodyBuffer.toString("utf8"));
  } catch {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, "Invalid webhook JSON body.");
  }

  const eventType = event?.event;
  const paymentEntity = event?.payload?.payment?.entity || null;
  const orderEntity = event?.payload?.order?.entity || null;
  const orderId = paymentEntity?.order_id || orderEntity?.id || null;

  if (!orderId) {
    return { handled: false, reason: "NO_ORDER_ID", eventType };
  }

  const tx = await SubscriptionTransaction.findOne({ gatewayOrderId: orderId });
  if (!tx) {
    return { handled: false, reason: "ORDER_NOT_IN_SUBSCRIPTIONS", eventType };
  }

  if (eventType === "payment.captured" || eventType === "order.paid") {
    if (tx.status === "paid") {
      return { handled: true, alreadyPaid: true, orderId, eventType };
    }
    await activateOrRenewSubscription(tx.influencerId, {
      gatewayOrderId: tx.gatewayOrderId,
      gatewayPaymentId: paymentEntity?.id || tx.gatewayPaymentId || null,
      amount: tx.amount,
      amountPaise: tx.amountPaise || paymentEntity?.amount || null,
      wasCustomPrice: tx.wasCustomPrice,
      paidAt: new Date(),
    });
    return { handled: true, activated: true, orderId, eventType };
  }

  if (eventType === "payment.failed") {
    if (tx.status !== "paid") {
      tx.status = "failed";
      if (paymentEntity?.id) tx.gatewayPaymentId = paymentEntity.id;
      tx.failureReason =
        paymentEntity?.error_description ||
        paymentEntity?.error_reason ||
        "Payment failed";
      await tx.save();
    }
    return { handled: true, failed: true, orderId, eventType };
  }

  return { handled: false, reason: "UNHANDLED_EVENT", eventType };
}

export async function updateInfluencerCustomPrice({
  influencerId,
  adminUserId,
  nextCycleAmount,
  reason = "",
  resetAfterPayment = false,
}) {
  const profile = await InfluencerProfile.findById(influencerId);
  if (!profile) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Influencer profile not found");
  }

  const normalizedAmount =
    nextCycleAmount === null ||
    nextCycleAmount === undefined ||
    String(nextCycleAmount).trim() === ""
      ? null
      : Number(nextCycleAmount);

  if (normalizedAmount !== null && (!Number.isFinite(normalizedAmount) || normalizedAmount < 1)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      "nextCycleAmount must be null or a positive number >= 1"
    );
  }

  const now = new Date();
  profile.customPricing = {
    nextCycleAmount: normalizedAmount === null ? null : Math.round(normalizedAmount),
    reason: String(reason || "").trim(),
    resetAfterPayment: normalizedAmount === null ? false : Boolean(resetAfterPayment),
    updatedBy: adminUserId,
    updatedAt: now,
  };

  let notificationSent = false;
  let skippedMaxCap = false;

  const pricing = await getEffectiveRenewalDetails(profile);
  const effectiveAmount = pricing.amount;
  const rnState = getNormalizedNotificationState(profile);

  if (rnState.sentCount >= MAX_RENEWAL_NOTIFICATIONS) {
    skippedMaxCap = true;
  } else {
    const nextStages = rnState.sentStages.includes("price_updated")
      ? rnState.sentStages
      : [...rnState.sentStages, "price_updated"];
    profile.renewalNotifications = {
      cycleNumber: rnState.cycleNumber,
      sentCount: rnState.sentCount + 1,
      sentStages: nextStages,
      lastSentAt: now,
    };
    notificationSent = true;
  }

  await profile.save();
  clearInfluencerSubCache(profile);
  import("./vectorStore.service.js")
    .then((m) => {
      m.syncInfluencerPrivateChunks(profile._id).catch(() => {});
      m.scheduleAdminVectorRefresh({ influencerId: profile._id });
    })
    .catch(() => {});

  if (notificationSent) {
    const user = await User.findById(profile.userId).select("email").lean();
    await sendSubscriptionNotice({
      userId: profile.userId,
      email: user?.email || null,
      profileId: profile._id,
      displayName: profile.displayName,
      stage: "price_updated",
      amount: effectiveAmount,
      expiresAt: profile.subscriptionExpiresAt,
      reason: profile.customPricing.reason,
    });
  }

  const clean = profile.toObject();
  delete clean.profileEmbedding;

  return {
    profile: clean,
    effectiveNextCycleAmount: effectiveAmount,
    wasCustomPrice: pricing.wasCustomPrice,
    defaultMonthlyPrice: pricing.defaultPrice,
    notificationSent,
    skippedMaxCap,
  };
}

export async function runSubscriptionSweep() {
  const now = new Date();
  const in7Days = new Date(now.getTime() + SEVEN_DAYS_MS);
  const globalPrice = (await getGlobalPricing()).defaultInfluencerMonthlyPrice;

  let expiredCount = 0;
  let remindersSentCount = 0;
  let skippedMaxCapCount = 0;
  const details = [];

  // 1. Find and bulk-expire overdue active creators in ONE updateMany
  const overdueCreators = await InfluencerProfile.find({
    subscriptionStatus: "active",
    subscriptionExpiresAt: { $lte: now },
  })
    .select(
      "_id userId displayName subscriptionStatus isVerified subscriptionExpiresAt billingCycleNumber customPricing renewalNotifications"
    )
    .lean();

  if (overdueCreators.length > 0) {
    const expiredIds = overdueCreators.map((c) => c._id);
    const bulkRes = await InfluencerProfile.updateMany(
      { _id: { $in: expiredIds } },
      { $set: { subscriptionStatus: "expired", isVerified: false } }
    );
    expiredCount = bulkRes.modifiedCount ?? overdueCreators.length;

    for (const creator of overdueCreators) {
      clearInfluencerSubCache(creator);
      import("./vectorStore.service.js")
        .then(async (m) => {
          await Promise.allSettled([
            m.syncCreatorPublicChunk(creator._id),
            m.syncInfluencerPrivateChunks(creator._id),
          ]);
          m.scheduleAdminVectorRefresh({ influencerId: creator._id });
        })
        .catch(() => {});
    }
    invalidateAllSearchCaches();

    const overdueUsers = await User.find({
      _id: { $in: overdueCreators.map((c) => c.userId) },
    })
      .select("_id email")
      .lean();
    const userEmailMap = new Map(overdueUsers.map((u) => [String(u._id), u.email]));

    for (const creator of overdueCreators) {
      const rn = getNormalizedNotificationState(creator);
      if (rn.sentCount >= MAX_RENEWAL_NOTIFICATIONS) {
        skippedMaxCapCount += 1;
        details.push({
          influencerId: String(creator._id),
          action: "expired_notification_skipped_max_cap",
        });
        continue;
      }
      if (rn.sentStages.includes("expired")) {
        details.push({
          influencerId: String(creator._id),
          action: "expired_already_notified",
        });
        continue;
      }

      const amount = await getEffectiveRenewalPrice(creator, globalPrice);
      const nextStages = [...rn.sentStages, "expired"];
      await InfluencerProfile.updateOne(
        { _id: creator._id },
        {
          $set: {
            "renewalNotifications.cycleNumber": rn.cycleNumber,
            "renewalNotifications.sentCount": rn.sentCount + 1,
            "renewalNotifications.sentStages": nextStages,
            "renewalNotifications.lastSentAt": now,
          },
        }
      );

      await sendSubscriptionNotice({
        userId: creator.userId,
        email: userEmailMap.get(String(creator.userId)) || null,
        profileId: creator._id,
        displayName: creator.displayName,
        stage: "expired",
        amount,
        expiresAt: creator.subscriptionExpiresAt,
      });
      remindersSentCount += 1;
      details.push({
        influencerId: String(creator._id),
        action: "expired_and_notified",
        stage: "expired",
        amount,
      });
    }
  }

  // 2. Expiring-soon reminders (<= 7d and <= 3d)
  const expiringSoon = await InfluencerProfile.find({
    subscriptionStatus: "active",
    subscriptionExpiresAt: { $gt: now, $lte: in7Days },
  })
    .select(
      "_id userId displayName subscriptionStatus isVerified subscriptionExpiresAt billingCycleNumber customPricing renewalNotifications"
    )
    .lean();

  if (expiringSoon.length > 0) {
    const expiringUsers = await User.find({
      _id: { $in: expiringSoon.map((c) => c.userId) },
    })
      .select("_id email")
      .lean();
    const userEmailMap = new Map(expiringUsers.map((u) => [String(u._id), u.email]));

    for (const creator of expiringSoon) {
      const msLeft =
        new Date(creator.subscriptionExpiresAt).getTime() - now.getTime();
      const stage = msLeft <= THREE_DAYS_MS ? "3d_before" : "7d_before";
      const rn = getNormalizedNotificationState(creator);

      if (rn.sentCount >= MAX_RENEWAL_NOTIFICATIONS) {
        skippedMaxCapCount += 1;
        details.push({
          influencerId: String(creator._id),
          action: "reminder_skipped_max_cap",
          stage,
        });
        continue;
      }

      if (rn.sentStages.includes(stage)) {
        details.push({
          influencerId: String(creator._id),
          action: "reminder_already_sent",
          stage,
        });
        continue;
      }

      const amount = await getEffectiveRenewalPrice(creator, globalPrice);
      const nextStages = [...rn.sentStages, stage];
      await InfluencerProfile.updateOne(
        { _id: creator._id },
        {
          $set: {
            "renewalNotifications.cycleNumber": rn.cycleNumber,
            "renewalNotifications.sentCount": rn.sentCount + 1,
            "renewalNotifications.sentStages": nextStages,
            "renewalNotifications.lastSentAt": now,
          },
        }
      );

      await sendSubscriptionNotice({
        userId: creator.userId,
        email: userEmailMap.get(String(creator.userId)) || null,
        profileId: creator._id,
        displayName: creator.displayName,
        stage,
        amount,
        expiresAt: creator.subscriptionExpiresAt,
      });
      remindersSentCount += 1;
      details.push({
        influencerId: String(creator._id),
        action: "reminder_sent",
        stage,
        amount,
      });
    }
  }

  if (expiredCount > 0 || remindersSentCount > 0) {
    import("./vectorStore.service.js")
      .then((m) => {
        for (const item of details) {
          if (item.influencerId && (item.action === "reminder_sent" || item.action === "expired_and_notified")) {
            m.syncInfluencerPrivateChunks(item.influencerId).catch(() => {});
            m.syncAdminHiddenLogChunk(item.influencerId).catch(() => {});
          }
        }
        m.scheduleAdminVectorRefresh({ refreshSnapshots: true });
      })
      .catch(() => {});
  }

  return {
    expiredCount,
    remindersSentCount,
    skippedMaxCapCount,
    details,
  };
}

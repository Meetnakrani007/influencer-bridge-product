import bcrypt from "bcryptjs";
import { env } from "../config/env.js";
import { razorpayClient } from "../config/razorpay.js";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import { PLANS } from "../constants/plans.js";
import { ROLES } from "../constants/roles.js";
import InfluencerProfile from "../models/InfluencerProfile.model.js";
import Payment from "../models/Payment.model.js";
import PendingRegistration from "../models/PendingRegistration.model.js";
import User from "../models/User.model.js";
import { AppError } from "../utils/AppError.js";
import { enqueueProfileEmbedding } from "../queues/embedding.queue.js";
import { bumpInfluencerCacheVersion } from "./cache.service.js";
import { assertNotBlacklisted } from "./moderation.service.js";
import {
  verifyPaymentSignature,
  verifyWebhookSignature,
} from "../utils/razorpaySignature.js";
import { issueAndStoreTokens, sanitizeUser } from "./auth.service.js";
import { THIRTY_DAYS_MS } from "./subscription.service.js";

export async function initiateInfluencerPayment({
  name,
  email,
  phone,
  password,
  profile,
}) {
  await assertNotBlacklisted({ email, phone });

  const existingUser = await User.findOne({ $or: [{ email }, { phone }] }).lean();
  if (existingUser) {
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      "An account with this email or phone already exists"
    );
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const order = await razorpayClient.orders.create({
    amount: PLANS.ONBOARD_999.amountPaise,
    currency: "INR",
    receipt: `inf_${Date.now()}`,
  });

  await PendingRegistration.create({
    razorpayOrderId: order.id,
    email,
    phone,
    passwordHash,
    amountINR: PLANS.ONBOARD_999.amountINR,
    profileDraft: {
      name,
      ...profile,
    },
  });

  return {
    orderId: order.id,
    amount: PLANS.ONBOARD_999.amountPaise,
    currency: "INR",
    keyId: env.RAZORPAY_KEY_ID,
  };
}

export async function commitPaidInfluencer({
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature = null,
  webhookEventId = null,
}) {
  const existingPayment = await Payment.findOne({ razorpayOrderId });
  if (existingPayment) {
    const [existingUser, existingProfile] = await Promise.all([
      User.findById(existingPayment.userId),
      InfluencerProfile.findOne({ userId: existingPayment.userId }),
    ]);
    return {
      user: existingUser,
      profile: existingProfile,
      payment: existingPayment,
      alreadyCommitted: true,
    };
  }

  const pending = await PendingRegistration.findOne({ razorpayOrderId });
  if (!pending) {
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      "Pending registration not found or expired"
    );
  }

  const { name, ...profileFields } = pending.profileDraft;

  const user = await User.create({
    name: name || profileFields.displayName,
    email: pending.email,
    phone: pending.phone,
    passwordHash: pending.passwordHash,
    role: ROLES.INFLUENCER,
    isActive: true,
  });

  const payment = await Payment.create({
    userId: user._id,
    razorpayOrderId,
    ...(razorpayPaymentId ? { razorpayPaymentId } : {}),
    razorpaySignature,
    ...(webhookEventId ? { webhookEventId } : {}),
    amountINR: PLANS.ONBOARD_999.amountINR,
    currency: "INR",
    planCode: PLANS.ONBOARD_999.code,
    status: "CAPTURED",
  });

  const now = new Date();
  const expiresAt = new Date(now.getTime() + THIRTY_DAYS_MS);
  const profile = await InfluencerProfile.create({
    userId: user._id,
    ...profileFields,
    paymentId: payment._id,
    registrationSource: "PAID_999",
    planType: "monthly",
    subscriptionStatus: "active",
    isVerified: true,
    isActive: true,
    subscriptionStartedAt: now,
    subscriptionExpiresAt: expiresAt,
    billingCycleNumber: 1,
    renewalNotifications: {
      cycleNumber: 1,
      sentCount: 0,
      sentStages: [],
      lastSentAt: null,
    },
    embeddingStatus: "PENDING",
  });

  await PendingRegistration.deleteOne({ _id: pending._id });

  await enqueueProfileEmbedding(profile._id, "PAID_999_ONBOARDING");
  bumpInfluencerCacheVersion().catch(() => {});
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
    user,
    profile,
    payment,
    alreadyCommitted: false,
  };
}

export async function completeInfluencerRegistration({
  razorpayOrderId,
  razorpayPaymentId,
  razorpaySignature,
}) {
  const existingPayment = await Payment.findOne({ razorpayOrderId }).lean();
  const pending = existingPayment
    ? null
    : await PendingRegistration.findOne({ razorpayOrderId }).lean();

  if (!existingPayment && !pending) {
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      "Pending registration not found or expired"
    );
  }

  const storedOrderId = existingPayment
    ? existingPayment.razorpayOrderId
    : pending.razorpayOrderId;

  const isValidSignature = verifyPaymentSignature({
    storedOrderId,
    paymentId: razorpayPaymentId,
    signature: razorpaySignature,
  });

  if (!isValidSignature) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      "Invalid Razorpay payment signature"
    );
  }

  const { user, profile } = await commitPaidInfluencer({
    razorpayOrderId: storedOrderId,
    razorpayPaymentId,
    razorpaySignature,
  });

  const { accessToken, refreshToken } = await issueAndStoreTokens(user, profile);

  return {
    user: sanitizeUser(user),
    profile,
    accessToken,
    refreshToken,
  };
}

export async function handleRazorpayWebhook(rawBody, signature, eventId) {
  const isValid = verifyWebhookSignature(rawBody, signature);
  if (!isValid) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      "Invalid Razorpay webhook signature"
    );
  }

  if (eventId) {
    const duplicate = await Payment.exists({ webhookEventId: eventId });
    if (duplicate) {
      return { processed: true, deduplicated: true };
    }
  }

  let event;
  try {
    event = JSON.parse(rawBody.toString("utf8"));
  } catch {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, "Invalid webhook JSON payload");
  }

  if (event.event !== "order.paid" && event.event !== "payment.captured") {
    return { processed: false, ignoredEvent: event.event };
  }

  const paymentEntity = event.payload?.payment?.entity;
  const orderEntity = event.payload?.order?.entity;
  const razorpayOrderId = paymentEntity?.order_id || orderEntity?.id;
  const razorpayPaymentId = paymentEntity?.id || null;

  if (!razorpayOrderId) {
    return { processed: false, reason: "Missing order_id in webhook payload" };
  }

  const result = await commitPaidInfluencer({
    razorpayOrderId,
    razorpayPaymentId,
    webhookEventId: eventId || null,
  });

  return {
    processed: true,
    deduplicated: result.alreadyCommitted,
    orderId: razorpayOrderId,
  };
}

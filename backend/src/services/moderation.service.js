import { emitToUser } from "../config/socket.js";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import { ROLES } from "../constants/roles.js";
import BannedIdentifier from "../models/BannedIdentifier.model.js";
import InfluencerProfile from "../models/InfluencerProfile.model.js";
import ModerationLog from "../models/ModerationLog.model.js";
import User from "../models/User.model.js";
import { AppError } from "../utils/AppError.js";
import { bumpInfluencerCacheVersion } from "./cache.service.js";
import { createAndEmitNotification } from "./notification.service.js";

export function normalizeEmailKey(email) {
  const clean = String(email || "").trim().toLowerCase();
  return clean || null;
}

export function normalizePhoneKey(phone) {
  const digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return null;
  // Canonicalize Indian/10+ digit numbers to last 10 digits so +9198..., 9198..., 98... all match
  return digits.length > 10 ? digits.slice(-10) : digits;
}

export async function assertNotBlacklisted({ email, phone }) {
  const cleanEmail = normalizeEmailKey(email);
  const cleanPhone = normalizePhoneKey(phone);

  const orClauses = [];
  if (cleanEmail) orClauses.push({ email: cleanEmail });
  if (cleanPhone) orClauses.push({ phone: cleanPhone });
  if (orClauses.length === 0) return;

  const hit = await BannedIdentifier.findOne({ $or: orClauses }).lean();
  if (hit) {
    throw new AppError(
      HTTP_STATUS.FORBIDDEN,
      "This email address or phone number has been permanently banned and cannot be used to register.",
      { code: "IDENTIFIER_BANNED" }
    );
  }
}

export function formatRemainingTimeout(timeoutUntil) {
  const diffMs = Math.max(0, new Date(timeoutUntil).getTime() - Date.now());
  const totalSec = Math.ceil(diffMs / 1000);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hours > 0) return `${hours}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

export async function cleanupLegacySuspensions() {
  try {
    const now = new Date();
    const res = await User.updateMany(
      {
        isBanned: { $ne: true },
        strikeCount: { $lt: 3 },
        moderationStrikes: { $lt: 3 },
        isChatSuspended: true,
        $or: [
          { chatTimeoutUntil: null },
          { chatTimeoutUntil: { $lte: now } },
        ],
      },
      {
        $set: { isChatSuspended: false },
      }
    );
    if (res.modifiedCount > 0) {
      console.log(
        `[Moderation] Cleared legacy chat suspension on ${res.modifiedCount} non-banned account(s) (< 3 strikes).`
      );
    }
  } catch (err) {
    console.warn("[Moderation] Legacy suspension cleanup skipped:", err.message);
  }
}

/**
 * Centralized graduated 3-strike moderation handler used by BOTH automated
 * chat moderation blocks and Admin reported-message purges.
 * Strike 1 -> 1h timeout | Strike 2 -> 24h timeout (final warning) | Strike 3 -> Permanent ban + blacklist
 */
export async function applyModerationStrike({
  userId,
  conversationId = null,
  reason = "Violation of business-only conduct rules.",
  category = "POLICY_VIOLATION",
  actedBy = null,
}) {
  const user = await User.findById(userId);
  if (!user) return null;

  const currentCount = Math.max(user.strikeCount || 0, user.moderationStrikes || 0);
  const nextCount = currentCount + 1;
  user.strikeCount = nextCount;
  user.moderationStrikes = nextCount;

  let strikePayload;

  if (nextCount === 1) {
    const timeoutUntil = new Date(Date.now() + 60 * 60 * 1000);
    user.chatTimeoutUntil = timeoutUntil;
    user.isChatSuspended = false;
    await user.save();

    strikePayload = {
      strikeCount: 1,
      action: "TIMEOUT_1H",
      timeoutUntil: timeoutUntil.toISOString(),
      reason,
      title: "Strike 1 of 3 — 1-Hour Chat Timeout",
      message:
        "You are timed out from sending messages in all chats for 1 hour due to a moderation violation.",
    };

    await ModerationLog.create({
      offenderUserId: user._id,
      conversationId,
      action: "TIMEOUT_1H",
      category,
      reason,
      actedBy,
    });
  } else if (nextCount === 2) {
    const timeoutUntil = new Date(Date.now() + 24 * 60 * 60 * 1000);
    user.chatTimeoutUntil = timeoutUntil;
    user.isChatSuspended = false;
    await user.save();

    strikePayload = {
      strikeCount: 2,
      action: "TIMEOUT_24H",
      timeoutUntil: timeoutUntil.toISOString(),
      reason,
      title: "Strike 2 of 3 — 24-Hour Chat Timeout",
      message:
        "You are timed out from all chats for 24 hours. FINAL WARNING: On your 3rd strike, your account will be permanently banned forever and your email and phone number will be blocked from registering again.",
    };

    await ModerationLog.create({
      offenderUserId: user._id,
      conversationId,
      action: "TIMEOUT_24H",
      category,
      reason,
      actedBy,
    });
  } else {
    user.isBanned = true;
    user.isActive = false;
    user.isChatSuspended = true;
    user.bannedAt = new Date();
    user.banReason = reason;
    user.chatTimeoutUntil = null;
    user.refreshTokenHash = null; // Revoke all saved refresh tokens immediately
    await user.save();

    const cleanEmail = normalizeEmailKey(user.email);
    const cleanPhone = normalizePhoneKey(user.phone);
    if (cleanEmail || cleanPhone) {
      await BannedIdentifier.updateOne(
        { userId: user._id },
        {
          $set: {
            ...(cleanEmail ? { email: cleanEmail } : {}),
            ...(cleanPhone ? { phone: cleanPhone } : {}),
            userId: user._id,
            reason: "Permanent ban (3 moderation strikes)",
            bannedAt: new Date(),
          },
        },
        { upsert: true }
      );
    }

    if (user.role === ROLES.INFLUENCER) {
      await InfluencerProfile.updateOne(
        { userId: user._id },
        { $set: { isActive: false } }
      );
      bumpInfluencerCacheVersion().catch(() => {});
    }

    strikePayload = {
      strikeCount: nextCount,
      action: "PERMANENT_BAN",
      timeoutUntil: null,
      reason,
      title: "Strike 3 of 3 — Account Permanently Banned",
      message:
        "Your account has been permanently banned due to repeated moderation violations. This email and phone number can no longer be used to register on InfluencerBridge.",
    };

    await ModerationLog.create({
      offenderUserId: user._id,
      conversationId,
      action: "PERMANENT_BAN",
      category,
      reason,
      actedBy,
    });
  }

  await createAndEmitNotification({
    recipientId: user._id,
    type: "MODERATION_WARNING",
    title: strikePayload.title,
    body: `${strikePayload.message} Reason: ${reason}`,
    entityId: conversationId,
    entityType: conversationId ? "Conversation" : null,
  });

  // Real-time live strike popup to the user's personal Socket.io room
  emitToUser(user._id, "moderation:strike", strikePayload);

  return strikePayload;
}

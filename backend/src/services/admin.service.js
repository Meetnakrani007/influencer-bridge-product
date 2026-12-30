import crypto from "crypto";
import fs from "node:fs";
import path from "node:path";
import bcrypt from "bcryptjs";
import { parse } from "csv-parse/sync";
import User from "../models/User.model.js";
import Payment from "../models/Payment.model.js";
import InfluencerProfile from "../models/InfluencerProfile.model.js";
import OutreachLead from "../models/OutreachLead.model.js";
import Message from "../models/Message.model.js";
import Conversation from "../models/Conversation.model.js";
import ModerationLog from "../models/ModerationLog.model.js";
import { emitToConversation, emitToUser } from "../config/socket.js";
import { applyModerationStrike } from "./moderation.service.js";
import {
  enqueueBatchEmbeddings,
  enqueueProfileEmbedding,
} from "../queues/embedding.queue.js";
import {
  bumpInfluencerCacheVersion,
  invalidateAllSearchCaches,
  setSubStatusCache,
} from "./cache.service.js";
import {
  buildSubCacheEntry,
  clearInfluencerSubCache,
  getGlobalPricing,
} from "./subscription.service.js";
import { ROLES } from "../constants/roles.js";
import { PLANS } from "../constants/plans.js";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import { AppError } from "../utils/AppError.js";

function normalizePaymentAmountINR(payment) {
  if (typeof payment?.amountPaise === "number" && payment.amountPaise > 0) {
    return payment.amountPaise / 100;
  }
  const raw = Number(payment?.amountINR ?? payment?.amount ?? 0);
  if (!Number.isFinite(raw) || raw <= 0) return 0;
  // Normalize paise values (e.g. 99900 -> 999) if stored without dividing by 100
  return raw >= 10000 ? raw / 100 : raw;
}

function splitPipeList(value) {
  if (!value || typeof value !== "string") return [];
  return value
    .split("|")
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
}

export async function getAdminStats() {
  const now = new Date();
  const [
    totalUsers,
    totalInfluencers,
    activeInfluencers,
    verifiedInfluencers,
    pendingEmbeddings,
    capturedPayments,
    paidProfiles,
    totalOutreachClicks,
    totalModerationLogs,
    activeTimeoutsCount,
    permanentBansCount,
  ] = await Promise.all([
    User.countDocuments(),
    InfluencerProfile.countDocuments(),
    InfluencerProfile.countDocuments({ isActive: true }),
    InfluencerProfile.countDocuments({ isVerified: true }),
    InfluencerProfile.countDocuments({ embeddingStatus: "PENDING" }),
    Payment.find({
      status: { $in: ["PAID", "CAPTURED", "VERIFIED", "SUCCESS"] },
    })
      .select("userId amountINR amount amountPaise status")
      .lean(),
    InfluencerProfile.find({
      $and: [
        {
          registrationSource: {
            $nin: ["ADMIN_DIRECT", "ADMIN_BULK_IMPORT"],
          },
        },
        {
          $or: [
            { registrationSource: { $in: ["PAID_999", "PAID"] } },
            { paymentId: { $ne: null } },
          ],
        },
      ],
    })
      .select("userId paymentId registrationSource")
      .lean(),
    OutreachLead.countDocuments(),
    ModerationLog.countDocuments(),
    User.countDocuments({
      isBanned: { $ne: true },
      chatTimeoutUntil: { $gt: now },
    }),
    User.countDocuments({ isBanned: true }),
  ]);

  let totalRevenueINR = 0;
  const countedUserIds = new Set();
  const countedPaymentIds = new Set();

  for (const payment of capturedPayments) {
    const amountINR = normalizePaymentAmountINR(payment);
    if (amountINR > 0) {
      totalRevenueINR += amountINR;
      if (payment.userId) countedUserIds.add(String(payment.userId));
      if (payment._id) countedPaymentIds.add(String(payment._id));
    }
  }

  let unmatchedPaidCreatorsCount = 0;
  for (const profile of paidProfiles) {
    const hasCountedUser =
      profile.userId && countedUserIds.has(String(profile.userId));
    const hasCountedPayment =
      profile.paymentId && countedPaymentIds.has(String(profile.paymentId));
    if (!hasCountedUser && !hasCountedPayment) {
      unmatchedPaidCreatorsCount += 1;
    }
  }

  totalRevenueINR += unmatchedPaidCreatorsCount * PLANS.ONBOARD_999.amountINR;

  return {
    totalUsers,
    totalInfluencers,
    activeInfluencers,
    verifiedInfluencers,
    pendingEmbeddings,
    totalRevenueINR,
    totalOutreachClicks,
    totalModerationLogs,
    activeTimeoutsCount,
    permanentBansCount,
  };
}

export async function listAdminInfluencers({
  page = 1,
  limit = 20,
  isVerified,
  isActive,
  city,
  embeddingStatus,
}) {
  const filter = {};
  if (isVerified !== undefined) filter.isVerified = isVerified;
  if (isActive !== undefined) filter.isActive = isActive;
  if (city) {
    filter.$or = [
      { "location.city": city },
      { "location.serviceableCities": city },
    ];
  }
  if (embeddingStatus) filter.embeddingStatus = embeddingStatus;

  const skip = (page - 1) * limit;

  const [rawItems, totalItems, globalPricing] = await Promise.all([
    InfluencerProfile.find(filter)
      .select("-profileEmbedding")
      .populate("userId", "name email phone isActive")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    InfluencerProfile.countDocuments(filter),
    getGlobalPricing(),
  ]);

  const defaultMonthlyPrice = globalPricing.defaultInfluencerMonthlyPrice;
  const items = rawItems.map((item) => {
    const customAmount = Number(item?.customPricing?.nextCycleAmount);
    const hasCustomPrice = Number.isFinite(customAmount) && customAmount > 0;
    return {
      ...item,
      effectiveRenewalPrice: hasCustomPrice ? customAmount : defaultMonthlyPrice,
      wasCustomPrice: hasCustomPrice,
      defaultMonthlyPrice,
    };
  });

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

export async function updateInfluencerStatus(id, { isVerified, isActive }) {
  const existing = await InfluencerProfile.findById(id)
    .select("registrationSource paymentId isVerified")
    .lean();

  if (!existing) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Influencer profile not found");
  }

  const isPaidCreator =
    existing.registrationSource === "PAID_999" || Boolean(existing.paymentId);

  if (isVerified === false && isPaidCreator) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      "Paid ₹999 creators are automatically verified."
    );
  }

  const update = {};
  if (isVerified !== undefined) update.isVerified = isVerified;
  if (isActive !== undefined) update.isActive = isActive;

  const profile = await InfluencerProfile.findByIdAndUpdate(id, update, {
    new: true,
    runValidators: true,
  })
    .select("-profileEmbedding")
    .lean();

  if (profile) {
    clearInfluencerSubCache(profile);
    const cacheEntry = buildSubCacheEntry(profile);
    setSubStatusCache(profile._id, cacheEntry);
    setSubStatusCache(profile.userId, cacheEntry);
    import("./vectorStore.service.js")
      .then(async (m) => {
        await Promise.allSettled([
          m.syncCreatorPublicChunk(profile),
          m.syncInfluencerPrivateChunks(profile._id),
        ]);
        m.scheduleAdminVectorRefresh({ influencerId: profile._id });
      })
      .catch(() => {});
  }
  invalidateAllSearchCaches();
  bumpInfluencerCacheVersion().catch(() => {});

  return profile;
}

export async function bulkImportInfluencers(fileBuffer) {
  if (!fileBuffer || fileBuffer.length === 0) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, "CSV file is required");
  }

  let rows;
  try {
    rows = parse(fileBuffer, {
      columns: true,
      skip_empty_lines: true,
      trim: true,
    });
  } catch (err) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `Failed to parse CSV: ${err.message}`
    );
  }

  const errors = [];
  let importedCount = 0;
  const importedProfileIds = [];

  for (let i = 0; i < rows.length; i += 1) {
    const rowNumber = i + 2; // 1-indexed + header row
    const row = rows[i];

    const email = (row.email || "").trim().toLowerCase();
    const phone = (row.phone || "").trim();
    const displayName = (row.displayName || "").trim();

    if (!displayName || !email || !phone) {
      errors.push({
        row: rowNumber,
        email: email || null,
        reason: "Missing required displayName, email, or phone",
      });
      continue;
    }

    const existingUser = await User.findOne({
      $or: [{ email }, { phone }],
    })
      .select("_id")
      .lean();

    if (existingUser) {
      errors.push({
        row: rowNumber,
        email,
        reason: "Duplicate email or phone already exists",
      });
      continue;
    }

    const niches = splitPipeList(row.niches);
    const serviceableCities = splitPipeList(row.serviceableCities);
    const promotionModes = (row.promotionModes || "")
      .split("|")
      .map((m) => m.trim().toUpperCase())
      .filter((m) => m === "PHYSICAL_VISIT" || m === "ONLINE");

    const platformName = (row.platformName || "").trim().toLowerCase();
    const platformHandle = (row.platformHandle || "").trim();
    const followers = Number(row.followers || 0);
    const startingPriceINR = Number(row.startingPriceINR || 0);

    const contact = {
      whatsappNumber: row.whatsappNumber?.trim() || null,
      phoneNumber: row.phoneNumber?.trim() || null,
      businessEmail: row.businessEmail?.trim() || null,
      instagramDmUrl: row.instagramDmUrl?.trim() || null,
      managerContact: row.managerContact?.trim() || null,
    };

    const hasContact = Object.values(contact).some(Boolean);
    if (!hasContact) {
      errors.push({
        row: rowNumber,
        email,
        reason: "At least one contact method is required",
      });
      continue;
    }

    if (
      !row.bio ||
      niches.length === 0 ||
      !row.city ||
      !row.state ||
      !platformName ||
      !platformHandle ||
      promotionModes.length === 0
    ) {
      errors.push({
        row: rowNumber,
        email,
        reason:
          "Missing required profile fields (bio, niches, city, state, platform, or promotionModes)",
      });
      continue;
    }

    let createdUser = null;

    try {
      const randomSecret = crypto.randomBytes(16).toString("hex");
      const passwordHash = await bcrypt.hash(randomSecret, 10);

      createdUser = await User.create({
        name: displayName,
        email,
        phone,
        passwordHash,
        role: ROLES.INFLUENCER,
        isActive: true,
      });

      const createdProfile = await InfluencerProfile.create({
        userId: createdUser._id,
        displayName,
        bio: row.bio.trim(),
        niches,
        platforms: [
          {
            name: platformName,
            handle: platformHandle,
            followers: Number.isNaN(followers) ? 0 : followers,
            profileUrl: row.profileUrl?.trim() || null,
          },
        ],
        location: {
          city: row.city.trim().toLowerCase(),
          state: row.state.trim().toLowerCase(),
          serviceableCities,
        },
        promotionModes,
        startingPriceINR: Number.isNaN(startingPriceINR) ? 0 : startingPriceINR,
        contact,
        paymentId: null,
        registrationSource: "ADMIN_BULK_IMPORT",
        isActive: true,
        isVerified: false,
        embeddingStatus: "PENDING",
      });

      importedProfileIds.push(createdProfile._id);
      importedCount += 1;
    } catch (err) {
      if (createdUser) {
        await User.deleteOne({ _id: createdUser._id }).catch(() => {});
      }
      errors.push({
        row: rowNumber,
        email,
        reason: err.message,
      });
    }
  }

  if (importedProfileIds.length > 0) {
    await enqueueBatchEmbeddings(importedProfileIds, "ADMIN_BULK_IMPORT");
    bumpInfluencerCacheVersion().catch(() => {});
    import("./vectorStore.service.js")
      .then(async (m) => {
        for (const pid of importedProfileIds) {
          await Promise.allSettled([
            m.syncCreatorPublicChunk(pid),
            m.syncInfluencerPrivateChunks(pid),
            m.syncAdminHiddenLogChunk(pid),
          ]);
        }
        m.scheduleAdminVectorRefresh({ refreshSnapshots: true });
      })
      .catch(() => {});
  }

  return {
    totalRows: rows.length,
    importedCount,
    skippedCount: rows.length - importedCount,
    errors,
  };
}

export async function getModerationReports() {
  const [reportedMessages, moderationLogs] = await Promise.all([
    Message.find({ isReported: true })
      .populate(
        "senderId",
        "name email moderationStrikes isChatSuspended strikeCount chatTimeoutUntil isBanned"
      )
      .sort({ updatedAt: -1 })
      .limit(50)
      .lean(),
    ModerationLog.find()
      .populate(
        "offenderUserId",
        "name email moderationStrikes isChatSuspended strikeCount chatTimeoutUntil isBanned"
      )
      .populate("actedBy", "name email")
      .sort({ createdAt: -1 })
      .limit(200)
      .lean(),
  ]);

  return {
    reportedMessages,
    moderationLogs,
  };
}

export async function purgeReportedMessage(messageId, adminUserId) {
  const message = await Message.findById(messageId);
  if (!message) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Message not found");
  }

  const conversation = await Conversation.findById(message.conversationId);

  // Check if this message is the latest message in the conversation
  if (conversation) {
    const newerMessage = await Message.findOne({
      conversationId: conversation._id,
      createdAt: { $gt: message.createdAt },
    })
      .select("_id")
      .lean();

    if (!newerMessage) {
      conversation.lastMessagePreview = "[Message removed by moderation]";
      await conversation.save();
    }
  }

  // Permanently delete uploaded attachment files from disk (if any) before deleting message
  if (Array.isArray(message.attachments) && message.attachments.length > 0) {
    for (const att of message.attachments) {
      const fileName = path.basename(String(att?.url || ""));
      if (fileName) {
        fs.unlink(path.resolve("uploads/chat", fileName), () => {});
      }
    }
    message.attachments = [];
  }

  // Permanently delete the harmful message from MongoDB
  await Message.deleteOne({ _id: message._id });

  const reason =
    message.reports?.[0]?.reason || "Confirmed harmful/abusive reported message";

  await ModerationLog.create({
    offenderUserId: message.senderId,
    conversationId: message.conversationId,
    action: "PURGED_FROM_DB",
    category: "REPORTED_CONFIRMED",
    reason,
    actedBy: adminUserId,
  });

  const purgePayload = {
    conversationId: message.conversationId,
    messageId: message._id,
    replacementPreview: "[Message removed by moderation]",
  };

  emitToConversation(message.conversationId, "message:purged", purgePayload);
  if (conversation) {
    emitToUser(conversation.userId, "message:purged", purgePayload);
    emitToUser(conversation.influencerUserId, "message:purged", purgePayload);
  }

  const strikeInfo = await applyModerationStrike({
    userId: message.senderId,
    conversationId: message.conversationId,
    reason,
    category: "REPORTED_CONFIRMED",
    actedBy: adminUserId,
  });

  return {
    purged: true,
    messageId: message._id,
    offenderStrikes: strikeInfo?.strikeCount || 0,
    strikeCount: strikeInfo?.strikeCount || 0,
    isBanned: strikeInfo?.action === "PERMANENT_BAN",
    isChatSuspended: strikeInfo?.action === "PERMANENT_BAN",
    strikeInfo,
  };
}

export async function adminCreateInfluencer(payload) {
  const {
    email,
    phone,
    password,
    isVerified = true,
    isActive = true,
    ...profileFields
  } = payload;

  const existingUser = await User.findOne({
    $or: [{ email }, { phone }],
  })
    .select("_id")
    .lean();

  if (existingUser) {
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      "An account with this email or phone already exists"
    );
  }

  const temporaryPassword = password
    ? null
    : crypto.randomBytes(9).toString("base64url");
  const rawPassword = password || temporaryPassword;
  const passwordHash = await bcrypt.hash(rawPassword, 10);

  let createdUser = null;
  let createdProfile = null;

  try {
    createdUser = await User.create({
      name: profileFields.displayName,
      email,
      phone,
      passwordHash,
      role: ROLES.INFLUENCER,
      isActive,
    });

    createdProfile = await InfluencerProfile.create({
      userId: createdUser._id,
      ...profileFields,
      paymentId: null,
      registrationSource: "ADMIN_DIRECT",
      isVerified,
      isActive,
      embeddingStatus: "PENDING",
    });
  } catch (err) {
    if (createdUser) {
      await User.deleteOne({ _id: createdUser._id }).catch(() => {});
    }
    throw err;
  }

  await enqueueProfileEmbedding(createdProfile._id, "ADMIN_DIRECT");
  bumpInfluencerCacheVersion().catch(() => {});
  import("./vectorStore.service.js")
    .then(async (m) => {
      await Promise.allSettled([
        m.syncCreatorPublicChunk(createdProfile._id),
        m.syncInfluencerPrivateChunks(createdProfile._id),
      ]);
      m.scheduleAdminVectorRefresh({ influencerId: createdProfile._id });
    })
    .catch(() => {});

  const userObj = createdUser.toObject();
  delete userObj.passwordHash;
  delete userObj.refreshTokenHash;

  const profileObj = createdProfile.toObject();
  delete profileObj.profileEmbedding;

  return {
    user: userObj,
    profile: profileObj,
    ...(temporaryPassword ? { temporaryPassword } : {}),
  };
}

export async function reindexEmbeddings({ force = false }) {
  const filter = force
    ? { isActive: true }
    : { isActive: true, embeddingStatus: { $in: ["PENDING", "FAILED"] } };

  const profiles = await InfluencerProfile.find(filter).select("_id").lean();
  const ids = profiles.map((p) => p._id);

  if (ids.length > 0) {
    await enqueueBatchEmbeddings(
      ids,
      force ? "ADMIN_FORCE_REINDEX" : "ADMIN_REINDEX"
    );
  }

  return { queuedCount: ids.length };
}

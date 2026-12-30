import fs from "node:fs";
import path from "node:path";
import { env } from "../config/env.js";
import { emitToConversation, emitToUser } from "../config/socket.js";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import CollaborationRequest from "../models/CollaborationRequest.model.js";
import Conversation from "../models/Conversation.model.js";
import Message from "../models/Message.model.js";
import ModerationLog from "../models/ModerationLog.model.js";
import User from "../models/User.model.js";
import { AppError } from "../utils/AppError.js";
import { moderateMessage } from "../utils/contentModeration.js";
import { recordFirstInfluencerResponse } from "./collaboration.service.js";
import {
  applyModerationStrike,
  formatRemainingTimeout,
} from "./moderation.service.js";

function assertParticipant(conversation, userId) {
  const uid = String(userId);
  const isUser = String(conversation.userId) === uid;
  const isInfluencer = String(conversation.influencerUserId) === uid;
  if (!isUser && !isInfluencer) {
    throw new AppError(
      HTTP_STATUS.FORBIDDEN,
      "You are not a participant in this conversation"
    );
  }
  return isUser ? "BUSINESS" : "INFLUENCER";
}

function buildCooldownInfo(conv) {
  const cooldownHours = env.CHAT_FOLLOWUP_COOLDOWN_HOURS;
  let nextFollowUpAllowedAt = null;
  if (conv.awaitingInfluencerReply && conv.lastUserMessageAt) {
    nextFollowUpAllowedAt = new Date(
      new Date(conv.lastUserMessageAt).getTime() + cooldownHours * 60 * 60 * 1000
    );
  }

  return {
    awaitingInfluencerReply: conv.awaitingInfluencerReply,
    followUpCountSinceReply: conv.followUpCountSinceReply,
    cooldownHours,
    nextFollowUpAllowedAt,
  };
}

export async function listConversations(userId, { page = 1, limit = 20 }) {
  const filter = {
    $or: [{ userId }, { influencerUserId: userId }],
    "deletedBy.userId": { $ne: userId },
  };

  const skip = (page - 1) * limit;

  const [rawItems, totalItems] = await Promise.all([
    Conversation.find(filter)
      .sort({ lastMessageAt: -1, updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate(
        "collaborationRequestId",
        "title campaignBrief promotionMode budgetINR targetDate expectedTime eventLocation status"
      )
      .populate(
        "influencerProfileId",
        "displayName avatarUrl responseStats chatSettings"
      )
      .populate("userId", "name")
      .lean(),
    Conversation.countDocuments(filter),
  ]);

  const items = rawItems.map((conv) => {
    const isBusinessUser = String(conv.userId?._id || conv.userId) === String(userId);
    return {
      ...conv,
      unreadCount: isBusinessUser ? conv.unreadCountUser : conv.unreadCountInfluencer,
      cooldownInfo: buildCooldownInfo(conv),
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

export async function getConversationMessages(
  conversationId,
  userId,
  { page = 1, limit = 50 }
) {
  const conv = await Conversation.findById(conversationId)
    .populate(
      "collaborationRequestId",
      "title campaignBrief promotionMode budgetINR targetDate expectedTime eventLocation status"
    )
    .populate(
      "influencerProfileId",
      "displayName avatarUrl responseStats chatSettings"
    )
    .lean();

  if (!conv) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Conversation not found");
  }

  assertParticipant(conv, userId);

  const deletedByMe = Array.isArray(conv.deletedBy)
    ? conv.deletedBy.some((d) => String(d.userId) === String(userId))
    : false;
  if (deletedByMe) {
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      "Conversation not found in your inbox."
    );
  }

  const skip = (page - 1) * limit;
  const filter = { conversationId };

  const [messages, totalItems] = await Promise.all([
    Message.find(filter)
      .sort({ createdAt: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Message.countDocuments(filter),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalItems / limit));

  return {
    conversation: {
      ...conv,
      cooldownInfo: buildCooldownInfo(conv),
    },
    messages,
    pagination: {
      page,
      limit,
      totalItems,
      totalPages,
      hasNextPage: page < totalPages,
    },
  };
}

export async function sendMessage(
  conversationId,
  actorUserId,
  content = "",
  attachments = []
) {
  const cleanContent = String(content || "").trim();
  const cleanAttachments = Array.isArray(attachments) ? attachments : [];

  if (!cleanContent && cleanAttachments.length === 0) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      "Please enter a message or attach a file."
    );
  }

  const sender = await User.findById(actorUserId);
  if (!sender) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Sender account not found");
  }

  if (sender.isBanned) {
    throw new AppError(
      HTTP_STATUS.FORBIDDEN,
      "This account has been permanently banned for repeated policy violations.",
      { code: "ACCOUNT_BANNED" }
    );
  }

  if (sender.chatTimeoutUntil && new Date(sender.chatTimeoutUntil) > new Date()) {
    const remaining = formatRemainingTimeout(sender.chatTimeoutUntil);
    throw new AppError(
      HTTP_STATUS.FORBIDDEN,
      `You are timed out from sending messages for another ${remaining}.`,
      {
        code: "CHAT_TIMEOUT",
        data: {
          strikeCount: Math.max(sender.strikeCount || 0, sender.moderationStrikes || 0),
          timeoutUntil: sender.chatTimeoutUntil,
        },
      }
    );
  }

  const conv = await Conversation.findById(conversationId);
  if (!conv) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Conversation not found");
  }

  if (conv.isClosed || conv.status === "CLOSED") {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      "This collaboration has been closed."
    );
  }

  const senderRole = assertParticipant(conv, actorUserId);

  if (!conv.isChatUnlocked && senderRole === "BUSINESS") {
    throw new AppError(
      HTTP_STATUS.FORBIDDEN,
      "Chat opens once the influencer accepts your request or enables instant chat"
    );
  }

  // 24-hour anti-spam cooldown check for BUSINESS sender
  if (senderRole === "BUSINESS" && conv.awaitingInfluencerReply) {
    if (conv.followUpCountSinceReply >= 1) {
      throw new AppError(
        HTTP_STATUS.TOO_MANY_REQUESTS,
        "You have already sent a follow-up. Please wait for the influencer to reply.",
        { code: "FOLLOWUP_COOLDOWN" }
      );
    }

    const elapsedHours = conv.lastUserMessageAt
      ? (Date.now() - new Date(conv.lastUserMessageAt).getTime()) / (1000 * 60 * 60)
      : env.CHAT_FOLLOWUP_COOLDOWN_HOURS;

    if (elapsedHours < env.CHAT_FOLLOWUP_COOLDOWN_HOURS) {
      const retryAfterHours = Number(
        (env.CHAT_FOLLOWUP_COOLDOWN_HOURS - elapsedHours).toFixed(2)
      );
      throw new AppError(
        HTTP_STATUS.TOO_MANY_REQUESTS,
        `You can send one follow-up message after ${env.CHAT_FOLLOWUP_COOLDOWN_HOURS} hours if the influencer hasn't replied yet.`,
        { code: "FOLLOWUP_COOLDOWN", retryAfterHours }
      );
    }
  }

  // Pre-save deterministic moderation (never save abusive/harmful messages to DB)
  if (cleanContent) {
    const modResult = moderateMessage(cleanContent);
    if (!modResult.allowed) {
      await ModerationLog.create({
        offenderUserId: actorUserId,
        conversationId: conv._id,
        action: "BLOCKED_PRE_SAVE",
        category: modResult.category || "POLICY_VIOLATION",
        reason: modResult.reason,
      });

      const strikeInfo = await applyModerationStrike({
        userId: actorUserId,
        conversationId: conv._id,
        reason: modResult.reason,
        category: modResult.category || "POLICY_VIOLATION",
      });

      throw new AppError(HTTP_STATUS.BAD_REQUEST, modResult.reason, {
        code: strikeInfo?.action === "PERMANENT_BAN" ? "ACCOUNT_BANNED" : "MODERATION_STRIKE",
        strikeInfo,
      });
    }
  }

  // If influencer replies, unlock chat & record first response if needed
  if (senderRole === "INFLUENCER") {
    if (!conv.isChatUnlocked) {
      conv.isChatUnlocked = true;
    }
    const requestDoc = await CollaborationRequest.findById(
      conv.collaborationRequestId
    );
    if (requestDoc && !requestDoc.firstInfluencerResponseAt) {
      await recordFirstInfluencerResponse(requestDoc);
      await requestDoc.save();
    }
  }

  const message = await Message.create({
    conversationId: conv._id,
    senderId: actorUserId,
    senderRole,
    content: cleanContent,
    attachments: cleanAttachments,
  });

  const previewText = cleanContent
    ? cleanContent.slice(0, 120)
    : `Sent ${cleanAttachments.length} attachment${cleanAttachments.length > 1 ? "s" : ""}`;

  conv.lastMessagePreview = previewText;
  conv.lastMessageAt = message.createdAt;
  conv.lastSenderRole = senderRole;

  if (senderRole === "BUSINESS") {
    if (conv.awaitingInfluencerReply) {
      conv.followUpCountSinceReply = (conv.followUpCountSinceReply || 0) + 1;
    }
    conv.awaitingInfluencerReply = true;
    conv.lastUserMessageAt = message.createdAt;
    conv.unreadCountInfluencer = (conv.unreadCountInfluencer || 0) + 1;
  } else {
    conv.awaitingInfluencerReply = false;
    conv.followUpCountSinceReply = 0;
    conv.unreadCountUser = (conv.unreadCountUser || 0) + 1;
  }

  await conv.save();

  const recipientId =
    senderRole === "BUSINESS" ? conv.influencerUserId : conv.userId;

  // Live Socket.io updates only — regular chat messages do NOT spam the bell Notification center
  emitToConversation(conv._id, "message:new", {
    conversationId: conv._id,
    message,
  });
  emitToUser(recipientId, "message:new", {
    conversationId: conv._id,
    message,
  });

  if (conv.influencerProfileId || conv.userId) {
    import("./vectorStore.service.js")
      .then((m) => {
        if (conv.influencerProfileId) {
          m.scheduleInfluencerVectorSync({
            influencerId: conv.influencerProfileId,
            scopes: ["messages"],
            delayMs: 2000,
          });
        }
        if (conv.userId) {
          m.scheduleBusinessVectorSync({
            userId: conv.userId,
            scopes: ["messages"],
            delayMs: 2000,
          });
        }
      })
      .catch(() => {});
  }

  return {
    message,
    conversation: {
      _id: conv._id,
      isChatUnlocked: conv.isChatUnlocked,
      awaitingInfluencerReply: conv.awaitingInfluencerReply,
      followUpCountSinceReply: conv.followUpCountSinceReply,
      lastMessagePreview: conv.lastMessagePreview,
      lastMessageAt: conv.lastMessageAt,
    },
  };
}

export async function markConversationRead(conversationId, userId) {
  const conv = await Conversation.findById(conversationId);
  if (!conv) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Conversation not found");
  }

  const callerRole = assertParticipant(conv, userId);
  const otherRole = callerRole === "BUSINESS" ? "INFLUENCER" : "BUSINESS";

  await Message.updateMany(
    { conversationId: conv._id, senderRole: otherRole, isRead: false },
    { $set: { isRead: true } }
  );

  if (callerRole === "BUSINESS") {
    conv.unreadCountUser = 0;
  } else {
    conv.unreadCountInfluencer = 0;
  }
  await conv.save();

  if (callerRole === "INFLUENCER" && conv.influencerProfileId) {
    import("./vectorStore.service.js")
      .then((m) =>
        m.scheduleInfluencerVectorSync({
          influencerId: conv.influencerProfileId,
          scopes: ["messages"],
          delayMs: 1000,
        })
      )
      .catch(() => {});
  } else if (callerRole === "BUSINESS" && conv.userId) {
    import("./vectorStore.service.js")
      .then((m) =>
        m.scheduleBusinessVectorSync({
          userId: conv.userId,
          scopes: ["messages"],
          delayMs: 1000,
        })
      )
      .catch(() => {});
  }

  return { conversationId: conv._id, unreadCount: 0 };
}

export async function reportMessage(messageId, userId, reason) {
  const message = await Message.findById(messageId);
  if (!message) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Message not found");
  }

  const conv = await Conversation.findById(message.conversationId)
    .select("userId influencerUserId")
    .lean();

  if (!conv) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Conversation not found");
  }

  assertParticipant(conv, userId);

  const deletedByMe = Array.isArray(conv.deletedBy)
    ? conv.deletedBy.some((d) => String(d.userId) === String(userId))
    : false;
  if (deletedByMe) {
    throw new AppError(
      HTTP_STATUS.NOT_FOUND,
      "Conversation not found in your inbox."
    );
  }

  message.isReported = true;
  message.reports.push({
    reportedBy: userId,
    reason,
    at: new Date(),
  });
  await message.save();

  return { messageId: message._id, isReported: true };
}

function addDeletedByEntry(doc, userId) {
  if (!doc) return;
  if (!Array.isArray(doc.deletedBy)) doc.deletedBy = [];
  const uidStr = String(userId);
  const exists = doc.deletedBy.some((entry) => String(entry.userId) === uidStr);
  if (!exists) {
    doc.deletedBy.push({ userId, deletedAt: new Date() });
  }
}

async function hardDeleteConversationAndFiles(conversationId, collabId = null) {
  const msgsWithAttachments = await Message.find({
    conversationId,
    "attachments.0": { $exists: true },
  })
    .select("attachments")
    .lean();

  for (const msg of msgsWithAttachments) {
    for (const att of msg.attachments || []) {
      const fileName = path.basename(String(att?.url || ""));
      if (fileName) {
        await fs.promises
          .unlink(path.resolve("uploads/chat", fileName))
          .catch(() => {});
      }
    }
  }

  await Message.deleteMany({ conversationId });
  await Conversation.deleteOne({ _id: conversationId });
  if (collabId) {
    await CollaborationRequest.deleteOne({ _id: collabId });
  }
}

export async function deleteConversationForUser(conversationId, userId) {
  const conv = await Conversation.findById(conversationId);
  if (!conv) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Conversation not found");
  }

  assertParticipant(conv, userId);

  const convIdStr = String(conv._id);
  const businessUserId = conv.userId;
  const influencerUserId = conv.influencerUserId;
  const isInfluencer = String(influencerUserId) === String(userId);

  const collab = conv.collaborationRequestId
    ? await CollaborationRequest.findById(conv.collaborationRequestId)
    : null;
  const requestIdStr = collab?._id ? String(collab._id) : null;

  const isAlreadyCompleted =
    collab?.status === "COMPLETED" ||
    collab?.sharedStatus === "COMPLETED" ||
    conv.collaborationStatus === "COMPLETED";

  const hasOpenReport = await Message.exists({
    conversationId: conv._id,
    isReported: true,
  });

  // Case A: NOT completed + Influencer deletes chat -> delete chat & collaboration for BOTH immediately
  if (!isAlreadyCompleted && isInfluencer) {
    let permanentlyDeletedFromDb = false;

    if (!hasOpenReport) {
      await hardDeleteConversationAndFiles(conv._id, collab?._id || null);
      permanentlyDeletedFromDb = true;
    } else {
      addDeletedByEntry(conv, businessUserId);
      addDeletedByEntry(conv, influencerUserId);
      conv.isClosed = true;
      conv.status = "CLOSED";
      conv.collaborationStatus = "DECLINED";
      await conv.save();

      if (collab) {
        addDeletedByEntry(collab, businessUserId);
        addDeletedByEntry(collab, influencerUserId);
        collab.status = "DECLINED";
        collab.closureReason = "Chat deleted by creator";
        collab.closedBy = "INFLUENCER";
        collab.statusHistory.push({
          status: "DECLINED",
          updatedBy: userId,
          note: "Chat deleted by creator",
        });
        await collab.save();
      }
    }

    const deletePayload = {
      conversationId: convIdStr,
      requestId: requestIdStr,
      deletedForBoth: true,
      deletedByRole: "INFLUENCER",
    };
    emitToUser(businessUserId, "conversation:deleted", deletePayload);
    emitToUser(influencerUserId, "conversation:deleted", deletePayload);
    emitToUser(businessUserId, "collaboration:deleted", deletePayload);
    emitToUser(influencerUserId, "collaboration:deleted", deletePayload);

    if (conv.influencerProfileId || businessUserId) {
      import("./vectorStore.service.js")
        .then((m) => {
          if (conv.influencerProfileId) {
            m.scheduleInfluencerVectorSync({
              influencerId: conv.influencerProfileId,
              scopes: ["requests", "messages"],
              delayMs: 400,
            });
          }
          if (businessUserId) {
            m.scheduleBusinessVectorSync({
              userId: businessUserId,
              scopes: ["collaborations", "messages"],
              delayMs: 400,
            });
          }
        })
        .catch(() => {});
    }

    return {
      conversationId: convIdStr,
      requestId: requestIdStr,
      deletedForBoth: true,
      permanentlyDeletedFromDb,
      status: "DECLINED",
    };
  }

  // Case B: NOT completed + Business deletes chat -> hide card/chat for business, close & DECLINE
  if (!isAlreadyCompleted && !isInfluencer) {
    addDeletedByEntry(conv, userId);
    conv.isClosed = true;
    conv.status = "CLOSED";
    conv.collaborationStatus = "DECLINED";
    await conv.save();

    if (collab) {
      addDeletedByEntry(collab, userId);
      collab.status = "DECLINED";
      collab.closureReason = "Chat closed by business";
      collab.closedBy = "BUSINESS";
      collab.statusHistory.push({
        status: "DECLINED",
        updatedBy: userId,
        note: "Chat closed by business",
      });
      await collab.save();
    }

    const deletedSet = new Set(conv.deletedBy.map((d) => String(d.userId)));
    let bothGone =
      deletedSet.has(String(businessUserId)) &&
      deletedSet.has(String(influencerUserId));
    if (!bothGone) {
      const otherUser = await User.findById(influencerUserId)
        .select("isBanned")
        .lean();
      if (!otherUser || otherUser.isBanned) bothGone = true;
    }

    let permanentlyDeletedFromDb = false;
    if (bothGone && !hasOpenReport) {
      await hardDeleteConversationAndFiles(conv._id, collab?._id || null);
      permanentlyDeletedFromDb = true;
    }

    const bizDeletePayload = {
      conversationId: convIdStr,
      requestId: requestIdStr,
      deletedForBoth: permanentlyDeletedFromDb,
      deletedByRole: "BUSINESS",
    };
    emitToUser(businessUserId, "conversation:deleted", bizDeletePayload);
    emitToUser(businessUserId, "collaboration:deleted", bizDeletePayload);

    if (permanentlyDeletedFromDb) {
      emitToUser(influencerUserId, "conversation:deleted", bizDeletePayload);
      emitToUser(influencerUserId, "collaboration:deleted", bizDeletePayload);
    } else {
      emitToUser(influencerUserId, "request:status_updated", {
        requestId: requestIdStr,
        conversationId: convIdStr,
        status: "DECLINED",
        isClosed: true,
        conversationStatus: "CLOSED",
        chatDeletedForBoth: false,
      });
    }

    return {
      conversationId: convIdStr,
      requestId: requestIdStr,
      deletedForBoth: permanentlyDeletedFromDb,
      permanentlyDeletedFromDb,
      status: "DECLINED",
    };
  }

  // Case C: Already COMPLETED + Either role deletes chat -> individual removal only on both Conv & Collab
  addDeletedByEntry(conv, userId);
  await conv.save();

  if (collab) {
    addDeletedByEntry(collab, userId);
    await collab.save();
  }

  const deletedSet = new Set(conv.deletedBy.map((d) => String(d.userId)));
  let bothGone =
    deletedSet.has(String(businessUserId)) &&
    deletedSet.has(String(influencerUserId));
  if (!bothGone) {
    const otherId = isInfluencer ? businessUserId : influencerUserId;
    const otherUser = await User.findById(otherId).select("isBanned").lean();
    if (!otherUser || otherUser.isBanned) bothGone = true;
  }

  let permanentlyDeletedFromDb = false;
  if (bothGone && !hasOpenReport) {
    await hardDeleteConversationAndFiles(conv._id, collab?._id || null);
    permanentlyDeletedFromDb = true;
  }

  const selfDeletePayload = {
    conversationId: convIdStr,
    requestId: requestIdStr,
    deletedForBoth: false,
    deletedByRole: isInfluencer ? "INFLUENCER" : "BUSINESS",
  };
  emitToUser(userId, "conversation:deleted", selfDeletePayload);
  emitToUser(userId, "collaboration:deleted", selfDeletePayload);

  if (isInfluencer && conv.influencerProfileId) {
    import("./vectorStore.service.js")
      .then((m) =>
        m.scheduleInfluencerVectorSync({
          influencerId: conv.influencerProfileId,
          scopes: ["requests", "messages"],
          delayMs: 400,
        })
      )
      .catch(() => {});
  } else if (!isInfluencer && businessUserId) {
    import("./vectorStore.service.js")
      .then((m) =>
        m.scheduleBusinessVectorSync({
          userId: businessUserId,
          scopes: ["collaborations", "messages"],
          delayMs: 400,
        })
      )
      .catch(() => {});
  }

  return {
    conversationId: convIdStr,
    requestId: requestIdStr,
    deletedForBoth: false,
    permanentlyDeletedFromDb,
    status: "COMPLETED",
  };
}

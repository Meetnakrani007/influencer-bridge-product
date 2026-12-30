import User from "../models/User.model.js";
import CollaborationRequest from "../models/CollaborationRequest.model.js";
import Conversation from "../models/Conversation.model.js";
import InfluencerProfile from "../models/InfluencerProfile.model.js";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import { AppError } from "../utils/AppError.js";
import {
  computeTypicalResponseLabel,
  moderateMessage,
} from "../utils/contentModeration.js";
import { createAndEmitNotification } from "./notification.service.js";
import { emitToConversation, emitToUser } from "../config/socket.js";
import { bumpInfluencerCacheVersion } from "./cache.service.js";
import { recordApproach } from "./approach.service.js";

const INFLUENCER_ALLOWED_STATUSES = new Set([
  "VIEWED",
  "IN_DISCUSSION",
  "ACCEPTED",
  "REJECTED",
  "COMPLETED",
  "ARCHIVED",
]);

const BUSINESS_ALLOWED_STATUSES = new Set(["COMPLETED", "ARCHIVED"]);

export const ACTIVE_REQUEST_STATUSES = [
  "REQUESTED",
  "VIEWED",
  "IN_DISCUSSION",
  "ACCEPTED",
];

const CLOSED_REQUEST_STATUSES = new Set([
  "COMPLETED",
  "REJECTED",
  "DECLINED",
  "ARCHIVED",
]);

export async function recordFirstInfluencerResponse(requestDoc) {
  if (!requestDoc || requestDoc.firstInfluencerResponseAt) {
    return null;
  }

  const now = new Date();
  const elapsedHours = Math.max(
    0,
    (now.getTime() - new Date(requestDoc.createdAt).getTime()) / (1000 * 60 * 60)
  );

  requestDoc.firstInfluencerResponseAt = now;

  const profile = await InfluencerProfile.findById(requestDoc.influencerId);
  if (profile) {
    const oldCount = profile.responseStats?.totalResponses || 0;
    const oldAvg = profile.responseStats?.avgResponseHours ?? 0;
    const newCount = oldCount + 1;
    const newAvg = Number(
      (((oldAvg * oldCount) + elapsedHours) / newCount).toFixed(2)
    );

    profile.responseStats = {
      avgResponseHours: newAvg,
      totalResponses: newCount,
      typicalResponseLabel: computeTypicalResponseLabel(newAvg),
    };
    await profile.save();
    bumpInfluencerCacheVersion().catch(() => {});
  }

  return requestDoc.firstInfluencerResponseAt;
}

export async function saveInfluencer(userId, influencerId) {
  const influencer = await InfluencerProfile.findOne({
    _id: influencerId,
    isActive: true,
  })
    .select("_id")
    .lean();

  if (!influencer) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Influencer profile not found");
  }

  await User.updateOne(
    { _id: userId },
    { $addToSet: { savedInfluencers: influencer._id } }
  );

  import("./vectorStore.service.js")
    .then((m) =>
      m.scheduleBusinessVectorSync({ userId, scopes: ["saved"], delayMs: 400 })
    )
    .catch(() => {});

  return { saved: true };
}

export async function unsaveInfluencer(userId, influencerId) {
  await User.updateOne(
    { _id: userId },
    { $pull: { savedInfluencers: influencerId } }
  );

  import("./vectorStore.service.js")
    .then((m) =>
      m.scheduleBusinessVectorSync({ userId, scopes: ["saved"], delayMs: 400 })
    )
    .catch(() => {});

  return { saved: false };
}

export async function toggleSavedInfluencer(userId, influencerId) {
  const user = await User.findById(userId).select("savedInfluencers").lean();
  if (!user) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "User not found");
  }

  const alreadySaved = (user.savedInfluencers || []).some(
    (id) => String(id) === String(influencerId)
  );

  if (alreadySaved) {
    await User.updateOne(
      { _id: userId },
      { $pull: { savedInfluencers: influencerId } }
    );
    import("./vectorStore.service.js")
      .then((m) =>
        m.scheduleBusinessVectorSync({ userId, scopes: ["saved"], delayMs: 400 })
      )
      .catch(() => {});
    return { saved: false };
  }

  return saveInfluencer(userId, influencerId);
}

export async function listSavedInfluencers(userId, { page = 1, limit = 20 }) {
  const user = await User.findById(userId)
    .select("savedInfluencers")
    .populate({
      path: "savedInfluencers",
      select: "-profileEmbedding",
    })
    .lean();

  const allActive = (user?.savedInfluencers || [])
    .filter((inf) => inf && inf._id && inf.isActive)
    .reverse();

  const totalItems = allActive.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / limit));
  const skip = (page - 1) * limit;
  const paged = allActive.slice(skip, skip + limit);

  const items = paged.map((influencer) => ({
    savedAt: influencer.updatedAt || influencer.createdAt || null,
    influencer,
  }));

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

export async function createCollaborationRequest(userId, payload) {
  const titleCheck = moderateMessage(payload.title);
  if (!titleCheck.allowed) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, titleCheck.reason);
  }

  const briefCheck = moderateMessage(payload.campaignBrief);
  if (!briefCheck.allowed) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, briefCheck.reason);
  }

  const influencer = await InfluencerProfile.findOne({
    _id: payload.influencerId,
    isActive: true,
  })
    .select("_id userId displayName chatSettings")
    .lean();

  if (!influencer) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Influencer profile not found");
  }

  // Prevent duplicate active requests/chats until resolved, declined, or chat deleted
  const existingActive = await CollaborationRequest.findOne({
    userId,
    influencerId: influencer._id,
    status: { $in: ACTIVE_REQUEST_STATUSES },
    "deletedBy.userId": { $ne: userId },
  })
    .select("_id status")
    .lean();

  if (existingActive) {
    const existingConv = await Conversation.findOne({
      collaborationRequestId: existingActive._id,
    })
      .select("_id isClosed status deletedBy")
      .lean();

    const convDeletedByUser = Boolean(
      !existingConv ||
        existingConv.isClosed ||
        existingConv.status === "CLOSED" ||
        (Array.isArray(existingConv.deletedBy) &&
          existingConv.deletedBy.some((d) => String(d.userId) === String(userId)))
    );

    if (!convDeletedByUser) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        "You already have an active request or chat with this creator. You can send a new request once they mark it resolved or declined.",
        {
          code: "ACTIVE_REQUEST_EXISTS",
          data: {
            requestId: existingActive._id,
            status: existingActive.status,
            conversationId: existingConv._id,
          },
        }
      );
    }
  }

  if (payload.targetDate) {
    const parsedTarget = new Date(payload.targetDate);
    if (Number.isNaN(parsedTarget.getTime())) {
      throw new AppError(HTTP_STATUS.BAD_REQUEST, "Invalid target date.");
    }
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const targetStart = new Date(parsedTarget);
    targetStart.setHours(0, 0, 0, 0);
    if (targetStart < todayStart) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        "Target date cannot be in the past."
      );
    }
  }

  const request = await CollaborationRequest.create({
    userId,
    influencerId: influencer._id,
    influencerUserId: influencer.userId,
    title: payload.title,
    campaignBrief: payload.campaignBrief,
    promotionMode: payload.promotionMode,
    budgetINR: payload.budgetINR ?? null,
    targetDate: payload.targetDate ?? null,
    expectedTime: payload.expectedTime || "",
    eventLocation: payload.eventLocation || "",
    status: "REQUESTED",
    statusHistory: [
      {
        status: "REQUESTED",
        updatedBy: userId,
        note: "Collaboration request submitted",
      },
    ],
  });

  const isChatUnlocked = influencer.chatSettings?.mode === "INSTANT";

  const conversation = await Conversation.create({
    collaborationRequestId: request._id,
    userId,
    influencerUserId: influencer.userId,
    influencerProfileId: influencer._id,
    isChatUnlocked,
  });

  await createAndEmitNotification({
    recipientId: influencer.userId,
    type: "NEW_REQUEST",
    title: "New Collaboration Request",
    body: `New request: "${request.title}" (${request.promotionMode})`,
    entityId: request._id,
    entityType: "CollaborationRequest",
  });

  // Non-blocking counter-only approach tracking (no who-chatted doc stored)
  recordApproach({
    influencerId: influencer._id,
    strict: false,
  }).catch(() => {});
  import("./vectorStore.service.js")
    .then((m) => {
      m.scheduleBusinessVectorSync({
        userId,
        scopes: ["collaborations", "messages"],
        delayMs: 400,
      });
      m.scheduleInfluencerVectorSync({
        influencerId: influencer._id,
        scopes: ["requests", "messages", "insights"],
        delayMs: 400,
      });
    })
    .catch(() => {});

  return {
    request,
    conversationId: conversation._id,
    isChatUnlocked,
  };
}

async function attachConversationIds(requests, viewerUserId = null) {
  if (requests.length === 0) return requests;
  const reqIds = requests.map((r) => r._id);
  const conversations = await Conversation.find({
    collaborationRequestId: { $in: reqIds },
  })
    .select("_id collaborationRequestId isChatUnlocked isClosed status deletedBy")
    .lean();

  const convMap = new Map(
    conversations.map((c) => [String(c.collaborationRequestId), c])
  );

  return requests.map((r) => {
    const conv = convMap.get(String(r._id));
    const isClosed = Boolean(conv?.isClosed || conv?.status === "CLOSED");
    const deletedByViewer = Boolean(
      viewerUserId &&
        Array.isArray(conv?.deletedBy) &&
        conv.deletedBy.some((d) => String(d.userId) === String(viewerUserId))
    );
    const canOpenChat = Boolean(conv && !deletedByViewer);

    return {
      ...r,
      conversationId: conv?._id || null,
      canOpenChat,
      isChatUnlocked: conv?.isChatUnlocked ?? false,
      conversationIsClosed: isClosed,
      conversation: conv
        ? {
            _id: conv._id,
            isClosed,
            status: conv.status || (isClosed ? "CLOSED" : "OPEN"),
            isChatUnlocked: Boolean(conv.isChatUnlocked),
            canOpenChat,
          }
        : null,
    };
  });
}

export async function listMyCollaborationRequests(
  userId,
  { page = 1, limit = 20, status, privateStatus }
) {
  const filter = {
    userId,
    "deletedBy.userId": { $ne: userId },
  };
  if (status) filter.status = status;
  if (privateStatus) filter.userPrivateStatus = privateStatus;

  const rawItems = await CollaborationRequest.find(filter)
    .sort({ createdAt: -1 })
    .populate({
      path: "influencerId",
      select:
        "displayName avatarUrl location promotionModes responseStats chatSettings isVerified",
    })
    .lean();

  const attached = await attachConversationIds(rawItems, userId);
  const visible = attached.filter((item) => {
    const st = String(item?.status || "").toUpperCase();
    if (
      ["IN_DISCUSSION", "ACCEPTED", "COMPLETED", "DECLINED", "REJECTED"].includes(
        st
      ) &&
      !item.canOpenChat
    ) {
      return false;
    }
    return true;
  });

  const totalItems = visible.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / limit));
  const skip = (page - 1) * limit;
  const items = visible.slice(skip, skip + limit);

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

export async function listIncomingCollaborationRequests(
  influencerUserId,
  { page = 1, limit = 20, status }
) {
  const filter = {
    influencerUserId,
    "deletedBy.userId": { $ne: influencerUserId },
  };
  if (status) filter.status = status;

  const rawItems = await CollaborationRequest.find(filter)
    .select("-userPrivateStatus -userPrivateNote")
    .sort({ createdAt: -1 })
    .populate("userId", "name email")
    .lean();

  const attached = await attachConversationIds(rawItems, influencerUserId);
  const visible = attached.filter((item) => {
    const st = String(item?.status || "").toUpperCase();
    if (
      ["IN_DISCUSSION", "ACCEPTED", "COMPLETED", "DECLINED", "REJECTED"].includes(
        st
      ) &&
      !item.canOpenChat
    ) {
      return false;
    }
    return true;
  });

  const totalItems = visible.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / limit));
  const skip = (page - 1) * limit;
  const items = visible.slice(skip, skip + limit);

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

export async function updateCollaborationStatus(
  requestId,
  actorUserId,
  { status, note }
) {
  const request = await CollaborationRequest.findById(requestId);
  if (!request) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Collaboration request not found");
  }

  const isBusinessOwner = String(request.userId) === String(actorUserId);
  const isInfluencerOwner =
    String(request.influencerUserId) === String(actorUserId);

  if (!isBusinessOwner && !isInfluencerOwner) {
    throw new AppError(
      HTTP_STATUS.FORBIDDEN,
      "You are not a participant in this collaboration request"
    );
  }

  if (isInfluencerOwner && !INFLUENCER_ALLOWED_STATUSES.has(status)) {
    throw new AppError(
      HTTP_STATUS.FORBIDDEN,
      `Influencers cannot set status to ${status}`
    );
  }

  if (isBusinessOwner && !isInfluencerOwner && !BUSINESS_ALLOWED_STATUSES.has(status)) {
    throw new AppError(
      HTTP_STATUS.FORBIDDEN,
      "Business users can only mark requests as COMPLETED or ARCHIVED"
    );
  }

  request.status = status;
  request.statusHistory.push({
    status,
    updatedBy: actorUserId,
    note: note || null,
  });

  let conversation = null;

  if (CLOSED_REQUEST_STATUSES.has(status)) {
    conversation = await Conversation.findOneAndUpdate(
      { collaborationRequestId: request._id },
      {
        $set: {
          isClosed: true,
          status: "CLOSED",
          collaborationStatus: status,
        },
      },
      { new: true }
    );
  } else if (isInfluencerOwner && (status === "IN_DISCUSSION" || status === "ACCEPTED")) {
    conversation = await Conversation.findOneAndUpdate(
      { collaborationRequestId: request._id },
      {
        $set: {
          isChatUnlocked: true,
          isClosed: false,
          status: "OPEN",
          collaborationStatus: status,
        },
      },
      { new: true }
    );
  } else {
    conversation = await Conversation.findOneAndUpdate(
      { collaborationRequestId: request._id },
      {
        $set: {
          collaborationStatus: status,
        },
      },
      { new: true }
    );
  }

  if (isInfluencerOwner) {
    await recordFirstInfluencerResponse(request);
  }

  await request.save();

  const recipientId = isInfluencerOwner
    ? request.userId
    : request.influencerUserId;

  await createAndEmitNotification({
    recipientId,
    type: "STATUS_UPDATED",
    title: "Collaboration Status Updated",
    body: `Request "${request.title}" is now ${status}.`,
    entityId: request._id,
    entityType: "CollaborationRequest",
  });

  const isClosed = Boolean(
    conversation?.isClosed ||
      conversation?.status === "CLOSED" ||
      CLOSED_REQUEST_STATUSES.has(status)
  );
  const statusPayload = {
    requestId: request._id,
    status,
    conversationId: conversation?._id || null,
    isChatUnlocked: conversation?.isChatUnlocked ?? false,
    isClosed,
    conversationStatus: isClosed ? "CLOSED" : "OPEN",
  };

  emitToUser(request.userId, "request:status_updated", statusPayload);
  emitToUser(request.influencerUserId, "request:status_updated", statusPayload);

  if (conversation) {
    emitToConversation(conversation._id, "request:status_updated", statusPayload);
  }

  import("./vectorStore.service.js")
    .then((m) => {
      m.scheduleBusinessVectorSync({
        userId: request.userId,
        scopes: ["collaborations", "messages"],
        delayMs: 400,
      });
      m.scheduleInfluencerVectorSync({
        influencerId: request.influencerId,
        scopes: ["requests", "messages"],
        delayMs: 400,
      });
    })
    .catch(() => {});

  return {
    request,
    conversationId: conversation?._id || null,
    isChatUnlocked: conversation?.isChatUnlocked ?? false,
    isClosed,
    conversationStatus: isClosed ? "CLOSED" : "OPEN",
  };
}

export async function getActiveCollaborationWithInfluencer(userId, influencerId) {
  const existingActive = await CollaborationRequest.findOne({
    userId,
    influencerId,
    status: { $in: ACTIVE_REQUEST_STATUSES },
    "deletedBy.userId": { $ne: userId },
  })
    .select("_id status createdAt")
    .sort({ createdAt: -1 })
    .lean();

  if (!existingActive) {
    return { activeCollaboration: null };
  }

  const conversation = await Conversation.findOne({
    collaborationRequestId: existingActive._id,
  })
    .select("_id isChatUnlocked isClosed status deletedBy")
    .lean();

  if (
    !conversation ||
    conversation.isClosed ||
    conversation.status === "CLOSED" ||
    (Array.isArray(conversation.deletedBy) &&
      conversation.deletedBy.some((d) => String(d.userId) === String(userId)))
  ) {
    return { activeCollaboration: null };
  }

  return {
    activeCollaboration: {
      requestId: existingActive._id,
      status: existingActive.status,
      conversationId: conversation._id,
      isChatUnlocked: conversation.isChatUnlocked ?? false,
      isClosed: conversation.isClosed ?? false,
    },
  };
}

export async function getCollaborationRequestById(
  requestId,
  actorUserId,
  actorRole
) {
  const request = await CollaborationRequest.findById(requestId)
    .populate({
      path: "influencerId",
      select:
        "displayName avatarUrl location promotionModes responseStats chatSettings isVerified",
    })
    .populate("userId", "name email");

  if (!request) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Collaboration request not found");
  }

  const requesterId = request.userId?._id || request.userId;
  const isBusinessOwner = String(requesterId) === String(actorUserId);
  const isInfluencerOwner =
    String(request.influencerUserId) === String(actorUserId);

  if (!isBusinessOwner && !isInfluencerOwner) {
    throw new AppError(
      HTTP_STATUS.FORBIDDEN,
      "You are not a participant in this collaboration request"
    );
  }

  if (isInfluencerOwner && request.status === "REQUESTED") {
    request.status = "VIEWED";
    request.viewedByInfluencerAt = new Date();
    request.statusHistory.push({
      status: "VIEWED",
      updatedBy: actorUserId,
      note: "Viewed by influencer",
    });
    await request.save();
  }

  const conversation = await Conversation.findOne({
    collaborationRequestId: request._id,
  })
    .select("_id isChatUnlocked")
    .lean();

  const requestObj = request.toObject();
  if (actorRole === "INFLUENCER" || (isInfluencerOwner && !isBusinessOwner)) {
    delete requestObj.userPrivateStatus;
    delete requestObj.userPrivateNote;
  }

  return {
    request: requestObj,
    conversationId: conversation?._id || null,
    isChatUnlocked: conversation?.isChatUnlocked ?? false,
  };
}

export async function updateCollaborationPrivateStatus(
  requestId,
  actorUserId,
  { userPrivateStatus, userPrivateNote }
) {
  const request = await CollaborationRequest.findById(requestId);
  if (!request) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Collaboration request not found");
  }

  if (String(request.userId) !== String(actorUserId)) {
    throw new AppError(
      HTTP_STATUS.FORBIDDEN,
      "Only the requesting business user can update private status"
    );
  }

  request.userPrivateStatus = userPrivateStatus;
  if (userPrivateNote !== undefined) {
    request.userPrivateNote = userPrivateNote;
  }

  await request.save();

  import("./vectorStore.service.js")
    .then((m) =>
      m.scheduleBusinessVectorSync(actorUserId, {
        scopes: ["collaborations"],
      })
    )
    .catch(() => {});

  return { request };
}

export async function reconcileCollaborationStatuses() {
  // 1) Any closed conversation -> force linked active CollaborationRequest to COMPLETED
  const closedConvs = await Conversation.find({
    $or: [{ isClosed: true }, { status: "CLOSED" }],
  })
    .select("collaborationRequestId")
    .lean();

  const closedReqIds = closedConvs
    .map((c) => c.collaborationRequestId)
    .filter(Boolean);

  let updatedRequests = 0;
  if (closedReqIds.length > 0) {
    const reqRes = await CollaborationRequest.updateMany(
      {
        _id: { $in: closedReqIds },
        status: { $nin: ["COMPLETED", "REJECTED", "DECLINED", "ARCHIVED"] },
      },
      { $set: { status: "COMPLETED" } }
    );
    updatedRequests = reqRes.modifiedCount || 0;
  }

  // 2) Any completed/rejected/declined/archived request -> force linked Conversation closed
  const finishedReqs = await CollaborationRequest.find({
    status: { $in: ["COMPLETED", "REJECTED", "DECLINED", "ARCHIVED"] },
  })
    .select("_id status")
    .lean();

  let updatedConversations = 0;
  for (const req of finishedReqs) {
    const convRes = await Conversation.updateMany(
      {
        collaborationRequestId: req._id,
        $or: [
          { isClosed: { $ne: true } },
          { status: { $ne: "CLOSED" } },
          { collaborationStatus: { $ne: req.status } },
        ],
      },
      {
        $set: {
          isClosed: true,
          status: "CLOSED",
          collaborationStatus: req.status,
        },
      }
    );
    updatedConversations += convRes.modifiedCount || 0;
  }

  // 3) Backfill missing status="OPEN" on open conversations
  const openRes = await Conversation.updateMany(
    {
      isClosed: { $ne: true },
      status: { $exists: false },
    },
    { $set: { status: "OPEN" } }
  );

  // 4) Sync deletedBy from Conversations onto CollaborationRequests & clean orphaned requests
  const allConvs = await Conversation.find({})
    .select("_id collaborationRequestId isClosed status deletedBy")
    .lean();
  const convByReqId = new Map(
    allConvs.map((c) => [String(c.collaborationRequestId), c])
  );

  const allReqs = await CollaborationRequest.find({})
    .select("_id userId status deletedBy")
    .lean();

  let orphanedDeleted = 0;
  let syncedDeletedBy = 0;

  for (const reqDoc of allReqs) {
    const conv = convByReqId.get(String(reqDoc._id));
    if (!conv) {
      await CollaborationRequest.deleteOne({ _id: reqDoc._id });
      orphanedDeleted += 1;
      continue;
    }

    if (Array.isArray(conv.deletedBy) && conv.deletedBy.length > 0) {
      const existingSet = new Set(
        (reqDoc.deletedBy || []).map((d) => String(d.userId))
      );
      const missingEntries = conv.deletedBy.filter(
        (d) => d?.userId && !existingSet.has(String(d.userId))
      );
      const businessDeleted = conv.deletedBy.some(
        (d) => String(d.userId) === String(reqDoc.userId)
      );
      const needsDecline =
        businessDeleted &&
        ACTIVE_REQUEST_STATUSES.includes(String(reqDoc.status).toUpperCase());

      if (missingEntries.length > 0 || needsDecline) {
        const updateOps = {};
        if (missingEntries.length > 0) {
          updateOps.$push = { deletedBy: { $each: missingEntries } };
        }
        if (needsDecline) {
          updateOps.$set = {
            status: "DECLINED",
            closureReason: "Chat closed by business",
            closedBy: "BUSINESS",
          };
          await Conversation.updateOne(
            { _id: conv._id },
            {
              $set: {
                isClosed: true,
                status: "CLOSED",
                collaborationStatus: "DECLINED",
              },
            }
          );
        }
        await CollaborationRequest.updateOne({ _id: reqDoc._id }, updateOps);
        syncedDeletedBy += 1;
      }
    }
  }

  return {
    updatedRequests,
    updatedConversations,
    backfilledOpenConversations: openRes.modifiedCount || 0,
    orphanedDeleted,
    syncedDeletedBy,
  };
}

import Notification from "../models/Notification.model.js";
import { emitToUser } from "../config/socket.js";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import { AppError } from "../utils/AppError.js";

export async function createAndEmitNotification({
  recipientId,
  type,
  title,
  body,
  entityId = null,
  entityType = null,
}) {
  const notification = await Notification.create({
    recipientId,
    type,
    title,
    body,
    entityId,
    entityType,
  });

  emitToUser(recipientId, "notification:new", { notification });
  return notification;
}

export async function listMyNotifications(
  recipientId,
  { page = 1, limit = 20, unreadOnly }
) {
  const filter = { recipientId };
  if (unreadOnly === true) {
    filter.isRead = false;
  }

  const skip = (page - 1) * limit;

  const [items, totalItems, unreadCount] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    Notification.countDocuments(filter),
    Notification.countDocuments({ recipientId, isRead: false }),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalItems / limit));

  return {
    items,
    unreadCount,
    pagination: {
      page,
      limit,
      totalItems,
      totalPages,
      hasNextPage: page < totalPages,
    },
  };
}

export async function markNotificationRead(recipientId, notificationId) {
  const notification = await Notification.findOneAndUpdate(
    { _id: notificationId, recipientId },
    { isRead: true },
    { returnDocument: "after" }
  ).lean();

  if (!notification) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Notification not found");
  }

  return notification;
}

export async function markAllNotificationsRead(recipientId) {
  const result = await Notification.updateMany(
    { recipientId, isRead: false },
    { $set: { isRead: true } }
  );

  return { modifiedCount: result.modifiedCount };
}

import { HTTP_STATUS } from "../constants/httpStatus.js";
import * as notificationService from "../services/notification.service.js";

export async function listNotificationsController(req, res, next) {
  try {
    const data = await notificationService.listMyNotifications(
      req.user.userId,
      req.query
    );
    res.status(HTTP_STATUS.OK).json({
      success: true,
      data,
    });
  } catch (err) {
    next(err);
  }
}

export async function markNotificationReadController(req, res, next) {
  try {
    const notification = await notificationService.markNotificationRead(
      req.user.userId,
      req.params.id
    );
    res.status(HTTP_STATUS.OK).json({
      success: true,
      data: { notification },
    });
  } catch (err) {
    next(err);
  }
}

export async function markAllNotificationsReadController(req, res, next) {
  try {
    const data = await notificationService.markAllNotificationsRead(
      req.user.userId
    );
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: "All notifications marked as read",
      data,
    });
  } catch (err) {
    next(err);
  }
}

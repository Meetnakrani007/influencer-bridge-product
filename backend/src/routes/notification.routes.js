import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { requireActiveInfluencerSubscription } from "../middlewares/subscription.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  listNotificationsQuerySchema,
  notificationIdParamSchema,
} from "../validators/notification.validator.js";
import {
  listNotificationsController,
  markAllNotificationsReadController,
  markNotificationReadController,
} from "../controllers/notification.controller.js";

const router = Router();

router.use(authenticate);

router.get(
  "/",
  validate(listNotificationsQuerySchema),
  listNotificationsController
);
router.patch(
  "/read-all",
  requireActiveInfluencerSubscription,
  markAllNotificationsReadController
);
router.patch(
  "/:id/read",
  requireActiveInfluencerSubscription,
  validate(notificationIdParamSchema),
  markNotificationReadController
);

export default router;

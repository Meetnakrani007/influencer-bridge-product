import { Router } from "express";
import { authenticate } from "../middlewares/auth.middleware.js";
import { requireEmailVerified } from "../middlewares/emailVerified.middleware.js";
import { requireActiveInfluencerSubscription } from "../middlewares/subscription.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import { botQuerySchema } from "../validators/bot.validator.js";
import {
  queryBotController,
  retrieveBotContextController,
} from "../controllers/bot.controller.js";

const router = Router();

router.use(
  authenticate,
  requireEmailVerified,
  requireActiveInfluencerSubscription
);

router.post("/retrieve", validate(botQuerySchema), retrieveBotContextController);
router.post("/query", validate(botQuerySchema), queryBotController);

export default router;

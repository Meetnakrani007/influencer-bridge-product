import { Router } from "express";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import { AppError } from "../utils/AppError.js";
import { verifyAccessToken } from "../utils/jwt.js";
import { bridgeBotLimiter } from "../middlewares/rateLimit.middleware.js";
import { requireActiveInfluencerSubscription } from "../middlewares/subscription.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  chatSearchSchema,
  filterSearchSchema,
} from "../validators/search.validator.js";
import {
  chatSearchController,
  filterSearchController,
} from "../controllers/search.controller.js";

function requireBridgeBotAuth(req, _res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return next(
      new AppError(HTTP_STATUS.UNAUTHORIZED, "Please sign in to use BridgeBot.")
    );
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return next(
      new AppError(HTTP_STATUS.UNAUTHORIZED, "Please sign in to use BridgeBot.")
    );
  }

  try {
    const decoded = verifyAccessToken(token);
    req.user = {
      userId: decoded.userId,
      role: decoded.role,
      influencerId: decoded.influencerId || null,
      isVerified: decoded.isVerified,
      subExp: decoded.subExp,
    };
    return next();
  } catch {
    return next(
      new AppError(HTTP_STATUS.UNAUTHORIZED, "Please sign in to use BridgeBot.")
    );
  }
}

const router = Router();

router.get("/", validate(filterSearchSchema), filterSearchController);
router.get("/filters", validate(filterSearchSchema), filterSearchController);
router.post(
  "/chat",
  requireBridgeBotAuth,
  requireActiveInfluencerSubscription,
  bridgeBotLimiter,
  validate(chatSearchSchema),
  chatSearchController
);

export default router;

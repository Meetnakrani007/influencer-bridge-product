import crypto from "node:crypto";
import { Router } from "express";
import { env } from "../config/env.js";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import { subscriptionSweepController } from "../controllers/subscription.controller.js";

function requireCronSecret(req, res, next) {
  const expected = String(env.CRON_SECRET || "").trim();
  const provided = String(req.headers["x-cron-secret"] || "").trim();

  if (!expected || !provided) {
    return res.status(HTTP_STATUS.UNAUTHORIZED).json({
      success: false,
      code: "INVALID_CRON_SECRET",
      message: "Unauthorized: missing or unconfigured x-cron-secret",
    });
  }

  const a = Buffer.from(provided, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(HTTP_STATUS.UNAUTHORIZED).json({
      success: false,
      code: "INVALID_CRON_SECRET",
      message: "Unauthorized: invalid x-cron-secret",
    });
  }

  return next();
}

const router = Router();

router.post(
  "/cron/subscription-sweep",
  requireCronSecret,
  subscriptionSweepController
);

export default router;

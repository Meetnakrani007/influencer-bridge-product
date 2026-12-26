import rateLimit from "express-rate-limit";
import { verifyAccessToken } from "../utils/jwt.js";

function extractUserKey(req) {
  if (req.user?.userId) return `user:${req.user.userId}`;
  if (req.user?.id) return `user:${req.user.id}`;

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token) {
      try {
        const decoded = verifyAccessToken(token);
        if (decoded?.userId) {
          return `user:${decoded.userId}`;
        }
      } catch {
        // Invalid/expired token falls back to IP key safely
      }
    }
  }

  return `ip:${req.ip || req.socket?.remoteAddress || "unknown"}`;
}

function buildRateLimitHandler(message) {
  return (_req, res) => {
    res.status(429).json({
      success: false,
      code: "RATE_LIMITED",
      message,
    });
  };
}

export const generalApiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: extractUserKey,
  skip: (req) =>
    req.path === "/v1/health" ||
    req.path === "/health" ||
    req.originalUrl?.startsWith("/api/v1/health") ||
    req.originalUrl?.startsWith("/api/v1/payments/webhook"),
  handler: buildRateLimitHandler(
    "Too many requests. Please wait a moment and try again."
  ),
});

export const authSensitiveLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    const ip = req.ip || req.socket?.remoteAddress || "unknown";
    const email = String(req.body?.email || "").trim().toLowerCase();
    return email ? `auth:${ip}:${email}` : `auth:${ip}`;
  },
  handler: buildRateLimitHandler(
    "Too many authentication attempts. Please wait 15 minutes and try again."
  ),
});

export const paymentOrderLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: extractUserKey,
  handler: buildRateLimitHandler(
    "Too many payment attempts. Please wait a few minutes and try again."
  ),
});

export const bridgeBotLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: extractUserKey,
  handler: buildRateLimitHandler(
    "You've reached the temporary BridgeBot message limit. Please wait a moment and try again."
  ),
});

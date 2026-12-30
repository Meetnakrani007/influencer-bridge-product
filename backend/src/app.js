import fs from "node:fs";
import path from "node:path";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import morgan from "morgan";
import cookieParser from "cookie-parser";
import { env } from "./config/env.js";
import { buildCorsOriginOption } from "./config/cors.js";
import { generalApiLimiter } from "./middlewares/rateLimit.middleware.js";
import { sanitizeNoSqlInput } from "./middlewares/sanitize.middleware.js";
import { errorHandler, notFoundHandler } from "./middlewares/error.middleware.js";
import apiRoutes from "./routes/index.js";
import paymentRoutes from "./routes/payment.routes.js";
import { subscriptionWebhookController } from "./controllers/subscription.controller.js";

// Ensure local chat uploads directory exists on fresh cloud containers
fs.mkdirSync(path.resolve("uploads/chat"), { recursive: true });

const app = express();
app.set("trust proxy", 1);

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: "cross-origin" },
  })
);
app.use(
  cors({
    origin: buildCorsOriginOption(),
    credentials: true,
  })
);
app.use(morgan(env.NODE_ENV === "production" ? "combined" : "dev"));

// Health endpoints MUST be registered BEFORE any rate limiter or 404 handler
const healthPayload = () => ({
  status: "ok",
  service: "influencer-portal-backend",
  timestamp: new Date().toISOString(),
});

app.get("/", (_req, res) => {
  res.status(200).json(healthPayload());
});

app.get("/health", (_req, res) => {
  res.status(200).json(healthPayload());
});

app.get("/api/v1/health", (_req, res) => {
  res.status(200).json(healthPayload());
});

// Serve safe chat uploads with nosniff header (never execute uploaded files)
app.use(
  "/uploads",
  (_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    next();
  },
  express.static(path.resolve("uploads"), {
    dotfiles: "deny",
    index: false,
  })
);

// CRITICAL: Raw body parsers for Razorpay webhooks MUST be mounted before express.json()
app.use(
  "/api/v1/payments/webhook",
  express.raw({ type: "application/json" })
);
app.use("/api/v1/payments", paymentRoutes);
app.post(
  "/api/v1/subscription/webhook/razorpay",
  express.raw({ type: "application/json" }),
  subscriptionWebhookController
);

app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use(sanitizeNoSqlInput);

app.use("/api", generalApiLimiter);
app.use("/api/v1", apiRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;

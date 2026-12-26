import { ZodError } from "zod";
import { env } from "../config/env.js";

export function notFoundHandler(req, res, _next) {
  res.status(404).json({
    status: "error",
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      status: "error",
      message: "Validation failed",
      errors: err.flatten().fieldErrors,
    });
  }

  const statusCode = err.statusCode || 500;
  const message =
    statusCode >= 500 && env.NODE_ENV === "production"
      ? "Internal server error"
      : err.message || "Internal server error";

  if (statusCode >= 500) {
    console.error(err);
  }

  if (err?.code === "LIMIT_FILE_SIZE") {
    return res.status(400).json({
      success: false,
      status: "error",
      message: "Each attachment must be 5 MB or smaller.",
    });
  }

  if (err?.code === "LIMIT_FILE_COUNT" || err?.code === "LIMIT_UNEXPECTED_FILE") {
    return res.status(400).json({
      success: false,
      status: "error",
      message: "You can attach up to 3 files per message.",
    });
  }

  return res.status(statusCode).json({
    success: false,
    status: "error",
    message,
    ...(err.details ? err.details : {}),
    ...(env.NODE_ENV !== "production" && err.stack ? { stack: err.stack } : {}),
  });
}

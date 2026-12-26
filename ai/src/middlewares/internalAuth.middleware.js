import { env } from "../config/env.js";

export function requireInternalAuth(req, res, next) {
  const providedKey = req.headers["x-internal-api-key"];
  if (!providedKey || providedKey !== env.INTERNAL_API_KEY) {
    return res.status(401).json({
      success: false,
      message: "Unauthorized: invalid or missing x-internal-api-key",
    });
  }
  return next();
}

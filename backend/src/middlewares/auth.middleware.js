import { HTTP_STATUS } from "../constants/httpStatus.js";
import User from "../models/User.model.js";
import { AppError } from "../utils/AppError.js";
import { verifyAccessToken } from "../utils/jwt.js";

export async function authenticate(req, _res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return next(
      new AppError(HTTP_STATUS.UNAUTHORIZED, "Missing or invalid authorization header")
    );
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    return next(new AppError(HTTP_STATUS.UNAUTHORIZED, "Access token is required"));
  }

  let decoded;
  try {
    decoded = verifyAccessToken(token);
  } catch {
    return next(
      new AppError(HTTP_STATUS.UNAUTHORIZED, "Invalid or expired access token")
    );
  }

  try {
    const userState = await User.findById(decoded.userId)
      .select("isBanned isActive isEmailVerified")
      .lean();

    if (!userState) {
      return next(new AppError(HTTP_STATUS.UNAUTHORIZED, "Account not found"));
    }

    if (userState.isBanned) {
      return next(
        new AppError(
          HTTP_STATUS.FORBIDDEN,
          "This account has been permanently banned for repeated policy violations.",
          { code: "ACCOUNT_BANNED" }
        )
      );
    }

    if (!userState.isActive) {
      return next(
        new AppError(HTTP_STATUS.FORBIDDEN, "Account is deactivated")
      );
    }

    req.user = {
      userId: decoded.userId,
      role: decoded.role,
      isEmailVerified: Boolean(userState.isEmailVerified),
      ...(decoded.influencerId ? { influencerId: decoded.influencerId } : {}),
      ...(typeof decoded.isVerified === "boolean"
        ? { isVerified: decoded.isVerified }
        : {}),
      ...(typeof decoded.subExp === "number" ? { subExp: decoded.subExp } : {}),
    };
    return next();
  } catch (err) {
    return next(err);
  }
}

export function optionalAuth(req, _res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    req.user = null;
    return next();
  }

  const token = authHeader.slice(7).trim();
  if (!token) {
    req.user = null;
    return next();
  }

  try {
    const decoded = verifyAccessToken(token);
    req.user = {
      userId: decoded.userId,
      role: decoded.role,
      ...(decoded.influencerId ? { influencerId: decoded.influencerId } : {}),
      ...(typeof decoded.isVerified === "boolean"
        ? { isVerified: decoded.isVerified }
        : {}),
      ...(typeof decoded.subExp === "number" ? { subExp: decoded.subExp } : {}),
    };
  } catch {
    req.user = null;
  }

  return next();
}

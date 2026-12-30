import { HTTP_STATUS } from "../constants/httpStatus.js";

/**
 * Guards protected feature routes so unverified accounts must click
 * their email verification link before accessing the platform.
 */
export function requireEmailVerified(req, res, next) {
  if (!req.user) {
    return res.status(HTTP_STATUS.UNAUTHORIZED).json({
      success: false,
      message: "Authentication required.",
    });
  }

  if (req.user.isEmailVerified === false) {
    return res.status(HTTP_STATUS.FORBIDDEN).json({
      success: false,
      code: "EMAIL_NOT_VERIFIED",
      message:
        "Please click the verification link sent to your email address to activate your account.",
    });
  }

  return next();
}

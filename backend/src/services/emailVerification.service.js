import crypto from "node:crypto";
import { env } from "../config/env.js";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import User from "../models/User.model.js";
import { AppError } from "../utils/AppError.js";
import { sha256 } from "../utils/crypto.js";
import { getResendCooldown, setResendCooldown } from "./cache.service.js";
import { sendVerificationLinkEmail } from "./email.service.js";

const VERIFICATION_TTL_MS = 30 * 60 * 1000; // 30 minutes

function getFrontendBaseUrl() {
  const raw = env.FRONTEND_URL || env.CLIENT_URL || "http://localhost:5173";
  return String(raw).replace(/\/+$/, "");
}

function isTestTokenExposed() {
  return env.NODE_ENV !== "production";
}

export async function issueEmailVerificationLink(user) {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = sha256(rawToken);
  const expiresAt = new Date(Date.now() + VERIFICATION_TTL_MS);

  user.emailVerificationTokenHash = tokenHash;
  user.emailVerificationExpiresAt = expiresAt;
  await user.save();

  const verifyUrl = `${getFrontendBaseUrl()}/verify-email?token=${rawToken}`;

  let emailResult = { delivered: false, fallback: true };
  try {
    emailResult = await sendVerificationLinkEmail({
      to: user.email,
      verifyUrl,
      name: user.name,
      expiresMinutes: 30,
    });
  } catch (err) {
    if (env.NODE_ENV === "production" && !env.AUTH_TEST_MODE) {
      throw err;
    }
    console.warn(
      "[EmailVerification] Email send warning (non-fatal in dev/test):",
      err.message
    );
  }

  return {
    sent: true,
    expiresAt: expiresAt.toISOString(),
    delivered: Boolean(emailResult?.delivered),
    ...(isTestTokenExposed()
      ? {
          devVerificationToken: rawToken,
          devVerificationUrl: verifyUrl,
        }
      : {}),
  };
}

export async function verifyEmailToken(rawToken) {
  const cleanToken = String(rawToken || "").trim();
  if (!cleanToken) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      "Verification token is required.",
      { code: "INVALID_OR_EXPIRED_VERIFICATION_LINK" }
    );
  }

  const tokenHash = sha256(cleanToken);
  const now = new Date();

  const user = await User.findOne({
    emailVerificationTokenHash: tokenHash,
    emailVerificationExpiresAt: { $gt: now },
  }).select("+emailVerificationTokenHash");

  if (!user) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      "This verification link is invalid or has expired. Please request a new one.",
      { code: "INVALID_OR_EXPIRED_VERIFICATION_LINK" }
    );
  }

  user.isEmailVerified = true;
  user.emailVerifiedAt = now;
  user.emailVerificationTokenHash = null;
  user.emailVerificationExpiresAt = null;
  await user.save();

  return user;
}

export async function resendEmailVerificationLink(email) {
  const cleanEmail = String(email || "").trim().toLowerCase();

  if (getResendCooldown(cleanEmail)) {
    throw new AppError(
      HTTP_STATUS.TOO_MANY_REQUESTS,
      "Please wait 60 seconds before requesting another verification link.",
      { code: "VERIFICATION_RESEND_COOLDOWN" }
    );
  }

  setResendCooldown(cleanEmail);

  const user = await User.findOne({ email: cleanEmail });
  if (!user) {
    // Generic response to avoid account enumeration
    return {
      sent: true,
      message:
        "If an account exists with this email, a verification link has been sent.",
    };
  }

  if (user.isEmailVerified) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      "This email address is already verified.",
      { code: "EMAIL_ALREADY_VERIFIED" }
    );
  }

  const result = await issueEmailVerificationLink(user);
  return {
    ...result,
    message: "Verification link sent. Please check your email inbox.",
  };
}

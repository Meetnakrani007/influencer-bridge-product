import jwt from "jsonwebtoken";
import { env } from "../config/env.js";

export function signAccessToken(payload) {
  return jwt.sign(payload, env.JWT_ACCESS_SECRET, { expiresIn: "15m" });
}

export function signRefreshToken(payload) {
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, { expiresIn: "7d" });
}

export function verifyAccessToken(token) {
  return jwt.verify(token, env.JWT_ACCESS_SECRET);
}

export function verifyRefreshToken(token) {
  return jwt.verify(token, env.JWT_REFRESH_SECRET);
}

export function signEmailVerificationToken(email) {
  return jwt.sign(
    { purpose: "email_verification", email: String(email).toLowerCase() },
    env.JWT_ACCESS_SECRET,
    { expiresIn: "15m" }
  );
}

export function verifyEmailVerificationToken(token) {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
  if (decoded?.purpose !== "email_verification" || !decoded?.email) {
    throw new Error("Invalid email verification token");
  }
  return decoded;
}

export function signTwoFactorToken(userId, email) {
  return jwt.sign(
    { purpose: "two_factor_login", userId: String(userId), email: String(email).toLowerCase() },
    env.JWT_ACCESS_SECRET,
    { expiresIn: "5m" }
  );
}

export function verifyTwoFactorToken(token) {
  const decoded = jwt.verify(token, env.JWT_ACCESS_SECRET);
  if (decoded?.purpose !== "two_factor_login" || !decoded?.userId) {
    throw new Error("Invalid 2FA token");
  }
  return decoded;
}

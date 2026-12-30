import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { OAuth2Client } from "google-auth-library";
import { generateSecret, generateURI, verifySync } from "otplib";
import QRCode from "qrcode";
import { env } from "../config/env.js";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import { ROLES } from "../constants/roles.js";
import InfluencerProfile from "../models/InfluencerProfile.model.js";
import User from "../models/User.model.js";
import { AppError } from "../utils/AppError.js";
import {
  decryptSecret,
  encryptSecret,
  generateBackupCodes,
  generateNumericOtp,
  normalizeBackupCode,
  sha256,
  timingSafeEqualHex,
} from "../utils/crypto.js";
import {
  storeDel,
  storeGet,
  storeIncrWithTtl,
  storeSet,
} from "../utils/ephemeralStore.js";
import {
  bumpInfluencerCacheVersion,
  setSubStatusCache,
} from "./cache.service.js";
import {
  buildSubCacheEntry,
  getEffectiveRenewalDetails,
} from "./subscription.service.js";
import { assertNotBlacklisted } from "./moderation.service.js";
import {
  sendPasswordResetOtpEmail,
  sendTwoFactorRecoveryOtpEmail,
  sendVerificationOtpEmail,
} from "./email.service.js";
import {
  issueEmailVerificationLink,
  verifyEmailToken,
} from "./emailVerification.service.js";
import {
  signAccessToken,
  signEmailVerificationToken,
  signRefreshToken,
  signTwoFactorToken,
  verifyEmailVerificationToken,
  verifyRefreshToken,
  verifyTwoFactorToken,
} from "../utils/jwt.js";

const OTP_TTL_SECONDS = 600; // 10 minutes
const OTP_COOLDOWN_SECONDS = 60;
const MAX_OTP_ATTEMPTS = 5;
const TWO_FA_LOCK_TTL_SECONDS = 900; // 15 minutes
const MAX_TWO_FA_ATTEMPTS = 5;

export function sanitizeUser(user) {
  const obj = typeof user.toObject === "function" ? user.toObject() : { ...user };
  delete obj.passwordHash;
  delete obj.refreshTokenHash;
  delete obj.twoFactorSecret;
  delete obj.twoFactorBackupCodes;
  delete obj.emailVerificationTokenHash;
  return obj;
}

export async function issueAndStoreTokens(user, profileOverride = null) {
  const tokenPayload = {
    userId: user._id.toString(),
    role: user.role,
  };

  if (user.role === ROLES.INFLUENCER) {
    const profile =
      profileOverride ||
      (await InfluencerProfile.findOne({ userId: user._id })
        .select("_id userId isVerified subscriptionStatus subscriptionExpiresAt")
        .lean());

    if (profile) {
      tokenPayload.influencerId = String(profile._id);
      tokenPayload.isVerified = Boolean(profile.isVerified);
      tokenPayload.subExp = profile.subscriptionExpiresAt
        ? new Date(profile.subscriptionExpiresAt).getTime()
        : 0;
      const cacheEntry = buildSubCacheEntry(profile);
      setSubStatusCache(profile._id, cacheEntry);
      setSubStatusCache(user._id, cacheEntry);
    } else {
      tokenPayload.isVerified = false;
      tokenPayload.subExp = 0;
    }
  }

  const accessToken = signAccessToken(tokenPayload);
  const refreshToken = signRefreshToken({
    userId: user._id.toString(),
    role: user.role,
  });

  user.refreshTokenHash = await bcrypt.hash(sha256(refreshToken), 10);
  await user.save();

  return { accessToken, refreshToken };
}

function verifyTotpCode(secret, code) {
  const clean = String(code || "").replace(/\s+/g, "");
  if (!/^\d{6}$/.test(clean) || !secret) return false;
  try {
    const result = verifySync({ token: clean, secret, epochTolerance: 30 });
    return Boolean(result?.valid);
  } catch {
    return false;
  }
}

async function consumeBackupCodeIfValid(user, rawCode) {
  const normalized = normalizeBackupCode(rawCode);
  if (!normalized || !Array.isArray(user.twoFactorBackupCodes)) return false;
  const candidateHash = sha256(normalized);

  const matchIdx = user.twoFactorBackupCodes.findIndex(
    (entry) => !entry.used && timingSafeEqualHex(entry.codeHash, candidateHash)
  );
  if (matchIdx === -1) return false;

  user.twoFactorBackupCodes[matchIdx].used = true;
  await user.save();
  return true;
}

/* -------------------------------------------------------------------------- */
/* Registration Email OTP                                                     */
/* -------------------------------------------------------------------------- */

export async function sendRegisterOtp(email) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  await assertNotBlacklisted({ email: cleanEmail });
  const existing = await User.findOne({ email: cleanEmail }).select("_id").lean();
  if (existing) {
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      "An account with this email already exists."
    );
  }

  const otpKey = `otp:reg:${cleanEmail}`;
  const triesKey = `otp:reg:tries:${cleanEmail}`;
  const cooldownKey = `otp:reg:cooldown:${cleanEmail}`;
  if (await storeGet(cooldownKey)) {
    throw new AppError(
      HTTP_STATUS.TOO_MANY_REQUESTS,
      "Please wait 60 seconds before requesting another OTP.",
      { code: "OTP_COOLDOWN" }
    );
  }

  const otp = generateNumericOtp();
  await storeSet(otpKey, sha256(otp), OTP_TTL_SECONDS);
  await storeDel(triesKey);
  await storeSet(cooldownKey, "1", OTP_COOLDOWN_SECONDS);

  try {
    await sendVerificationOtpEmail(cleanEmail, otp);
  } catch (err) {
    await storeDel(otpKey, triesKey, cooldownKey);
    throw err;
  }

  return {
    sent: true,
    expiresInSeconds: OTP_TTL_SECONDS,
    cooldownSeconds: OTP_COOLDOWN_SECONDS,
  };
}

export async function verifyRegisterOtp(email, otp) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  const otpKey = `otp:reg:${cleanEmail}`;
  const triesKey = `otp:reg:tries:${cleanEmail}`;

  const storedHash = await storeGet(otpKey);
  if (!storedHash) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      "Verification code expired or not found. Please request a new OTP."
    );
  }

  const attempts = Number((await storeGet(triesKey)) || 0);
  if (attempts >= MAX_OTP_ATTEMPTS) {
    await storeDel(otpKey, triesKey);
    throw new AppError(
      HTTP_STATUS.TOO_MANY_REQUESTS,
      "Too many wrong OTP attempts. Please request a new verification code.",
      { code: "OTP_MAX_ATTEMPTS" }
    );
  }

  if (!timingSafeEqualHex(storedHash, sha256(String(otp || "").trim()))) {
    const nextTries = await storeIncrWithTtl(triesKey, OTP_TTL_SECONDS);
    if (nextTries >= MAX_OTP_ATTEMPTS) {
      await storeDel(otpKey, triesKey);
      throw new AppError(
        HTTP_STATUS.TOO_MANY_REQUESTS,
        "Too many wrong OTP attempts. Please request a new verification code.",
        { code: "OTP_MAX_ATTEMPTS" }
      );
    }
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `Invalid OTP code. ${MAX_OTP_ATTEMPTS - nextTries} attempt(s) remaining.`
    );
  }

  await storeDel(otpKey, triesKey, `otp:reg:cooldown:${cleanEmail}`);
  const emailVerificationToken = signEmailVerificationToken(cleanEmail);

  return {
    verified: true,
    emailVerificationToken,
  };
}

/* -------------------------------------------------------------------------- */
/* Business Registration / Login / Refresh / Logout / Me                      */
/* -------------------------------------------------------------------------- */

export async function registerBusiness({
  name,
  email,
  phone,
  password,
  emailVerificationToken,
}) {
  const cleanEmail = String(email || "").trim().toLowerCase();

  let isEmailVerified = false;
  if (emailVerificationToken) {
    try {
      const decoded = verifyEmailVerificationToken(emailVerificationToken);
      if (decoded.email !== cleanEmail) {
        throw new Error("Email mismatch");
      }
      isEmailVerified = true;
    } catch {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        "Email verification expired or invalid. Please verify your email again."
      );
    }
  }

  await assertNotBlacklisted({ email: cleanEmail, phone });

  const existing = await User.findOne({
    $or: [{ email: cleanEmail }, ...(phone ? [{ phone }] : [])],
  }).lean();
  if (existing) {
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      "An account with this email or phone already exists"
    );
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({
    name,
    email: cleanEmail,
    ...(phone ? { phone } : {}),
    passwordHash,
    authProvider: "local",
    role: ROLES.BUSINESS,
    isEmailVerified,
    ...(isEmailVerified ? { emailVerifiedAt: new Date() } : {}),
  });

  if (!isEmailVerified) {
    const verification = await issueEmailVerificationLink(user);
    return {
      requiresEmailVerification: true,
      message:
        "Registration successful. Please click the verification link sent to your email to activate your account.",
      user: sanitizeUser(user),
      ...(verification.devVerificationToken
        ? {
            devVerificationToken: verification.devVerificationToken,
            devVerificationUrl: verification.devVerificationUrl,
          }
        : {}),
    };
  }

  const { accessToken, refreshToken } = await issueAndStoreTokens(user);

  return {
    requiresEmailVerification: false,
    user: sanitizeUser(user),
    accessToken,
    refreshToken,
  };
}

export async function registerUserWithEmailLink({
  name,
  email,
  phone,
  password,
  role = "business",
}) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  const normalizedRole = String(role || "business").toLowerCase();
  if (normalizedRole === "admin") {
    throw new AppError(
      HTTP_STATUS.FORBIDDEN,
      "Admin self-registration is not allowed."
    );
  }
  const targetRole =
    normalizedRole === "influencer" ? ROLES.INFLUENCER : ROLES.BUSINESS;

  await assertNotBlacklisted({ email: cleanEmail, ...(phone ? { phone } : {}) });

  const existing = await User.findOne({
    $or: [{ email: cleanEmail }, ...(phone ? [{ phone }] : [])],
  }).lean();
  if (existing) {
    throw new AppError(
      HTTP_STATUS.CONFLICT,
      "An account with this email or phone already exists"
    );
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await User.create({
    name,
    email: cleanEmail,
    ...(phone ? { phone } : {}),
    passwordHash,
    authProvider: "local",
    role: targetRole,
    isEmailVerified: false,
  });

  const verification = await issueEmailVerificationLink(user);

  return {
    requiresEmailVerification: true,
    message:
      "Registration successful. Please click the verification link sent to your email to activate your account.",
    user: sanitizeUser(user),
    ...(verification.devVerificationToken
      ? {
          devVerificationToken: verification.devVerificationToken,
          devVerificationUrl: verification.devVerificationUrl,
        }
      : {}),
  };
}

export async function verifyEmailAndIssueTokens(rawToken) {
  const user = await verifyEmailToken(rawToken);
  const tokens = await issueAndStoreTokens(user);

  import("./vectorStore.service.js")
    .then(async (m) => {
      if (user.role === ROLES.BUSINESS) {
        await m.syncBusinessPrivateChunks(user._id);
      } else if (user.role === ROLES.INFLUENCER) {
        const inf = await InfluencerProfile.findOne({ userId: user._id })
          .select("_id")
          .lean();
        if (inf) {
          await m.syncInfluencerPrivateChunks(inf._id);
          m.scheduleAdminVectorRefresh({ influencerId: inf._id });
        }
      }
    })
    .catch(() => {});

  return {
    verified: true,
    user: sanitizeUser(user),
    ...tokens,
  };
}

export async function googleAuthLogin({
  idToken,
  role = "business",
  testGoogleProfile = null,
}) {
  const isDevTestToken =
    env.NODE_ENV !== "production" &&
    env.AUTH_TEST_MODE === true &&
    idToken === "google_test_token";

  let googlePayload = null;
  if (isDevTestToken) {
    if (!testGoogleProfile?.email || !testGoogleProfile?.googleId) {
      throw new AppError(
        HTTP_STATUS.BAD_REQUEST,
        "testGoogleProfile with googleId and email is required in AUTH_TEST_MODE."
      );
    }
    googlePayload = {
      sub: String(testGoogleProfile.googleId).trim(),
      email: String(testGoogleProfile.email).trim().toLowerCase(),
      name: String(testGoogleProfile.name || "Google User").trim(),
      picture: testGoogleProfile.picture || null,
    };
  } else {
    if (!env.GOOGLE_CLIENT_ID) {
      throw new AppError(
        HTTP_STATUS.BAD_GATEWAY,
        "Google OAuth is not configured on this server (missing GOOGLE_CLIENT_ID).",
        { code: "GOOGLE_NOT_CONFIGURED" }
      );
    }
    try {
      const client = new OAuth2Client(env.GOOGLE_CLIENT_ID);
      const ticket = await client.verifyIdToken({
        idToken,
        audience: env.GOOGLE_CLIENT_ID,
      });
      const payload = ticket.getPayload();
      if (!payload?.sub || !payload?.email) {
        throw new Error("Missing Google subject or email");
      }
      googlePayload = {
        sub: String(payload.sub),
        email: String(payload.email).trim().toLowerCase(),
        name: String(payload.name || payload.email.split("@")[0]).trim(),
        picture: payload.picture || null,
      };
    } catch (err) {
      throw new AppError(
        HTTP_STATUS.UNAUTHORIZED,
        `Invalid Google ID token: ${err.message}`,
        { code: "INVALID_GOOGLE_TOKEN" }
      );
    }
  }

  await assertNotBlacklisted({ email: googlePayload.email });

  const requestedRole = String(role || "business").toLowerCase();
  if (requestedRole === "admin") {
    throw new AppError(
      HTTP_STATUS.FORBIDDEN,
      "Admin self-registration via Google is not allowed."
    );
  }
  if (requestedRole === "influencer") {
    throw new AppError(
      HTTP_STATUS.FORBIDDEN,
      "Influencer registration via Google is disabled. Please register with your email and password."
    );
  }
  const newUserRole = ROLES.BUSINESS;

  let user = await User.findOne({
    $or: [{ googleId: googlePayload.sub }, { email: googlePayload.email }],
  }).select("+passwordHash");

  if (user) {
    if (user.isBanned) {
      throw new AppError(
        HTTP_STATUS.FORBIDDEN,
        "This account has been permanently banned for repeated policy violations.",
        { code: "ACCOUNT_BANNED" }
      );
    }
    if (!user.isActive) {
      throw new AppError(HTTP_STATUS.FORBIDDEN, "Account is deactivated");
    }
    if (user.role === ROLES.INFLUENCER) {
      throw new AppError(
        HTTP_STATUS.FORBIDDEN,
        "Google sign-in is not available for Influencer accounts. Please sign in with your email and password."
      );
    }

    user.googleId = user.googleId || googlePayload.sub;
    user.authProvider = user.passwordHash ? "hybrid" : "google";
    if (!user.avatarUrl && googlePayload.picture) {
      user.avatarUrl = googlePayload.picture;
    }
    await user.save();
  } else {
    user = await User.create({
      name: googlePayload.name,
      email: googlePayload.email,
      authProvider: "google",
      googleId: googlePayload.sub,
      role: newUserRole,
      avatarUrl: googlePayload.picture || null,
      isActive: true,
      isEmailVerified: false,
    });
  }

  if (!user.isEmailVerified && env.GOOGLE_REQUIRE_EMAIL_LINK_VERIFY) {
    const verification = await issueEmailVerificationLink(user);
    return {
      requiresEmailVerification: true,
      message:
        "Google sign-in successful. Please click the verification link sent to your email to activate your account.",
      user: sanitizeUser(user),
      ...(verification.devVerificationToken
        ? {
            devVerificationToken: verification.devVerificationToken,
            devVerificationUrl: verification.devVerificationUrl,
          }
        : {}),
    };
  }

  const tokens = await issueAndStoreTokens(user);
  return {
    requiresEmailVerification: false,
    user: sanitizeUser(user),
    ...tokens,
  };
}

export async function loginUser({ email, password }) {
  const user = await User.findOne({ email }).select("+passwordHash");
  if (!user) {
    throw new AppError(HTTP_STATUS.UNAUTHORIZED, "Invalid email or password");
  }

  if (user.isBanned) {
    throw new AppError(
      HTTP_STATUS.FORBIDDEN,
      "This account has been permanently banned for repeated policy violations.",
      { code: "ACCOUNT_BANNED" }
    );
  }

  if (!user.isActive) {
    throw new AppError(HTTP_STATUS.FORBIDDEN, "Account is deactivated");
  }

  if (!user.passwordHash) {
    throw new AppError(
      HTTP_STATUS.UNAUTHORIZED,
      "This account uses Google Sign-In. Please continue with Google."
    );
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) {
    throw new AppError(HTTP_STATUS.UNAUTHORIZED, "Invalid email or password");
  }

  if (user.isEmailVerified === false) {
    throw new AppError(
      HTTP_STATUS.FORBIDDEN,
      "Please click the verification link sent to your email address to verify your account.",
      { code: "EMAIL_NOT_VERIFIED" }
    );
  }

  if (user.twoFactorEnabled) {
    const twoFactorToken = signTwoFactorToken(user._id, user.email);
    return {
      requires2FA: true,
      twoFactorToken,
      email: user.email,
    };
  }

  const { accessToken, refreshToken } = await issueAndStoreTokens(user);

  return {
    requires2FA: false,
    user: sanitizeUser(user),
    accessToken,
    refreshToken,
  };
}

export async function verifyLogin2FA({ twoFactorToken, code, isBackupCode = false }) {
  let decoded;
  try {
    decoded = verifyTwoFactorToken(twoFactorToken);
  } catch {
    throw new AppError(
      HTTP_STATUS.UNAUTHORIZED,
      "2FA session expired. Please sign in again."
    );
  }

  const triesKey = `2fa:login:tries:${decoded.userId}`;
  const currentTries = Number((await storeGet(triesKey)) || 0);
  if (currentTries >= MAX_TWO_FA_ATTEMPTS) {
    throw new AppError(
      HTTP_STATUS.TOO_MANY_REQUESTS,
      "Too many wrong 2FA attempts. Please wait 15 minutes and try again.",
      { code: "TWO_FA_MAX_ATTEMPTS" }
    );
  }

  const user = await User.findById(decoded.userId).select(
    "+twoFactorSecret +twoFactorBackupCodes"
  );
  if (!user || !user.isActive || !user.twoFactorEnabled) {
    throw new AppError(
      HTTP_STATUS.UNAUTHORIZED,
      "Unable to verify 2FA for this account."
    );
  }

  let valid = false;
  if (isBackupCode) {
    valid = await consumeBackupCodeIfValid(user, code);
  } else {
    const secret = decryptSecret(user.twoFactorSecret);
    valid = verifyTotpCode(secret, code);
  }

  if (!valid) {
    const nextTries = await storeIncrWithTtl(triesKey, TWO_FA_LOCK_TTL_SECONDS);
    if (nextTries >= MAX_TWO_FA_ATTEMPTS) {
      throw new AppError(
        HTTP_STATUS.TOO_MANY_REQUESTS,
        "Too many wrong 2FA attempts. Please wait 15 minutes and try again.",
        { code: "TWO_FA_MAX_ATTEMPTS" }
      );
    }
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      isBackupCode
        ? `Invalid or already-used backup code. ${MAX_TWO_FA_ATTEMPTS - nextTries} attempt(s) remaining.`
        : `Invalid 6-digit authenticator code. ${MAX_TWO_FA_ATTEMPTS - nextTries} attempt(s) remaining.`
    );
  }

  await storeDel(triesKey);
  const { accessToken, refreshToken } = await issueAndStoreTokens(user);

  return {
    user: sanitizeUser(user),
    accessToken,
    refreshToken,
  };
}

/* -------------------------------------------------------------------------- */
/* Google Authenticator (TOTP) Setup / Disable / Backup Codes                 */
/* -------------------------------------------------------------------------- */

export async function setup2FA(userId) {
  const user = await User.findById(userId).select("email twoFactorEnabled");
  if (!user) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "User not found");
  }
  if (user.twoFactorEnabled) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      "Two-factor authentication is already enabled on this account."
    );
  }

  const secret = generateSecret();
  const otpauthUri = generateURI({
    issuer: "InfluencerBridge",
    label: user.email,
    secret,
  });
  const qrCodeDataUrl = await QRCode.toDataURL(otpauthUri, {
    width: 240,
    margin: 2,
  });

  await storeSet(`2fa:setup:${user._id}`, encryptSecret(secret), OTP_TTL_SECONDS);

  return {
    qrCodeDataUrl,
    manualEntryKey: secret,
  };
}

export async function verifySetup2FA(userId, code) {
  const pendingKey = `2fa:setup:${userId}`;
  const encryptedPending = await storeGet(pendingKey);
  if (!encryptedPending) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      "2FA setup session expired. Please generate a new QR code."
    );
  }

  const secret = decryptSecret(encryptedPending);
  if (!verifyTotpCode(secret, code)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      "Invalid 6-digit code. Make sure your phone clock is set automatically."
    );
  }

  const backupCodes = generateBackupCodes(8);
  const backupCodeDocs = backupCodes.map((c) => ({
    codeHash: sha256(normalizeBackupCode(c)),
    used: false,
  }));

  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "User not found");
  }

  user.twoFactorEnabled = true;
  user.twoFactorSecret = encryptSecret(secret);
  user.twoFactorBackupCodes = backupCodeDocs;
  await user.save();

  await storeDel(pendingKey);

  return {
    enabled: true,
    backupCodes,
    user: sanitizeUser(user),
  };
}

export async function disable2FA(userId, { password, code, isBackupCode = false }) {
  const user = await User.findById(userId).select(
    "+passwordHash +twoFactorSecret +twoFactorBackupCodes"
  );
  if (!user) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "User not found");
  }
  if (!user.twoFactorEnabled) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, "2FA is not currently enabled.");
  }

  const pwOk = await bcrypt.compare(password, user.passwordHash);
  if (!pwOk) {
    throw new AppError(HTTP_STATUS.UNAUTHORIZED, "Current password is incorrect.");
  }

  let valid = false;
  if (isBackupCode) {
    valid = await consumeBackupCodeIfValid(user, code);
  } else {
    valid = verifyTotpCode(decryptSecret(user.twoFactorSecret), code);
  }

  if (!valid) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      isBackupCode ? "Invalid or used backup code." : "Invalid 6-digit code."
    );
  }

  user.twoFactorEnabled = false;
  user.twoFactorSecret = null;
  user.twoFactorBackupCodes = [];
  await user.save();

  return {
    disabled: true,
    user: sanitizeUser(user),
  };
}

export async function regenerateBackupCodes(userId, code) {
  const user = await User.findById(userId).select(
    "+twoFactorSecret +twoFactorBackupCodes"
  );
  if (!user || !user.twoFactorEnabled) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, "2FA is not enabled.");
  }

  const secret = decryptSecret(user.twoFactorSecret);
  if (!verifyTotpCode(secret, code)) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      "Invalid 6-digit authenticator code."
    );
  }

  const backupCodes = generateBackupCodes(8);
  user.twoFactorBackupCodes = backupCodes.map((c) => ({
    codeHash: sha256(normalizeBackupCode(c)),
    used: false,
  }));
  await user.save();

  return { backupCodes };
}

/* -------------------------------------------------------------------------- */
/* Lost-Phone 2FA Recovery via Email OTP                                      */
/* -------------------------------------------------------------------------- */

export async function send2FARecoveryOtp(twoFactorToken) {
  let decoded;
  try {
    decoded = verifyTwoFactorToken(twoFactorToken);
  } catch {
    throw new AppError(
      HTTP_STATUS.UNAUTHORIZED,
      "2FA session expired. Please sign in again."
    );
  }

  const user = await User.findById(decoded.userId).select("email twoFactorEnabled");
  if (!user || !user.twoFactorEnabled) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, "2FA recovery not available.");
  }

  const otpKey = `otp:2fa_rec:${user._id}`;
  const triesKey = `otp:2fa_rec:tries:${user._id}`;
  const cooldownKey = `otp:2fa_rec:cooldown:${user._id}`;
  if (await storeGet(cooldownKey)) {
    throw new AppError(
      HTTP_STATUS.TOO_MANY_REQUESTS,
      "Please wait 60 seconds before requesting another recovery code.",
      { code: "OTP_COOLDOWN" }
    );
  }

  const otp = generateNumericOtp();
  await storeSet(otpKey, sha256(otp), OTP_TTL_SECONDS);
  await storeDel(triesKey);
  await storeSet(cooldownKey, "1", OTP_COOLDOWN_SECONDS);

  try {
    await sendTwoFactorRecoveryOtpEmail(user.email, otp);
  } catch (err) {
    await storeDel(otpKey, triesKey, cooldownKey);
    throw err;
  }

  return {
    sent: true,
    expiresInSeconds: OTP_TTL_SECONDS,
    cooldownSeconds: OTP_COOLDOWN_SECONDS,
  };
}

export async function verify2FARecoveryOtp(twoFactorToken, otp) {
  let decoded;
  try {
    decoded = verifyTwoFactorToken(twoFactorToken);
  } catch {
    throw new AppError(
      HTTP_STATUS.UNAUTHORIZED,
      "2FA session expired. Please sign in again."
    );
  }

  const otpKey = `otp:2fa_rec:${decoded.userId}`;
  const triesKey = `otp:2fa_rec:tries:${decoded.userId}`;
  const storedHash = await storeGet(otpKey);

  if (!storedHash) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      "Recovery code expired or not found. Please request a new code."
    );
  }

  const attempts = Number((await storeGet(triesKey)) || 0);
  if (attempts >= MAX_OTP_ATTEMPTS) {
    await storeDel(otpKey, triesKey);
    throw new AppError(
      HTTP_STATUS.TOO_MANY_REQUESTS,
      "Too many wrong attempts. Please request a new recovery code.",
      { code: "OTP_MAX_ATTEMPTS" }
    );
  }

  if (!timingSafeEqualHex(storedHash, sha256(String(otp || "").trim()))) {
    const nextTries = await storeIncrWithTtl(triesKey, OTP_TTL_SECONDS);
    if (nextTries >= MAX_OTP_ATTEMPTS) {
      await storeDel(otpKey, triesKey);
      throw new AppError(
        HTTP_STATUS.TOO_MANY_REQUESTS,
        "Too many wrong attempts. Please request a new recovery code.",
        { code: "OTP_MAX_ATTEMPTS" }
      );
    }
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `Invalid recovery code. ${MAX_OTP_ATTEMPTS - nextTries} attempt(s) remaining.`
    );
  }

  const user = await User.findById(decoded.userId);
  if (!user || !user.isActive) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Account not found.");
  }

  user.twoFactorEnabled = false;
  user.twoFactorSecret = null;
  user.twoFactorBackupCodes = [];
  await storeDel(otpKey, triesKey, `otp:2fa_rec:cooldown:${user._id}`, `2fa:login:tries:${user._id}`);

  const { accessToken, refreshToken } = await issueAndStoreTokens(user);

  return {
    user: sanitizeUser(user),
    accessToken,
    refreshToken,
    twoFactorDisabled: true,
  };
}

/* -------------------------------------------------------------------------- */
/* Forgot / Reset / Change Password                                           */
/* -------------------------------------------------------------------------- */

export async function forgotPassword(email) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  const user = await User.findOne({ email: cleanEmail }).select("email isActive").lean();

  if (user && user.isActive) {
    const cooldownKey = `otp:reset:cooldown:${cleanEmail}`;
    const coolingDown = await storeGet(cooldownKey);
    if (!coolingDown) {
      const otp = generateNumericOtp();
      await storeSet(`otp:reset:${cleanEmail}`, sha256(otp), OTP_TTL_SECONDS);
      await storeDel(`otp:reset:tries:${cleanEmail}`);
      await storeSet(cooldownKey, "1", OTP_COOLDOWN_SECONDS);
      await sendPasswordResetOtpEmail(cleanEmail, otp).catch((err) => {
        console.warn("[ForgotPassword] Email send failed:", err.message);
      });
    }
  }

  // Always return generic message (prevents account enumeration)
  return {
    sent: true,
    message:
      "If an account exists with this email, we have sent a 6-digit reset code.",
  };
}

export async function resetPassword({ email, otp, newPassword }) {
  const cleanEmail = String(email || "").trim().toLowerCase();
  const otpKey = `otp:reset:${cleanEmail}`;
  const triesKey = `otp:reset:tries:${cleanEmail}`;
  const storedHash = await storeGet(otpKey);

  if (!storedHash) {
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      "Reset code expired or not found. Please request a new code."
    );
  }

  const attempts = Number((await storeGet(triesKey)) || 0);
  if (attempts >= MAX_OTP_ATTEMPTS) {
    await storeDel(otpKey, triesKey);
    throw new AppError(
      HTTP_STATUS.TOO_MANY_REQUESTS,
      "Too many wrong attempts. Please request a new reset code.",
      { code: "OTP_MAX_ATTEMPTS" }
    );
  }

  if (!timingSafeEqualHex(storedHash, sha256(String(otp || "").trim()))) {
    const nextTries = await storeIncrWithTtl(triesKey, OTP_TTL_SECONDS);
    if (nextTries >= MAX_OTP_ATTEMPTS) {
      await storeDel(otpKey, triesKey);
      throw new AppError(
        HTTP_STATUS.TOO_MANY_REQUESTS,
        "Too many wrong attempts. Please request a new reset code.",
        { code: "OTP_MAX_ATTEMPTS" }
      );
    }
    throw new AppError(
      HTTP_STATUS.BAD_REQUEST,
      `Invalid reset code. ${MAX_OTP_ATTEMPTS - nextTries} attempt(s) remaining.`
    );
  }

  const user = await User.findOne({ email: cleanEmail });
  if (!user) {
    throw new AppError(HTTP_STATUS.BAD_REQUEST, "Unable to reset password.");
  }

  user.passwordHash = await bcrypt.hash(newPassword, 10);
  user.refreshTokenHash = null; // Revoke all existing sessions
  await user.save();

  await storeDel(otpKey, triesKey, `otp:reset:cooldown:${cleanEmail}`);

  return { reset: true };
}

export async function changePassword(userId, { currentPassword, newPassword }) {
  const user = await User.findById(userId).select("+passwordHash");
  if (!user) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "User not found");
  }

  const pwOk = await bcrypt.compare(currentPassword, user.passwordHash);
  if (!pwOk) {
    throw new AppError(HTTP_STATUS.UNAUTHORIZED, "Current password is incorrect.");
  }

  user.passwordHash = await bcrypt.hash(newPassword, 10);
  const tokens = await issueAndStoreTokens(user);

  return {
    changed: true,
    user: sanitizeUser(user),
    ...tokens,
  };
}

/* -------------------------------------------------------------------------- */
/* Refresh / Logout / Get Me / Update Me                                      */
/* -------------------------------------------------------------------------- */

export async function refreshAuthToken(refreshToken) {
  if (!refreshToken) {
    throw new AppError(HTTP_STATUS.UNAUTHORIZED, "Refresh token is required");
  }

  let decoded;
  try {
    decoded = verifyRefreshToken(refreshToken);
  } catch {
    throw new AppError(
      HTTP_STATUS.UNAUTHORIZED,
      "Invalid or expired refresh token"
    );
  }

  const user = await User.findById(decoded.userId).select("+refreshTokenHash");
  if (!user || user.isBanned) {
    throw new AppError(
      HTTP_STATUS.FORBIDDEN,
      "This account has been permanently banned for repeated policy violations.",
      { code: "ACCOUNT_BANNED" }
    );
  }
  if (!user.isActive || !user.refreshTokenHash) {
    throw new AppError(HTTP_STATUS.UNAUTHORIZED, "Refresh token revoked");
  }

  const isTokenValid = await bcrypt.compare(
    sha256(refreshToken),
    user.refreshTokenHash
  );
  if (!isTokenValid) {
    throw new AppError(HTTP_STATUS.UNAUTHORIZED, "Refresh token revoked");
  }

  const tokens = await issueAndStoreTokens(user);

  return {
    user: sanitizeUser(user),
    ...tokens,
  };
}

export async function logoutUser(userId) {
  await User.findByIdAndUpdate(userId, { refreshTokenHash: null });
}

export async function getCurrentUser(userId) {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "User not found");
  }

  let profile = null;
  let subscriptionFields = {};
  if (user.role === ROLES.INFLUENCER) {
    profile = await InfluencerProfile.findOne({ userId: user._id })
      .select("-profileEmbedding")
      .lean();
    if (profile) {
      const now = Date.now();
      const expMs = profile.subscriptionExpiresAt
        ? new Date(profile.subscriptionExpiresAt).getTime()
        : 0;
      const isOverdue =
        profile.subscriptionStatus === "active" && expMs > 0 && expMs <= now;
      const effectiveStatus = isOverdue ? "expired" : profile.subscriptionStatus;
      const pricing = await getEffectiveRenewalDetails(profile);

      subscriptionFields = {
        subscriptionStatus: effectiveStatus || "pending_payment",
        isVerified:
          effectiveStatus === "active" ? Boolean(profile.isVerified) : false,
        subscriptionExpiresAt: profile.subscriptionExpiresAt || null,
        nextPayableAmount: pricing.amount,
        wasCustomPrice: pricing.wasCustomPrice,
        defaultMonthlyPrice: pricing.defaultPrice,
      };
    }
  }

  return {
    user: sanitizeUser(user),
    profile,
    ...subscriptionFields,
  };
}

export async function updateCurrentUser(userId, { name, phone, avatarUrl }) {
  const user = await User.findById(userId);
  if (!user) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "User not found");
  }

  if (phone !== undefined && phone !== user.phone) {
    await assertNotBlacklisted({ phone });
    const existingPhone = await User.findOne({
      phone,
      _id: { $ne: user._id },
    })
      .select("_id")
      .lean();
    if (existingPhone) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        "This phone number is already linked to another account"
      );
    }
    user.phone = phone;
  }

  if (name !== undefined) {
    user.name = name;
  }

  if (avatarUrl !== undefined) {
    user.avatarUrl = avatarUrl || null;
  }

  await user.save();

  let profile = null;
  if (user.role === ROLES.INFLUENCER) {
    if (avatarUrl !== undefined) {
      profile = await InfluencerProfile.findOneAndUpdate(
        { userId: user._id },
        { avatarUrl: user.avatarUrl },
        { new: true }
      )
        .select("-profileEmbedding")
        .lean();
      bumpInfluencerCacheVersion().catch(() => {});
    } else {
      profile = await InfluencerProfile.findOne({ userId: user._id })
        .select("-profileEmbedding")
        .lean();
    }
  }

  import("./vectorStore.service.js")
    .then(async (m) => {
      if (user.role === ROLES.BUSINESS) {
        await m.syncBusinessPrivateChunks(user._id);
      } else if (user.role === ROLES.INFLUENCER && profile) {
        await Promise.allSettled([
          m.syncCreatorPublicChunk(profile._id),
          m.syncInfluencerPrivateChunks(profile._id),
        ]);
        m.scheduleAdminVectorRefresh({ influencerId: profile._id });
      }
    })
    .catch(() => {});

  return {
    user: sanitizeUser(user),
    profile,
  };
}

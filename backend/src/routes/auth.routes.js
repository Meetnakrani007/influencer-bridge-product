import { Router } from "express";
import {
  changePasswordHandler,
  disable2FAHandler,
  forgotPasswordHandler,
  loginHandler,
  logoutHandler,
  meHandler,
  refreshHandler,
  regenerateBackupCodesHandler,
  registerBusinessHandler,
  resetPasswordHandler,
  send2FARecoveryOtpHandler,
  sendRegisterOtpHandler,
  setup2FAHandler,
  updateMeHandler,
  verify2FARecoveryOtpHandler,
  verifyLogin2FAHandler,
  verifyRegisterOtpHandler,
  verifySetup2FAHandler,
} from "../controllers/auth.controller.js";
import {
  completeInfluencerRegistrationHandler,
  initiateInfluencerPaymentHandler,
} from "../controllers/payment.controller.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import {
  authSensitiveLimiter,
  paymentOrderLimiter,
} from "../middlewares/rateLimit.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  changePasswordSchema,
  completeInfluencerRegistrationSchema,
  disable2FASchema,
  forgotPasswordSchema,
  initiateInfluencerRegistrationSchema,
  loginSchema,
  recover2FASendOtpSchema,
  recover2FAVerifyOtpSchema,
  registerBusinessSchema,
  resetPasswordSchema,
  sendRegisterOtpSchema,
  updateMeSchema,
  verifyLogin2FASchema,
  verifyRegisterOtpSchema,
  verifySetup2FASchema,
} from "../validators/auth.validator.js";

const router = Router();

// Registration Email OTP (Brevo)
router.post(
  "/register/send-otp",
  authSensitiveLimiter,
  validate(sendRegisterOtpSchema),
  sendRegisterOtpHandler
);
router.post(
  "/register/verify-otp",
  authSensitiveLimiter,
  validate(verifyRegisterOtpSchema),
  verifyRegisterOtpHandler
);

router.post(
  "/business/register",
  authSensitiveLimiter,
  validate(registerBusinessSchema),
  registerBusinessHandler
);

router.post(
  "/influencer/initiate-payment",
  paymentOrderLimiter,
  validate(initiateInfluencerRegistrationSchema),
  initiateInfluencerPaymentHandler
);

router.post(
  "/influencer/complete-registration",
  paymentOrderLimiter,
  validate(completeInfluencerRegistrationSchema),
  completeInfluencerRegistrationHandler
);

// Login & 2FA Verification
router.post(
  "/login",
  authSensitiveLimiter,
  validate(loginSchema),
  loginHandler
);
router.post(
  "/login/verify-2fa",
  authSensitiveLimiter,
  validate(verifyLogin2FASchema),
  verifyLogin2FAHandler
);

// Lost-Phone 2FA Recovery via Brevo OTP
router.post(
  "/2fa/recover/send-otp",
  authSensitiveLimiter,
  validate(recover2FASendOtpSchema),
  send2FARecoveryOtpHandler
);
router.post(
  "/2fa/recover/verify",
  authSensitiveLimiter,
  validate(recover2FAVerifyOtpSchema),
  verify2FARecoveryOtpHandler
);

// Forgot / Reset Password
router.post(
  "/forgot-password",
  authSensitiveLimiter,
  validate(forgotPasswordSchema),
  forgotPasswordHandler
);
router.post(
  "/reset-password",
  authSensitiveLimiter,
  validate(resetPasswordSchema),
  resetPasswordHandler
);

// Token refresh & logout
router.post("/refresh", refreshHandler);
router.post("/logout", authenticate, logoutHandler);

// Current User & Security Management (Authenticated)
router.get("/me", authenticate, meHandler);
router.patch("/me", authenticate, validate(updateMeSchema), updateMeHandler);
router.patch(
  "/change-password",
  authenticate,
  authSensitiveLimiter,
  validate(changePasswordSchema),
  changePasswordHandler
);

// Google Authenticator (TOTP) Management
router.post("/2fa/setup", authenticate, setup2FAHandler);
router.post(
  "/2fa/verify-setup",
  authenticate,
  validate(verifySetup2FASchema),
  verifySetup2FAHandler
);
router.post(
  "/2fa/disable",
  authenticate,
  validate(disable2FASchema),
  disable2FAHandler
);
router.post(
  "/2fa/regenerate-backup-codes",
  authenticate,
  validate(verifySetup2FASchema),
  regenerateBackupCodesHandler
);

export default router;

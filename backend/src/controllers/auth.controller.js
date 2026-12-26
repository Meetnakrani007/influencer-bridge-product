import { HTTP_STATUS } from "../constants/httpStatus.js";
import {
  changePassword,
  disable2FA,
  forgotPassword,
  getCurrentUser,
  loginUser,
  logoutUser,
  refreshAuthToken,
  regenerateBackupCodes,
  registerBusiness,
  resetPassword,
  send2FARecoveryOtp,
  sendRegisterOtp,
  setup2FA,
  updateCurrentUser,
  verify2FARecoveryOtp,
  verifyLogin2FA,
  verifyRegisterOtp,
  verifySetup2FA,
} from "../services/auth.service.js";

export async function sendRegisterOtpHandler(req, res, next) {
  try {
    const data = await sendRegisterOtp(req.body.email);
    return res.status(HTTP_STATUS.OK).json({ status: "success", data });
  } catch (err) {
    return next(err);
  }
}

export async function verifyRegisterOtpHandler(req, res, next) {
  try {
    const data = await verifyRegisterOtp(req.body.email, req.body.otp);
    return res.status(HTTP_STATUS.OK).json({ status: "success", data });
  } catch (err) {
    return next(err);
  }
}

export async function registerBusinessHandler(req, res, next) {
  try {
    const data = await registerBusiness(req.body);
    return res.status(HTTP_STATUS.CREATED).json({
      status: "success",
      data,
    });
  } catch (err) {
    return next(err);
  }
}

export async function loginHandler(req, res, next) {
  try {
    const data = await loginUser(req.body);
    return res.status(HTTP_STATUS.OK).json({
      status: "success",
      data,
    });
  } catch (err) {
    return next(err);
  }
}

export async function verifyLogin2FAHandler(req, res, next) {
  try {
    const data = await verifyLogin2FA(req.body);
    return res.status(HTTP_STATUS.OK).json({ status: "success", data });
  } catch (err) {
    return next(err);
  }
}

export async function setup2FAHandler(req, res, next) {
  try {
    const data = await setup2FA(req.user.userId);
    return res.status(HTTP_STATUS.OK).json({ status: "success", data });
  } catch (err) {
    return next(err);
  }
}

export async function verifySetup2FAHandler(req, res, next) {
  try {
    const data = await verifySetup2FA(req.user.userId, req.body.code);
    return res.status(HTTP_STATUS.OK).json({ status: "success", data });
  } catch (err) {
    return next(err);
  }
}

export async function disable2FAHandler(req, res, next) {
  try {
    const data = await disable2FA(req.user.userId, req.body);
    return res.status(HTTP_STATUS.OK).json({ status: "success", data });
  } catch (err) {
    return next(err);
  }
}

export async function regenerateBackupCodesHandler(req, res, next) {
  try {
    const data = await regenerateBackupCodes(req.user.userId, req.body.code);
    return res.status(HTTP_STATUS.OK).json({ status: "success", data });
  } catch (err) {
    return next(err);
  }
}

export async function send2FARecoveryOtpHandler(req, res, next) {
  try {
    const data = await send2FARecoveryOtp(req.body.twoFactorToken);
    return res.status(HTTP_STATUS.OK).json({ status: "success", data });
  } catch (err) {
    return next(err);
  }
}

export async function verify2FARecoveryOtpHandler(req, res, next) {
  try {
    const data = await verify2FARecoveryOtp(
      req.body.twoFactorToken,
      req.body.otp
    );
    return res.status(HTTP_STATUS.OK).json({ status: "success", data });
  } catch (err) {
    return next(err);
  }
}

export async function forgotPasswordHandler(req, res, next) {
  try {
    const data = await forgotPassword(req.body.email);
    return res.status(HTTP_STATUS.OK).json({ status: "success", data });
  } catch (err) {
    return next(err);
  }
}

export async function resetPasswordHandler(req, res, next) {
  try {
    const data = await resetPassword(req.body);
    return res.status(HTTP_STATUS.OK).json({ status: "success", data });
  } catch (err) {
    return next(err);
  }
}

export async function changePasswordHandler(req, res, next) {
  try {
    const data = await changePassword(req.user.userId, req.body);
    return res.status(HTTP_STATUS.OK).json({ status: "success", data });
  } catch (err) {
    return next(err);
  }
}

export async function refreshHandler(req, res, next) {
  try {
    const token = req.body?.refreshToken || req.cookies?.refreshToken;
    const data = await refreshAuthToken(token);
    return res.status(HTTP_STATUS.OK).json({
      status: "success",
      data,
    });
  } catch (err) {
    return next(err);
  }
}

export async function logoutHandler(req, res, next) {
  try {
    await logoutUser(req.user.userId);
    res.clearCookie("refreshToken");
    return res.status(HTTP_STATUS.OK).json({
      status: "success",
      message: "Logged out successfully",
    });
  } catch (err) {
    return next(err);
  }
}

export async function meHandler(req, res, next) {
  try {
    const data = await getCurrentUser(req.user.userId);
    return res.status(HTTP_STATUS.OK).json({
      status: "success",
      data,
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateMeHandler(req, res, next) {
  try {
    const data = await updateCurrentUser(req.user.userId, req.body);
    return res.status(HTTP_STATUS.OK).json({
      status: "success",
      data,
    });
  } catch (err) {
    return next(err);
  }
}

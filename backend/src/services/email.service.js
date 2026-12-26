import nodemailer from "nodemailer";
import { env } from "../config/env.js";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import { AppError } from "../utils/AppError.js";

let transporterSingleton = null;

function isPlaceholderValue(value) {
  const clean = String(value ?? "").trim().toLowerCase();
  if (!clean) return true;
  return (
    clean.includes("your_") ||
    clean.includes("placeholder") ||
    clean.includes("dummy") ||
    clean.includes("replace_me") ||
    clean.includes("changeme")
  );
}

function isSmtpConfigured() {
  return !isPlaceholderValue(env.SMTP_USER) && !isPlaceholderValue(env.SMTP_PASS);
}

function getTransporter() {
  if (!transporterSingleton) {
    transporterSingleton = nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth: {
        user: env.SMTP_USER,
        pass: env.SMTP_PASS,
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });
  }
  return transporterSingleton;
}

function logDevEmailFallback({ to, subject, devMeta, reason }) {
  console.log("\n==========================================");
  console.log(`[DEV EMAIL FALLBACK — ${reason}]`);
  console.log(`To:      ${to}`);
  console.log(`Subject: ${subject}`);
  if (devMeta?.otp) {
    console.log(`OTP:     ${devMeta.otp}`);
  }
  console.log("==========================================\n");
}

function stripHtmlTags(html) {
  return String(html || "")
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function buildOtpHtml({ heading, intro, otp, expiryMinutes = 10, note }) {
  return `
  <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; max-width: 520px; margin: 0 auto; background: #0f172a; color: #f8fafc; padding: 32px; border-radius: 16px; border: 1px solid #1e293b;">
    <div style="font-size: 18px; font-weight: 700; color: #818cf8; margin-bottom: 16px;">InfluencerBridge</div>
    <h2 style="margin: 0 0 10px; font-size: 20px; color: #ffffff;">${heading}</h2>
    <p style="margin: 0 0 22px; font-size: 14px; line-height: 1.6; color: #cbd5e1;">${intro}</p>
    <div style="background: #1e293b; border: 1px solid #334155; border-radius: 12px; padding: 18px; text-align: center; margin-bottom: 20px;">
      <span style="font-size: 30px; font-weight: 800; letter-spacing: 8px; color: #a5b4fc; font-variant-numeric: tabular-nums;">${otp}</span>
    </div>
    <p style="margin: 0 0 8px; font-size: 12px; color: #94a3b8;">This code expires in ${expiryMinutes} minutes.</p>
    <p style="margin: 0; font-size: 12px; color: #64748b;">${note || "If you did not request this email, you can safely ignore it."}</p>
  </div>
  `;
}

function buildOtpText({ heading, intro, otp, expiryMinutes = 10, note }) {
  return [
    "InfluencerBridge",
    "",
    heading,
    intro,
    "",
    `Your 6-digit verification code: ${otp}`,
    `This code expires in ${expiryMinutes} minutes.`,
    "",
    note || "If you did not request this email, you can safely ignore it.",
  ].join("\n");
}

function sanitizeErrorMessage(err) {
  let message = String(err?.message || "Unknown SMTP error");
  if (env.SMTP_PASS) {
    message = message.replaceAll(env.SMTP_PASS, "[REDACTED]");
  }
  return message;
}

export async function verifyEmailTransport() {
  if (!isSmtpConfigured()) {
    console.log(
      "[DEV EMAIL FALLBACK] SMTP_USER / SMTP_PASS unset or placeholder — OTP emails will print in terminal."
    );
    return { ready: false, fallback: true };
  }

  try {
    const transporter = getTransporter();
    await transporter.verify();
    console.log(`[EMAIL] Nodemailer SMTP ready (${env.SMTP_HOST}:${env.SMTP_PORT})`);
    return { ready: true, fallback: false };
  } catch (err) {
    console.error("[EMAIL] Nodemailer SMTP verification failed:", {
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      code: err?.code || "UNKNOWN",
      responseCode: err?.responseCode || null,
      message: sanitizeErrorMessage(err),
    });
    return { ready: false, fallback: false, error: sanitizeErrorMessage(err) };
  }
}

export async function sendEmail({
  to,
  subject,
  htmlContent,
  html,
  text,
  devMeta,
}) {
  const finalHtml = html ?? htmlContent ?? "";
  const finalText = text ?? stripHtmlTags(finalHtml);

  if (!isSmtpConfigured()) {
    logDevEmailFallback({
      to,
      subject,
      devMeta,
      reason: "SMTP_USER / SMTP_PASS unset or placeholder",
    });
    return { delivered: false, fallback: true };
  }

  const fromAddress = env.EMAIL_FROM || env.SMTP_USER;
  const from = `"${env.EMAIL_FROM_NAME}" <${fromAddress}>`;

  try {
    const transporter = getTransporter();
    const info = await transporter.sendMail({
      from,
      to,
      subject,
      text: finalText,
      html: finalHtml,
    });
    return {
      delivered: true,
      fallback: false,
      messageId: info?.messageId || null,
    };
  } catch (err) {
    const code = String(err?.code || "").toUpperCase();
    const responseCode = Number(err?.responseCode || 0);
    const safeMsg = sanitizeErrorMessage(err);

    console.error("[EMAIL] Nodemailer sendMail failed:", {
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      code: code || "UNKNOWN",
      responseCode: responseCode || null,
      message: safeMsg,
    });

    if (env.NODE_ENV !== "production" && devMeta?.otp) {
      logDevEmailFallback({
        to,
        subject,
        devMeta,
        reason: `SMTP error (${code || responseCode || "FAILED"})`,
      });
    }

    if (code === "EAUTH" || responseCode === 535) {
      throw new AppError(
        HTTP_STATUS.BAD_GATEWAY,
        "Email authentication failed. Check SMTP_USER and App Password / SMTP key.",
        { code: "EMAIL_AUTH_FAILED" }
      );
    }

    if (
      ["ECONNECTION", "ETIMEDOUT", "ESOCKET", "ECONNREFUSED", "ENOTFOUND"].includes(
        code
      )
    ) {
      throw new AppError(
        HTTP_STATUS.BAD_GATEWAY,
        "Could not reach mail server. Check SMTP_HOST and SMTP_PORT.",
        { code: "EMAIL_CONNECTION_FAILED" }
      );
    }

    throw new AppError(
      HTTP_STATUS.BAD_GATEWAY,
      "Unable to send email right now. Please try again later.",
      { code: "EMAIL_DELIVERY_FAILED" }
    );
  }
}

export async function sendTransactionalEmail(payload) {
  return sendEmail(payload);
}

export async function sendVerificationOtpEmail(to, otp) {
  const details = {
    heading: "Verify your email address",
    intro:
      "Use the 6-digit verification code below to finish creating your free InfluencerBridge account.",
    otp,
    expiryMinutes: 10,
  };
  return sendEmail({
    to,
    subject: "Verify your InfluencerBridge email",
    text: buildOtpText(details),
    htmlContent: buildOtpHtml(details),
    devMeta: { otp },
  });
}

export async function sendPasswordResetOtpEmail(to, otp) {
  const details = {
    heading: "Password reset verification code",
    intro:
      "Enter this 6-digit code on the reset password screen to choose a new password for your account.",
    otp,
    expiryMinutes: 10,
  };
  return sendEmail({
    to,
    subject: "Reset your InfluencerBridge password",
    text: buildOtpText(details),
    htmlContent: buildOtpHtml(details),
    devMeta: { otp },
  });
}

export async function sendTwoFactorRecoveryOtpEmail(to, otp) {
  const details = {
    heading: "Recover access to your account",
    intro:
      "Enter this 6-digit code to disable your lost authenticator app and sign back in safely.",
    otp,
    expiryMinutes: 10,
    note: "Once signed in, we recommend setting up Google Authenticator on your new device in Profile Settings.",
  };
  return sendEmail({
    to,
    subject: "InfluencerBridge 2FA recovery code",
    text: buildOtpText(details),
    htmlContent: buildOtpHtml(details),
    devMeta: { otp },
  });
}

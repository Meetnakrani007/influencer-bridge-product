import nodemailer from "nodemailer";
import { env } from "../config/env.js";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import { AppError } from "../utils/AppError.js";

const HTTPS_TIMEOUT_MS = 10000;
const RESEND_ENDPOINT = "https://api.resend.com/emails";
const BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email";

let transporterSingleton = null;

function isPlaceholderValue(value) {
  const clean = String(value ?? "").trim().toLowerCase();
  if (!clean) return true;
  return (
    clean.includes("your_") ||
    clean.includes("placeholder") ||
    clean.includes("dummy") ||
    clean.includes("replace_me") ||
    clean.includes("replace-with") ||
    clean.includes("changeme")
  );
}

function isResendConfigured() {
  return !isPlaceholderValue(env.RESEND_API_KEY);
}

function isBrevoConfigured() {
  return !isPlaceholderValue(env.BREVO_API_KEY);
}

function isSmtpConfigured() {
  return !isPlaceholderValue(env.SMTP_USER) && !isPlaceholderValue(env.SMTP_PASS);
}

function resolveActiveProvider() {
  const explicit = String(env.EMAIL_PROVIDER || "auto").toLowerCase();

  if (explicit === "none") return "none";
  if (explicit === "resend") return isResendConfigured() ? "resend" : "unconfigured_resend";
  if (explicit === "brevo") return isBrevoConfigured() ? "brevo" : "unconfigured_brevo";
  if (explicit === "smtp") return isSmtpConfigured() ? "smtp" : "unconfigured_smtp";

  // "auto": strictly prefer HTTPS providers (port 443) over SMTP
  if (isResendConfigured()) return "resend";
  if (isBrevoConfigured()) return "brevo";
  if (isSmtpConfigured()) return "smtp";
  return "none";
}

function parseFromIdentity() {
  const raw = String(env.MAIL_FROM || env.EMAIL_FROM || "").trim();
  const angleMatch = raw.match(/^(.*?)<\s*([^<>]+)\s*>$/);
  if (angleMatch) {
    const parsedName = angleMatch[1].trim().replace(/^["']|["']$/g, "");
    const parsedEmail = angleMatch[2].trim();
    return {
      name: parsedName || env.EMAIL_FROM_NAME || "InfluencerBridge",
      email: parsedEmail,
    };
  }
  return {
    name: env.EMAIL_FROM_NAME || "InfluencerBridge",
    email: raw || "no-reply@influencerbridge.in",
  };
}

function redactSecrets(message) {
  let out = String(message || "Unknown email error");
  for (const secret of [env.RESEND_API_KEY, env.BREVO_API_KEY, env.SMTP_PASS]) {
    if (secret) out = out.replaceAll(secret, "[REDACTED]");
  }
  return out;
}

function stripHtmlTags(html) {
  return String(html || "")
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function buildOtpHtml({ heading, intro, otp, expiresMinutes = 10, note }) {
  return `
  <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; max-width: 520px; margin: 0 auto; background: #0f172a; color: #f8fafc; padding: 32px; border-radius: 16px; border: 1px solid #1e293b;">
    <div style="font-size: 18px; font-weight: 700; color: #818cf8; margin-bottom: 16px;">InfluencerBridge</div>
    <h2 style="margin: 0 0 10px; font-size: 20px; color: #ffffff;">${heading}</h2>
    <p style="margin: 0 0 22px; font-size: 14px; line-height: 1.6; color: #cbd5e1;">${intro}</p>
    <div style="background: #1e293b; border: 1px solid #334155; border-radius: 12px; padding: 18px; text-align: center; margin-bottom: 20px;">
      <span style="font-size: 30px; font-weight: 800; letter-spacing: 8px; color: #a5b4fc; font-variant-numeric: tabular-nums;">${otp}</span>
    </div>
    <p style="margin: 0 0 8px; font-size: 12px; color: #94a3b8;">This code expires in ${expiresMinutes} minutes.</p>
    <p style="margin: 0; font-size: 12px; color: #64748b;">${note || "If you did not request this email, you can safely ignore it."}</p>
  </div>
  `;
}

function buildOtpText({ heading, intro, otp, expiresMinutes = 10, note }) {
  return [
    "InfluencerBridge",
    "",
    heading,
    intro,
    "",
    `Your 6-digit verification code: ${otp}`,
    `This code expires in ${expiresMinutes} minutes.`,
    "",
    note || "If you did not request this email, you can safely ignore it.",
  ].join("\n");
}

function logDevEmailFallback({ to, subject, devMeta, reason }) {
  if (env.NODE_ENV === "production") return;
  console.log("\n==========================================");
  console.log(`[DEV EMAIL FALLBACK — ${reason}]`);
  console.log(`To:      ${to}`);
  console.log(`Subject: ${subject}`);
  if (devMeta?.otp) {
    console.log(`OTP:     ${devMeta.otp}`);
  }
  console.log("==========================================\n");
}

async function fetchJsonWithTimeout(url, options) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HTTPS_TIMEOUT_MS);
  try {
    const response = await fetch(url, {
      ...options,
      signal: controller.signal,
    });
    const rawBody = await response.text();
    let json = null;
    try {
      json = rawBody ? JSON.parse(rawBody) : null;
    } catch {
      json = null;
    }
    return { response, rawBody, json };
  } finally {
    clearTimeout(timer);
  }
}

async function sendViaResend({ to, subject, text, html, devMeta }) {
  const { name, email } = parseFromIdentity();
  const from = name ? `${name} <${email}>` : email;

  try {
    const { response, rawBody, json } = await fetchJsonWithTimeout(
      RESEND_ENDPOINT,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from,
          to: [to],
          subject,
          text,
          html,
        }),
      }
    );

    if (!response.ok) {
      const apiMessage = redactSecrets(
        json?.message || json?.name || rawBody || `HTTP ${response.status}`
      );
      console.error("[EMAIL] Resend HTTPS API error:", {
        status: response.status,
        message: apiMessage,
      });
      logDevEmailFallback({
        to,
        subject,
        devMeta,
        reason: `Resend HTTP ${response.status}`,
      });
      throw new AppError(
        HTTP_STATUS.BAD_GATEWAY,
        "Unable to send verification email via Resend. Check RESEND_API_KEY and MAIL_FROM.",
        { code: "EMAIL_DELIVERY_FAILED" }
      );
    }

    return {
      delivered: true,
      fallback: false,
      provider: "resend",
      messageId: json?.id || null,
    };
  } catch (err) {
    if (err instanceof AppError) throw err;
    const isTimeout = err?.name === "AbortError";
    console.error("[EMAIL] Resend request failed:", {
      timeout: isTimeout,
      message: redactSecrets(err?.message),
    });
    logDevEmailFallback({
      to,
      subject,
      devMeta,
      reason: isTimeout ? "Resend timeout" : "Resend network error",
    });
    throw new AppError(
      HTTP_STATUS.BAD_GATEWAY,
      isTimeout
        ? "Email service timed out. Please try again."
        : "Could not reach Resend email service. Please try again later.",
      { code: "EMAIL_CONNECTION_FAILED" }
    );
  }
}

async function sendViaBrevo({ to, subject, text, html, devMeta }) {
  if (env.BREVO_API_KEY.startsWith("xsmtpsib-")) {
    console.error(
      "[EMAIL] BREVO_API_KEY starts with xsmtpsib- (SMTP key). Brevo HTTPS API requires a v3 API key (xkeysib-...)."
    );
    logDevEmailFallback({
      to,
      subject,
      devMeta,
      reason: "Invalid Brevo key type (SMTP key instead of API key)",
    });
    throw new AppError(
      HTTP_STATUS.BAD_GATEWAY,
      "BREVO_API_KEY must be a Brevo v3 API key (xkeysib-...), not an SMTP key (xsmtpsib-...).",
      { code: "EMAIL_AUTH_FAILED" }
    );
  }

  const { name, email } = parseFromIdentity();

  try {
    const { response, rawBody, json } = await fetchJsonWithTimeout(
      BREVO_ENDPOINT,
      {
        method: "POST",
        headers: {
          "api-key": env.BREVO_API_KEY,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({
          sender: { name, email },
          to: [{ email: to }],
          subject,
          textContent: text,
          htmlContent: html,
        }),
      }
    );

    if (!response.ok) {
      const apiCode = json?.code || `HTTP_${response.status}`;
      const apiMessage = redactSecrets(
        json?.message || rawBody || `HTTP ${response.status}`
      );
      console.error("[EMAIL] Brevo HTTPS API error:", {
        status: response.status,
        code: apiCode,
        message: apiMessage,
      });
      logDevEmailFallback({
        to,
        subject,
        devMeta,
        reason: `Brevo HTTP ${response.status}`,
      });
      throw new AppError(
        HTTP_STATUS.BAD_GATEWAY,
        "Unable to send verification email via Brevo. Check BREVO_API_KEY and verified MAIL_FROM sender.",
        { code: "EMAIL_DELIVERY_FAILED" }
      );
    }

    return {
      delivered: true,
      fallback: false,
      provider: "brevo",
      messageId: json?.messageId || null,
    };
  } catch (err) {
    if (err instanceof AppError) throw err;
    const isTimeout = err?.name === "AbortError";
    console.error("[EMAIL] Brevo request failed:", {
      timeout: isTimeout,
      message: redactSecrets(err?.message),
    });
    logDevEmailFallback({
      to,
      subject,
      devMeta,
      reason: isTimeout ? "Brevo timeout" : "Brevo network error",
    });
    throw new AppError(
      HTTP_STATUS.BAD_GATEWAY,
      isTimeout
        ? "Email service timed out. Please try again."
        : "Could not reach Brevo email service. Please try again later.",
      { code: "EMAIL_CONNECTION_FAILED" }
    );
  }
}

function getSmtpTransporter() {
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

async function sendViaSmtp({ to, subject, text, html, devMeta }) {
  const { name, email } = parseFromIdentity();
  const from = `"${name}" <${email || env.SMTP_USER}>`;

  try {
    const transporter = getSmtpTransporter();
    const info = await transporter.sendMail({
      from,
      to,
      subject,
      text,
      html,
    });
    return {
      delivered: true,
      fallback: false,
      provider: "smtp",
      messageId: info?.messageId || null,
    };
  } catch (err) {
    const code = String(err?.code || "").toUpperCase();
    const responseCode = Number(err?.responseCode || 0);
    console.error("[EMAIL] SMTP sendMail failed:", {
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      code: code || "UNKNOWN",
      responseCode: responseCode || null,
      message: redactSecrets(err?.message),
    });
    logDevEmailFallback({
      to,
      subject,
      devMeta,
      reason: `SMTP error (${code || responseCode || "FAILED"})`,
    });

    if (code === "EAUTH" || responseCode === 535) {
      throw new AppError(
        HTTP_STATUS.BAD_GATEWAY,
        "Email authentication failed. Check SMTP credentials or switch to EMAIL_PROVIDER=resend / brevo.",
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
        "Could not reach SMTP server (cloud hosts like Render Free block ports 25/465/587). Use EMAIL_PROVIDER=resend or brevo over HTTPS.",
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

export function getEmailProviderStatus() {
  const provider = resolveActiveProvider();
  return {
    provider,
    configured: ["resend", "brevo", "smtp"].includes(provider),
  };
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
  const provider = resolveActiveProvider();

  if (provider === "resend") {
    return sendViaResend({ to, subject, text: finalText, html: finalHtml, devMeta });
  }
  if (provider === "brevo") {
    return sendViaBrevo({ to, subject, text: finalText, html: finalHtml, devMeta });
  }
  if (provider === "smtp") {
    return sendViaSmtp({ to, subject, text: finalText, html: finalHtml, devMeta });
  }

  const reason =
    provider === "unconfigured_resend"
      ? "EMAIL_PROVIDER=resend but RESEND_API_KEY is missing/placeholder"
      : provider === "unconfigured_brevo"
      ? "EMAIL_PROVIDER=brevo but BREVO_API_KEY is missing/placeholder"
      : provider === "unconfigured_smtp"
      ? "EMAIL_PROVIDER=smtp but SMTP credentials are missing/placeholder"
      : "No email provider configured";

  if (env.NODE_ENV === "production") {
    console.error(`[EMAIL] ${reason}`);
    throw new AppError(
      HTTP_STATUS.BAD_GATEWAY,
      "Email service is not configured. Please contact support.",
      { code: "EMAIL_NOT_CONFIGURED" }
    );
  }

  logDevEmailFallback({ to, subject, devMeta, reason });
  return { delivered: false, fallback: true, provider: "none" };
}

export async function sendOtpEmail({
  to,
  code,
  expiresMinutes = 10,
  subject = "Your InfluencerBridge verification code",
  heading = "Verify your email address",
  intro = "Use the 6-digit verification code below to complete your verification on InfluencerBridge.",
  note,
}) {
  const details = { heading, intro, otp: code, expiresMinutes, note };
  return sendEmail({
    to,
    subject,
    text: buildOtpText(details),
    htmlContent: buildOtpHtml(details),
    devMeta: { otp: code },
  });
}

export async function sendTransactionalEmail(payload) {
  return sendEmail(payload);
}

export async function sendVerificationOtpEmail(to, otp) {
  return sendOtpEmail({
    to,
    code: otp,
    expiresMinutes: 10,
    subject: "Verify your InfluencerBridge email",
    heading: "Verify your email address",
    intro:
      "Use the 6-digit verification code below to finish creating your free InfluencerBridge account.",
  });
}

export async function sendPasswordResetOtpEmail(to, otp) {
  return sendOtpEmail({
    to,
    code: otp,
    expiresMinutes: 10,
    subject: "Reset your InfluencerBridge password",
    heading: "Password reset verification code",
    intro:
      "Enter this 6-digit code on the reset password screen to choose a new password for your account.",
  });
}

export async function sendTwoFactorRecoveryOtpEmail(to, otp) {
  return sendOtpEmail({
    to,
    code: otp,
    expiresMinutes: 10,
    subject: "InfluencerBridge 2FA recovery code",
    heading: "Recover access to your account",
    intro:
      "Enter this 6-digit code to disable your lost authenticator app and sign back in safely.",
    note: "Once signed in, we recommend setting up Google Authenticator on your new device in Profile Settings.",
  });
}

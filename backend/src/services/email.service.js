import { env } from "../config/env.js";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import { AppError } from "../utils/AppError.js";

const BREVO_ENDPOINT = "https://api.brevo.com/v3/smtp/email";
const HTTPS_TIMEOUT_MS = 10000;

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

function getEffectiveFrom() {
  return String(env.BREVO_FROM || env.EMAIL_FROM || "").trim();
}

function parseFromIdentity() {
  const raw = getEffectiveFrom();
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
    email: raw,
  };
}

function isBrevoConfigured() {
  const sender = parseFromIdentity();
  return !isPlaceholderValue(env.BREVO_API_KEY) && !isPlaceholderValue(sender.email);
}

function redactKey(message) {
  const out = String(message || "Unknown Brevo error");
  return env.BREVO_API_KEY
    ? out.replaceAll(env.BREVO_API_KEY, "[REDACTED]")
    : out;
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
  if (devMeta?.verifyUrl) {
    console.log(`LINK:    ${devMeta.verifyUrl}`);
  }
  console.log("==========================================\n");
}

export function getEmailProviderStatus() {
  const configured = isBrevoConfigured();
  return {
    provider: configured ? "brevo" : "none",
    configured,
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

  if (!isBrevoConfigured()) {
    const missing = [];
    if (isPlaceholderValue(env.BREVO_API_KEY)) missing.push("BREVO_API_KEY");
    if (isPlaceholderValue(parseFromIdentity().email)) missing.push("BREVO_FROM");
    const reason = `Missing ${missing.join(" and ")}`;

    if (env.NODE_ENV === "production") {
      console.error(`[EMAIL] Brevo not configured (${reason}).`);
      throw new AppError(
        HTTP_STATUS.BAD_GATEWAY,
        "Email service is not configured. Please contact support.",
        { code: "EMAIL_NOT_CONFIGURED" }
      );
    }

    logDevEmailFallback({ to, subject, devMeta, reason });
    return { delivered: false, fallback: true, provider: "none" };
  }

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

  const sender = parseFromIdentity();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HTTPS_TIMEOUT_MS);

  try {
    const response = await fetch(BREVO_ENDPOINT, {
      method: "POST",
      headers: {
        "api-key": env.BREVO_API_KEY,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        sender,
        to: [{ email: to }],
        subject,
        htmlContent: finalHtml,
        textContent: finalText,
      }),
      signal: controller.signal,
    });

    const rawBody = await response.text();
    let json = null;
    try {
      json = rawBody ? JSON.parse(rawBody) : null;
    } catch {
      json = null;
    }

    if (!response.ok) {
      const code = json?.code || `HTTP_${response.status}`;
      const message = redactKey(
        json?.message || rawBody || `HTTP ${response.status}`
      );

      console.error("[EMAIL] Brevo API error:", {
        status: response.status,
        code,
        message,
      });

      logDevEmailFallback({
        to,
        subject,
        devMeta,
        reason: `Brevo HTTP ${response.status}`,
      });

      if (/unrecognis|unrecogniz|ip address/i.test(message)) {
        throw new AppError(
          HTTP_STATUS.BAD_GATEWAY,
          "Brevo blocked this server's IP address. Disable IP restriction under Brevo Security -> Authorized IPs.",
          { code: "EMAIL_IP_BLOCKED" }
        );
      }

      if (/sender.*not valid|sender.*unverified/i.test(message)) {
        throw new AppError(
          HTTP_STATUS.BAD_GATEWAY,
          "BREVO_FROM sender is not verified in Brevo. Verify your email under Senders & IP.",
          { code: "EMAIL_SENDER_UNVERIFIED" }
        );
      }

      if (response.status === 401) {
        throw new AppError(
          HTTP_STATUS.BAD_GATEWAY,
          "Brevo API key is invalid or unauthorized. Check BREVO_API_KEY (xkeysib-...).",
          { code: "EMAIL_AUTH_FAILED" }
        );
      }

      throw new AppError(
        HTTP_STATUS.BAD_GATEWAY,
        "Unable to send verification email via Brevo. Check BREVO_API_KEY and BREVO_FROM.",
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
      message: redactKey(err?.message),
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
        ? "Brevo email request timed out. Please try again."
        : "Could not reach Brevo email service. Please try again later.",
      { code: "EMAIL_CONNECTION_FAILED" }
    );
  } finally {
    clearTimeout(timer);
  }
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

export async function sendVerificationLinkEmail({
  to,
  verifyUrl,
  name = "there",
  expiresMinutes = 30,
}) {
  const safeName = String(name || "there").replace(/[<>]/g, "");
  const htmlContent = `
  <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; max-width: 520px; margin: 0 auto; background: #0f172a; color: #f8fafc; padding: 32px; border-radius: 16px; border: 1px solid #1e293b;">
    <div style="font-size: 18px; font-weight: 700; color: #818cf8; margin-bottom: 16px;">InfluencerBridge</div>
    <h2 style="margin: 0 0 10px; font-size: 20px; color: #ffffff;">Verify your email address</h2>
    <p style="margin: 0 0 22px; font-size: 14px; line-height: 1.6; color: #cbd5e1;">Hi ${safeName}, click the button below to activate your InfluencerBridge account.</p>
    <div style="text-align: center; margin: 24px 0;">
      <a href="${verifyUrl}" style="display: inline-block; background: linear-gradient(90deg, #6366f1, #7c3aed); color: #ffffff; text-decoration: none; font-weight: 600; font-size: 14px; padding: 12px 28px; border-radius: 10px;">Verify Email Address</a>
    </div>
    <p style="margin: 0 0 10px; font-size: 12px; color: #94a3b8; word-break: break-all;">Or copy and paste this link: <a href="${verifyUrl}" style="color: #a5b4fc;">${verifyUrl}</a></p>
    <p style="margin: 0 0 8px; font-size: 12px; color: #94a3b8;">This link expires in ${expiresMinutes} minutes.</p>
    <p style="margin: 0; font-size: 12px; color: #64748b;">If you did not create this account, you can safely ignore this email.</p>
  </div>
  `;
  const text = [
    "InfluencerBridge",
    "",
    `Hi ${safeName}, click the link below to verify your email address:`,
    verifyUrl,
    "",
    `This link expires in ${expiresMinutes} minutes.`,
  ].join("\n");

  return sendEmail({
    to,
    subject: "Verify your InfluencerBridge account",
    htmlContent,
    text,
    devMeta: { verifyUrl },
  });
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

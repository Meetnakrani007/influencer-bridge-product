import "dotenv/config";
import { z } from "zod";

function stripQuotesAndWhitespace(value) {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(5002),
  CLIENT_URL: z.string().url().default("http://localhost:5173"),
  FRONTEND_URL: z.string().optional().default(""),
  CORS_ORIGINS: z.string().optional().default(""),

  MONGODB_URI: z
    .string()
    .min(1)
    .default("mongodb://localhost:27017/influencer_portal"),
  REDIS_URL: z.string().min(1).default("redis://localhost:6379"),

  JWT_ACCESS_SECRET: z
    .string()
    .min(16)
    .default("dev-access-secret-change-in-production-32chars"),
  JWT_REFRESH_SECRET: z
    .string()
    .min(16)
    .default("dev-refresh-secret-change-in-production-32chars"),

  RAZORPAY_KEY_ID: z.string().min(1).default("rzp_test_placeholder"),
  RAZORPAY_KEY_SECRET: z.string().min(1).default("rzp_test_secret_placeholder"),
  RAZORPAY_WEBHOOK_SECRET: z
    .string()
    .min(1)
    .default("rzp_webhook_secret_placeholder"),

  VECTOR_SCORE_THRESHOLD: z.coerce.number().min(0).max(1).default(0.65),
  AI_PROVIDER: z.enum(["local", "openai"]).default("local"),
  AI_SERVICE_URL: z.string().url().default("http://localhost:5001"),
  INTERNAL_API_KEY: z
    .string()
    .min(16)
    .default("dev-internal-api-key-change-in-production"),

  ADMIN_EMAIL: z.string().email().default("admin@influencerbridge.local"),
  ADMIN_PASSWORD: z.string().min(6).default("Admin@12345"),
  CHAT_FOLLOWUP_COOLDOWN_HOURS: z.coerce.number().positive().default(24),

  // HTTPS Email Provider (recommended for Render/cloud where SMTP ports 25/465/587 are blocked)
  EMAIL_PROVIDER: z.preprocess((v) => {
    const clean = String(stripQuotesAndWhitespace(v) ?? "").toLowerCase();
    return clean === "" ? undefined : clean;
  }, z.enum(["auto", "resend", "brevo", "smtp", "none"]).default("auto")),
  RESEND_API_KEY: z.preprocess(
    (v) => (typeof v === "string" ? stripQuotesAndWhitespace(v) : ""),
    z.string().optional().default("")
  ),
  BREVO_API_KEY: z.preprocess(
    (v) => (typeof v === "string" ? stripQuotesAndWhitespace(v) : ""),
    z.string().optional().default("")
  ),
  MAIL_FROM: z.preprocess(
    (v) => (typeof v === "string" ? stripQuotesAndWhitespace(v) : ""),
    z.string().optional().default("")
  ),

  // Legacy SMTP / Nodemailer configuration (local dev opt-in only)
  SMTP_HOST: z.preprocess((v) => {
    const clean = stripQuotesAndWhitespace(v);
    return typeof clean === "string" && clean === "" ? undefined : clean;
  }, z.string().min(1).default("smtp.gmail.com")),
  SMTP_PORT: z.preprocess((v) => {
    const clean = stripQuotesAndWhitespace(v);
    return typeof clean === "string" && clean === "" ? undefined : clean;
  }, z.coerce.number().int().positive().default(587)),
  SMTP_SECURE: z.preprocess((v) => {
    if (typeof v === "boolean") return v;
    const clean = String(stripQuotesAndWhitespace(v) ?? "").toLowerCase();
    return clean === "true" || clean === "1";
  }, z.boolean().default(false)),
  SMTP_USER: z.preprocess(
    (v) => (typeof v === "string" ? stripQuotesAndWhitespace(v) : ""),
    z.string().optional().default("")
  ),
  SMTP_PASS: z.preprocess(
    (v) =>
      typeof v === "string"
        ? stripQuotesAndWhitespace(v).replace(/\s+/g, "")
        : "",
    z.string().optional().default("")
  ),

  EMAIL_FROM: z.preprocess((v) => {
    const clean = stripQuotesAndWhitespace(v);
    return typeof clean === "string" && clean === "" ? undefined : clean;
  }, z.string().email().optional()),
  EMAIL_FROM_NAME: z.preprocess((v) => {
    const clean = stripQuotesAndWhitespace(v);
    return typeof clean === "string" && clean === "" ? undefined : clean;
  }, z.string().min(1).default("InfluencerBridge")),
  TOTP_ENCRYPTION_KEY: z.string().optional().default(""),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error(
    "Invalid environment variables:",
    JSON.stringify(parsed.error.flatten().fieldErrors, null, 2)
  );
  process.exit(1);
}

const resolvedEmailFrom =
  parsed.data.EMAIL_FROM ||
  (z.string().email().safeParse(parsed.data.SMTP_USER).success
    ? parsed.data.SMTP_USER
    : "no-reply@influencerbridge.in");

export const env = {
  ...parsed.data,
  SMTP_SECURE: parsed.data.SMTP_SECURE || parsed.data.SMTP_PORT === 465,
  EMAIL_FROM: resolvedEmailFrom,
  MAIL_FROM: parsed.data.MAIL_FROM || resolvedEmailFrom,
};

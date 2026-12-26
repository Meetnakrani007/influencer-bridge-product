import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().positive().default(5001),
  MONGODB_URI: z
    .string()
    .min(1)
    .default("mongodb://localhost:27017/influencer_portal"),
  REDIS_URL: z.string().min(1).default("redis://localhost:6379"),
  INTERNAL_API_KEY: z
    .string()
    .min(16)
    .default("dev-internal-api-key-change-in-production"),
  EMBEDDING_MODEL: z.string().min(1).default("Xenova/all-MiniLM-L6-v2"),
  VECTOR_SCORE_THRESHOLD: z.coerce.number().min(0).max(1).default(0.72),
  MIN_RAW_COSINE_SIMILARITY: z.coerce.number().min(-1).max(1).default(0.44),
  AI_PROVIDER: z.enum(["local", "hybrid", "openai"]).default("local"),
  OPENAI_API_KEY: z.string().optional().default(""),
  TRANSLATION_PROVIDER: z
    .enum(["auto", "free", "local", "openai", "none"])
    .default("auto"),
  TRANSLATION_CACHE_TTL_SECONDS: z.coerce.number().int().positive().default(86400),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error(
    "Invalid AI service environment variables:",
    JSON.stringify(parsed.error.flatten().fieldErrors, null, 2)
  );
  process.exit(1);
}

export const env = parsed.data;

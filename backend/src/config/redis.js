import Redis from "ioredis";
import { env } from "./env.js";

let lastErrorLogAt = 0;

export function buildRedisOptions(overrides = {}) {
  const isTls = String(env.REDIS_URL || "").startsWith("rediss://");
  return {
    ...(isTls ? { tls: {} } : {}),
    ...overrides,
  };
}

export const redis = new Redis(
  env.REDIS_URL,
  buildRedisOptions({
    lazyConnect: true,
    maxRetriesPerRequest: 3,
    retryStrategy(times) {
      if (times > 5) {
        return null;
      }
      return Math.min(times * 250, 2000);
    },
  })
);

redis.on("connect", () => {
  console.log("[Redis] Connected");
});

redis.on("error", (err) => {
  const now = Date.now();
  if (now - lastErrorLogAt > 10000) {
    lastErrorLogAt = now;
    console.warn(`[Redis] Unavailable (${err.message}). Continuing without cache.`);
  }
});

export async function connectRedis() {
  try {
    if (redis.status === "wait") {
      await redis.connect();
    }
    return true;
  } catch (err) {
    console.warn(`[Redis] Connection skipped: ${err.message}`);
    return false;
  }
}

export async function disconnectRedis() {
  if (redis.status === "ready" || redis.status === "connecting") {
    await redis.quit();
  }
}

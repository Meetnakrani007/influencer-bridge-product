import IORedis from "ioredis";
import { env } from "./env.js";

export function createRedisConnection() {
  const isTls = String(env.REDIS_URL || "").startsWith("rediss://");
  const client = new IORedis(env.REDIS_URL, {
    ...(isTls ? { tls: {} } : {}),
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  });

  client.on("error", (err) => {
    console.error("[AI Redis] Connection error:", err.message);
  });

  return client;
}

export const redisConnection = createRedisConnection();

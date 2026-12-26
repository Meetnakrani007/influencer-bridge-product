import { redis } from "../config/redis.js";

// Tiny in-memory TTL fallback ONLY if Redis is temporarily offline locally
const memoryStore = new Map();

function isRedisReady() {
  return redis && redis.status === "ready";
}

function getMemEntry(key) {
  const entry = memoryStore.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    memoryStore.delete(key);
    return null;
  }
  return entry.value;
}

export async function storeGet(key) {
  if (isRedisReady()) {
    return redis.get(key);
  }
  return getMemEntry(key);
}

export async function storeSet(key, value, ttlSeconds) {
  if (isRedisReady()) {
    await redis.set(key, String(value), "EX", ttlSeconds);
    return;
  }
  memoryStore.set(key, {
    value: String(value),
    expiresAt: Date.now() + ttlSeconds * 1000,
  });
}

export async function storeDel(...keys) {
  if (keys.length === 0) return;
  if (isRedisReady()) {
    await redis.del(...keys);
    return;
  }
  for (const key of keys) {
    memoryStore.delete(key);
  }
}

export async function storeIncrWithTtl(key, ttlSeconds) {
  if (isRedisReady()) {
    const count = await redis.incr(key);
    if (count === 1) {
      await redis.expire(key, ttlSeconds);
    }
    return count;
  }
  const existing = getMemEntry(key);
  const next = existing ? Number(existing) + 1 : 1;
  const expiresAt = existing
    ? memoryStore.get(key).expiresAt
    : Date.now() + ttlSeconds * 1000;
  memoryStore.set(key, { value: String(next), expiresAt });
  return next;
}

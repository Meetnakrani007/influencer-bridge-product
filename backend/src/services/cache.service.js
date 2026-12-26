import crypto from "node:crypto";
import { connectRedis, redis } from "../config/redis.js";

const CACHE_VERSION_KEY = "cache:influencers:version";

async function ensureRedisReady() {
  if (redis.status === "ready") return true;
  if (redis.status === "wait") {
    return connectRedis();
  }
  return false;
}

export async function getCacheVersion() {
  try {
    const ready = await ensureRedisReady();
    if (!ready) return "1";

    let version = await redis.get(CACHE_VERSION_KEY);
    if (!version) {
      await redis.setnx(CACHE_VERSION_KEY, "1");
      version = (await redis.get(CACHE_VERSION_KEY)) || "1";
    }
    return version;
  } catch {
    return "1";
  }
}

export async function bumpInfluencerCacheVersion() {
  try {
    const ready = await ensureRedisReady();
    if (!ready) return null;
    return await redis.incr(CACHE_VERSION_KEY);
  } catch {
    return null;
  }
}

function sortObjectKeysDeep(obj) {
  if (obj === null || typeof obj !== "object") {
    return obj;
  }
  if (Array.isArray(obj)) {
    return obj.map(sortObjectKeysDeep);
  }
  const sorted = {};
  for (const key of Object.keys(obj).sort()) {
    if (obj[key] !== undefined) {
      sorted[key] = sortObjectKeysDeep(obj[key]);
    }
  }
  return sorted;
}

export function buildDeterministicCacheKey(prefix, version, paramsObject = {}) {
  const canonical = JSON.stringify(sortObjectKeysDeep(paramsObject));
  const hash = crypto.createHash("sha256").update(canonical).digest("hex").slice(0, 24);
  return `${prefix}:v${version}:${hash}`;
}

export async function getCachedJson(key) {
  try {
    const ready = await ensureRedisReady();
    if (!ready) return null;
    const raw = await redis.get(key);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export async function setCachedJson(key, value, ttlSeconds = 60) {
  try {
    const ready = await ensureRedisReady();
    if (!ready) return false;
    await redis.set(key, JSON.stringify(value), "EX", ttlSeconds);
    return true;
  } catch {
    return false;
  }
}

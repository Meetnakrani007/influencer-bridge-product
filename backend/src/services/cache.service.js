import crypto from "node:crypto";
import { LRUCache } from "lru-cache";

// Memory-bounded in-process caches safe for Render's 512 MB RAM (zero Redis required)
const subStatusCache = new LRUCache({
  max: 5000,
  ttl: 1000 * 60 * 5, // 5 minutes
});

const searchCache = new LRUCache({
  max: 400,
  ttl: 1000 * 60 * 3, // 3 minutes
});

const reviewCache = new LRUCache({
  max: 500,
  ttl: 1000 * 60 * 2, // 2 minutes
});

const resendCooldownCache = new LRUCache({
  max: 5000,
  ttl: 1000 * 60, // 60 seconds resend cooldown
});

const botRetrievalCache = new LRUCache({
  max: 300,
  ttl: 1000 * 60, // 60 seconds per (role, userId, queryHash)
});

let cacheVersion = 1;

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

/* -------------------------------------------------------------------------- */
/* Zero-Redis Subscription Status Cache                                       */
/* -------------------------------------------------------------------------- */

export function getSubStatusCache(id) {
  if (!id) return undefined;
  return subStatusCache.get(String(id));
}

export function setSubStatusCache(id, value) {
  if (!id || value === undefined) return;
  subStatusCache.set(String(id), value);
}

export function deleteSubStatusCache(id) {
  if (!id) return;
  subStatusCache.delete(String(id));
}

/* -------------------------------------------------------------------------- */
/* Zero-Redis Search Cache                                                    */
/* -------------------------------------------------------------------------- */

export function getSearchCacheVersion() {
  return cacheVersion;
}

export function getSearchCache(key) {
  if (!key) return undefined;
  return searchCache.get(String(key));
}

export function setSearchCache(key, value) {
  if (!key || value === undefined) return;
  searchCache.set(String(key), value);
}

export function invalidateAllSearchCaches() {
  cacheVersion += 1;
  searchCache.clear();
  return cacheVersion;
}

export function buildSearchCacheKey(prefix, paramsObject = {}) {
  const canonical = JSON.stringify(sortObjectKeysDeep(paramsObject));
  const hash = crypto
    .createHash("sha256")
    .update(canonical)
    .digest("hex")
    .slice(0, 24);
  return `v${cacheVersion}:${prefix}:${hash}`;
}

/* -------------------------------------------------------------------------- */
/* Zero-Redis Reviews Cache                                                   */
/* -------------------------------------------------------------------------- */

export function buildReviewCacheKey(influencerId, page = 1, limit = 10) {
  return `${String(influencerId)}:${Number(page)}:${Number(limit)}`;
}

export function getReviewCache(key) {
  if (!key) return undefined;
  return reviewCache.get(String(key));
}

export function setReviewCache(key, value) {
  if (!key || value === undefined) return;
  reviewCache.set(String(key), value);
}

export function deleteReviewCache(influencerId) {
  if (!influencerId) return;
  const prefix = `${String(influencerId)}:`;
  for (const key of reviewCache.keys()) {
    if (String(key).startsWith(prefix)) {
      reviewCache.delete(key);
    }
  }
}

/* -------------------------------------------------------------------------- */
/* Zero-Redis Verification Resend Cooldown & Bot Retrieval Cache              */
/* -------------------------------------------------------------------------- */

export function getResendCooldown(email) {
  if (!email) return false;
  return Boolean(resendCooldownCache.get(String(email).trim().toLowerCase()));
}

export function setResendCooldown(email) {
  if (!email) return;
  resendCooldownCache.set(String(email).trim().toLowerCase(), true);
}

export function buildBotCacheKey({ role, userId, query, monthKey = "" }) {
  const hash = crypto
    .createHash("sha256")
    .update(`${String(query || "").trim().toLowerCase()}|${monthKey}`)
    .digest("hex")
    .slice(0, 24);
  return `${String(role || "").toLowerCase()}:${String(userId || "anon")}:${hash}`;
}

export function getBotCache(key) {
  if (!key) return undefined;
  return botRetrievalCache.get(String(key));
}

export function setBotCache(key, value) {
  if (!key || value === undefined) return;
  botRetrievalCache.set(String(key), value);
}

export function invalidateBotCache() {
  botRetrievalCache.clear();
}

/* -------------------------------------------------------------------------- */
/* Backwards-compatible exports (backed purely by LRUCache, zero Redis)       */
/* -------------------------------------------------------------------------- */

export async function getCacheVersion() {
  return String(cacheVersion);
}

export async function bumpInfluencerCacheVersion() {
  return invalidateAllSearchCaches();
}

export function buildDeterministicCacheKey(prefix, version, paramsObject = {}) {
  const canonical = JSON.stringify(sortObjectKeysDeep(paramsObject));
  const hash = crypto
    .createHash("sha256")
    .update(canonical)
    .digest("hex")
    .slice(0, 24);
  return `v${version}:${prefix}:${hash}`;
}

export async function getCachedJson(key) {
  return getSearchCache(key) ?? null;
}

export async function setCachedJson(key, value, ttlSeconds = 180) {
  if (!key || value === undefined) return false;
  searchCache.set(String(key), value, { ttl: ttlSeconds * 1000 });
  return true;
}

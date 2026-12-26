import { env } from "./env.js";

export function getAllowedOrigins() {
  const raw = [env.CORS_ORIGINS, env.FRONTEND_URL, env.CLIENT_URL]
    .filter(Boolean)
    .join(",");

  const origins = raw
    .split(",")
    .map((s) => s.trim().replace(/\/+$/, ""))
    .filter(Boolean);

  return Array.from(new Set(origins));
}

export function buildCorsOriginOption() {
  const allowed = getAllowedOrigins();
  return (origin, callback) => {
    // Allow non-browser clients (curl, server-to-server webhooks, health checks)
    if (!origin) return callback(null, true);
    const normalized = origin.replace(/\/+$/, "");
    if (allowed.includes(normalized)) {
      return callback(null, true);
    }
    return callback(new Error(`CORS origin blocked: ${origin}`), false);
  };
}

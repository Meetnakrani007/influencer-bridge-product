import crypto from "node:crypto";

const VECTOR_DIM = 128;

const STOP_WORDS = new Set([
  "the", "and", "for", "with", "that", "this", "from", "are", "was", "were",
  "have", "has", "had", "not", "but", "what", "which", "who", "how", "when",
  "where", "why", "all", "any", "can", "will", "just", "more", "than", "then",
  "into", "your", "our", "their", "them", "they", "you", "about", "been",
]);

function fnv1aHash(str) {
  let hash = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    hash ^= str.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function extractKeywords(text, maxKeywords = 32) {
  const clean = String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ");
  const freq = new Map();
  for (const token of clean.split(/\s+/)) {
    if (token.length < 2 || STOP_WORDS.has(token)) continue;
    freq.set(token, (freq.get(token) || 0) + 1);
  }
  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, maxKeywords)
    .map(([word]) => word);
}

/**
 * Zero-cost deterministic local 128-dim normalized TF + character trigram vector.
 * Follows AGENTS.md Hard Invariant #1 (zero paid LLM/embedding calls in v1).
 */
export function embedTextLocal(text) {
  const vec = new Float64Array(VECTOR_DIM);
  const clean = String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .trim();

  if (!clean) {
    return Array.from(vec);
  }

  const tokens = clean.split(/\s+/).filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
  for (const token of tokens) {
    const idx = fnv1aHash(`tok:${token}`) % VECTOR_DIM;
    const sign = (fnv1aHash(`sgn:${token}`) & 1) === 0 ? 1 : -1;
    vec[idx] += sign * 2.0;

    // Character trigrams capture partial/inflected matches ("report" ~ "under-reporting")
    const padded = `#${token}#`;
    for (let i = 0; i <= padded.length - 3; i += 1) {
      const tri = padded.slice(i, i + 3);
      const tIdx = fnv1aHash(`tri:${tri}`) % VECTOR_DIM;
      const tSign = (fnv1aHash(`ts:${tri}`) & 1) === 0 ? 1 : -1;
      vec[tIdx] += tSign * 0.6;
    }
  }

  let normSq = 0;
  for (let i = 0; i < VECTOR_DIM; i += 1) {
    normSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(normSq);
  if (norm > 0) {
    for (let i = 0; i < VECTOR_DIM; i += 1) {
      vec[i] = Number((vec[i] / norm).toFixed(6));
    }
  }

  return Array.from(vec);
}

export function cosineSimilarity(vecA, vecB) {
  if (!Array.isArray(vecA) || !Array.isArray(vecB) || vecA.length === 0 || vecB.length === 0) {
    return 0;
  }
  const len = Math.min(vecA.length, vecB.length);
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i += 1) {
    const a = Number(vecA[i]) || 0;
    const b = Number(vecB[i]) || 0;
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
}

export function computeContentHash(content) {
  return crypto
    .createHash("sha256")
    .update(String(content || ""))
    .digest("hex");
}

export async function embedText(text) {
  return embedTextLocal(text);
}

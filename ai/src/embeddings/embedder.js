import { pipeline } from "@huggingface/transformers";
import { env } from "../config/env.js";

let extractorPromise = null;
let modelLoadedFlag = false;

async function getExtractor() {
  if (!extractorPromise) {
    console.log(`[AI Embedder] Loading local ONNX model: ${env.EMBEDDING_MODEL}...`);
    extractorPromise = pipeline("feature-extraction", env.EMBEDDING_MODEL).then(
      (extractor) => {
        modelLoadedFlag = true;
        console.log(`[AI Embedder] Model loaded: ${env.EMBEDDING_MODEL}`);
        return extractor;
      }
    );
  }
  return extractorPromise;
}

export function isModelLoaded() {
  return modelLoadedFlag;
}

/**
 * Generates a 384-dimensional normalized embedding vector locally via ONNX.
 * @param {string} text
 * @returns {Promise<number[]>}
 */
export async function generateEmbedding(text) {
  if (!text || typeof text !== "string" || !text.trim()) {
    throw new Error("Cannot generate embedding for empty text");
  }

  const extractor = await getExtractor();
  const output = await extractor(text, {
    pooling: "mean",
    normalize: true,
  });

  const vector = Array.from(output.data, (v) => Number(v));

  if (vector.length !== 384) {
    throw new Error(`Expected 384 dimensions, got ${vector.length}`);
  }

  if (vector.some((val) => Number.isNaN(val) || !Number.isFinite(val))) {
    throw new Error("Generated embedding contains NaN or non-finite values");
  }

  return vector;
}

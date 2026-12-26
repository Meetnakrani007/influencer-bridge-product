import { Queue } from "bullmq";
import IORedis from "ioredis";
import { env } from "../config/env.js";
import { buildRedisOptions } from "../config/redis.js";

const redisConnection = new IORedis(
  env.REDIS_URL,
  buildRedisOptions({
    maxRetriesPerRequest: null,
    enableReadyCheck: false,
  })
);

redisConnection.on("error", (err) => {
  console.error("[BullMQ Redis] Connection error:", err.message);
});

export const EMBEDDING_QUEUE_NAME = "influencer-embeddings";

export const embeddingQueue = new Queue(EMBEDDING_QUEUE_NAME, {
  connection: redisConnection,
  defaultJobOptions: {
    attempts: 4,
    backoff: {
      type: "exponential",
      delay: 3000,
    },
    removeOnComplete: 500,
    removeOnFail: 1000,
  },
});

export async function enqueueProfileEmbedding(
  influencerProfileId,
  reason = "PROFILE_SYNC"
) {
  const idStr = String(influencerProfileId);
  return embeddingQueue.add(
    "embed-profile",
    {
      influencerProfileId: idStr,
      reason,
    },
    {
      jobId: `embed_${idStr}_${Date.now()}`,
    }
  );
}

export async function enqueueBatchEmbeddings(
  profileIds,
  reason = "BATCH_SYNC"
) {
  if (!Array.isArray(profileIds) || profileIds.length === 0) {
    return [];
  }

  const ts = Date.now();
  const jobs = profileIds.map((id, idx) => {
    const idStr = String(id);
    return {
      name: "embed-profile",
      data: {
        influencerProfileId: idStr,
        reason,
      },
      opts: {
        jobId: `embed_${idStr}_${ts}_${idx}`,
      },
    };
  });

  return embeddingQueue.addBulk(jobs);
}

export async function closeEmbeddingQueue() {
  await embeddingQueue.close();
  await redisConnection.quit().catch(() => {});
}

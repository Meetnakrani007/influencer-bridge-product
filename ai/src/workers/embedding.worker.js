import { Worker } from "bullmq";
import { redisConnection } from "../config/redis.js";
import InfluencerProfile from "../config/influencerModel.js";
import { buildProfileEmbeddingText } from "../embeddings/profileTextBuilder.js";
import { generateEmbedding } from "../embeddings/embedder.js";

export const EMBEDDING_QUEUE_NAME = "influencer-embeddings";

let workerInstance = null;

export function startEmbeddingWorker() {
  if (workerInstance) {
    return workerInstance;
  }

  workerInstance = new Worker(
    EMBEDDING_QUEUE_NAME,
    async (job) => {
      const { influencerProfileId } = job.data || {};
      if (!influencerProfileId) {
        return { skipped: true, reason: "Missing influencerProfileId" };
      }

      const profile = await InfluencerProfile.findById(influencerProfileId).lean();
      if (!profile) {
        console.log(
          `[AI Worker] Profile ${influencerProfileId} not found (deleted); skipping.`
        );
        return { skipped: true, reason: "Profile deleted" };
      }

      const embeddingText = buildProfileEmbeddingText(profile);
      const profileEmbedding = await generateEmbedding(embeddingText);

      await InfluencerProfile.updateOne(
        { _id: profile._id },
        {
          $set: {
            embeddingText,
            profileEmbedding,
            embeddingStatus: "READY",
          },
        }
      );

      console.log(
        `[AI Worker] Embedded profile ${profile._id} (${profile.displayName})`
      );
      return { embedded: true, profileId: String(profile._id) };
    },
    {
      connection: redisConnection,
      concurrency: 2,
    }
  );

  workerInstance.on("failed", async (job, err) => {
    const profileId = job?.data?.influencerProfileId;
    const isFinalAttempt =
      job && job.attemptsMade >= (job.opts?.attempts || 1);

    console.error(
      `[AI Worker] Job ${job?.id} failed (attempt ${job?.attemptsMade}): ${err.message}`
    );

    if (isFinalAttempt && profileId) {
      await InfluencerProfile.updateOne(
        { _id: profileId },
        { $set: { embeddingStatus: "FAILED" } }
      ).catch((dbErr) => {
        console.error("[AI Worker] Failed to mark embeddingStatus=FAILED:", dbErr.message);
      });
    }
  });

  return workerInstance;
}

export function isWorkerRunning() {
  return Boolean(workerInstance && workerInstance.isRunning());
}

export async function closeEmbeddingWorker() {
  if (workerInstance) {
    await workerInstance.close();
    workerInstance = null;
    console.log("[AI Worker] BullMQ worker closed.");
  }
}

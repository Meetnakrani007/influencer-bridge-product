import app from "./app.js";
import { env } from "./config/env.js";
import { connectDB, disconnectDB } from "./config/db.js";
import { redisConnection } from "./config/redis.js";
import {
  closeEmbeddingWorker,
  startEmbeddingWorker,
} from "./workers/embedding.worker.js";

await connectDB();
startEmbeddingWorker();

const server = app.listen(env.PORT, () => {
  console.log(
    `AI service running in ${env.NODE_ENV} mode on http://localhost:${env.PORT}`
  );
});

async function shutdown(signal) {
  console.log(`[AI Service] Received ${signal}, shutting down gracefully...`);
  await closeEmbeddingWorker();
  await redisConnection.quit().catch(() => {});
  await disconnectDB();
  server.close(() => {
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

export default server;

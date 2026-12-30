import http from "node:http";
import app from "./app.js";
import { env } from "./config/env.js";
import { connectDB } from "./config/db.js";
import { initSocket } from "./config/socket.js";
import { cleanupLegacySuspensions } from "./services/moderation.service.js";
import { reconcileCollaborationStatuses } from "./services/collaboration.service.js";
import { getEmailProviderStatus } from "./services/email.service.js";
import { reindexAllVectorChunks } from "./services/vectorStore.service.js";

const VECTOR_AUTO_SYNC_INTERVAL_MS = 6 * 60 * 60 * 1000; // Every 6 hours

await connectDB();
await cleanupLegacySuspensions();
await reconcileCollaborationStatuses().catch((err) => {
  console.warn("[RECONCILE] Failed to reconcile collaboration statuses:", err.message);
});

// Zero-touch automatic vector store sync on startup + periodic lifecycle refresh
reindexAllVectorChunks()
  .then((stats) => {
    console.log(
      `[VectorStore] Auto-sync ready (${stats.totalIndexed} chunks, ${stats.staleRemoved || 0} stale removed)`
    );
  })
  .catch((err) => {
    console.warn("[VectorStore] Startup auto-sync warning:", err.message);
  });

const autoSyncTimer = setInterval(() => {
  reindexAllVectorChunks()
    .then((stats) => {
      console.log(
        `[VectorStore] Periodic auto-sync complete (${stats.totalIndexed} chunks, ${stats.staleRemoved || 0} stale removed)`
      );
    })
    .catch((err) => {
      console.warn("[VectorStore] Periodic auto-sync warning:", err.message);
    });
}, VECTOR_AUTO_SYNC_INTERVAL_MS);
if (typeof autoSyncTimer.unref === "function") {
  autoSyncTimer.unref();
}

const server = http.createServer(app);
initSocket(server);

server.listen(env.PORT, () => {
  console.log(
    `Server running in ${env.NODE_ENV} mode on http://localhost:${env.PORT}`
  );
  const { provider, configured } = getEmailProviderStatus();
  if (configured) {
    console.log(`[EMAIL] Active mail provider: ${provider}`);
  } else {
    console.warn("[EMAIL] Mail provider not configured.");
  }
});

export default server;

import http from "node:http";
import app from "./app.js";
import { env } from "./config/env.js";
import { connectDB } from "./config/db.js";
import { initSocket } from "./config/socket.js";
import { cleanupLegacySuspensions } from "./services/moderation.service.js";
import { reconcileCollaborationStatuses } from "./services/collaboration.service.js";
import { getEmailProviderStatus } from "./services/email.service.js";

await connectDB();
await cleanupLegacySuspensions();
await reconcileCollaborationStatuses().catch((err) => {
  console.warn("[RECONCILE] Failed to reconcile collaboration statuses:", err.message);
});

const server = http.createServer(app);
initSocket(server);

server.listen(env.PORT, () => {
  console.log(
    `Server running in ${env.NODE_ENV} mode on http://localhost:${env.PORT}`
  );
  const { provider, configured } = getEmailProviderStatus();
  if (configured) {
    console.log(`[EMAIL] Active mail provider: ${provider}`);
    if (env.NODE_ENV === "production" && provider === "smtp") {
      console.warn(
        "[EMAIL] Warning: SMTP selected in production. Render Free blocks ports 25/465/587 — set EMAIL_PROVIDER=resend or brevo."
      );
    }
  } else {
    console.warn(
      `[EMAIL] Mail provider not configured (${provider}). Set EMAIL_PROVIDER=resend or brevo with MAIL_FROM.`
    );
  }
});

export default server;

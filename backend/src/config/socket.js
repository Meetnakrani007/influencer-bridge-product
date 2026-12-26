import { Server } from "socket.io";
import { buildCorsOriginOption } from "./cors.js";
import { verifyAccessToken } from "../utils/jwt.js";
import Conversation from "../models/Conversation.model.js";

let ioInstance = null;

export function initSocket(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: buildCorsOriginOption(),
      credentials: true,
    },
  });

  ioInstance.use((socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        socket.handshake.query?.token ||
        (socket.handshake.headers?.authorization?.startsWith("Bearer ")
          ? socket.handshake.headers.authorization.slice(7).trim()
          : null);

      if (!token) {
        return next(new Error("Authentication token required"));
      }

      const decoded = verifyAccessToken(String(token));
      socket.user = {
        userId: String(decoded.userId),
        role: decoded.role,
      };
      return next();
    } catch {
      return next(new Error("Invalid or expired socket token"));
    }
  });

  ioInstance.on("connection", (socket) => {
    const userId = socket.user.userId;
    socket.join(`user:${userId}`);

    socket.on("conversation:join", async (conversationId, ack) => {
      try {
        if (!conversationId) {
          if (typeof ack === "function") ack({ ok: false, error: "Missing conversationId" });
          return;
        }
        const conv = await Conversation.findById(conversationId)
          .select("userId influencerUserId")
          .lean();

        if (!conv) {
          if (typeof ack === "function") ack({ ok: false, error: "Conversation not found" });
          return;
        }

        const isParticipant =
          String(conv.userId) === userId ||
          String(conv.influencerUserId) === userId;

        if (!isParticipant) {
          if (typeof ack === "function") ack({ ok: false, error: "Forbidden" });
          return;
        }

        socket.join(`conversation:${conversationId}`);
        if (typeof ack === "function") ack({ ok: true });
      } catch (err) {
        if (typeof ack === "function") ack({ ok: false, error: err.message });
      }
    });

    socket.on("conversation:leave", (conversationId) => {
      if (conversationId) {
        socket.leave(`conversation:${conversationId}`);
      }
    });
  });

  return ioInstance;
}

export function getIO() {
  return ioInstance;
}

export function emitToUser(userId, event, payload) {
  if (!ioInstance || !userId) return;
  ioInstance.to(`user:${String(userId)}`).emit(event, payload);
}

export function emitToConversation(conversationId, event, payload) {
  if (!ioInstance || !conversationId) return;
  ioInstance.to(`conversation:${String(conversationId)}`).emit(event, payload);
}

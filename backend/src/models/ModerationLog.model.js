import mongoose from "mongoose";

const moderationLogSchema = new mongoose.Schema({
  offenderUserId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
    index: true,
  },
  conversationId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Conversation",
    default: null,
  },
  action: {
    type: String,
    enum: [
      "BLOCKED_PRE_SAVE",
      "PURGED_FROM_DB",
      "CHAT_SUSPENDED",
      "TIMEOUT_1H",
      "TIMEOUT_24H",
      "PERMANENT_BAN",
    ],
    required: true,
  },
  category: {
    type: String,
    required: true,
    trim: true,
  },
  reason: {
    type: String,
    required: true,
    trim: true,
  },
  actedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

moderationLogSchema.index({ createdAt: -1 });

const ModerationLog = mongoose.model(
  "ModerationLog",
  moderationLogSchema,
  "moderation_logs"
);

export default ModerationLog;

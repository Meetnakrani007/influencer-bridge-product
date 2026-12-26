import mongoose from "mongoose";

const conversationSchema = new mongoose.Schema(
  {
    collaborationRequestId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CollaborationRequest",
      required: true,
      unique: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    influencerUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    influencerProfileId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "InfluencerProfile",
      required: true,
    },
    isChatUnlocked: {
      type: Boolean,
      default: false,
    },
    lastMessagePreview: {
      type: String,
      default: "",
      trim: true,
    },
    lastMessageAt: {
      type: Date,
      default: null,
    },
    lastSenderRole: {
      type: String,
      enum: ["BUSINESS", "INFLUENCER", null],
      default: null,
    },
    awaitingInfluencerReply: {
      type: Boolean,
      default: false,
    },
    lastUserMessageAt: {
      type: Date,
      default: null,
    },
    followUpCountSinceReply: {
      type: Number,
      default: 0,
    },
    unreadCountUser: {
      type: Number,
      default: 0,
    },
    unreadCountInfluencer: {
      type: Number,
      default: 0,
    },
    isClosed: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: ["OPEN", "CLOSED"],
      default: "OPEN",
    },
    collaborationStatus: {
      type: String,
      default: "REQUESTED",
    },
    deletedBy: {
      type: [
        {
          userId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
          },
          deletedAt: {
            type: Date,
            default: Date.now,
          },
          _id: false,
        },
      ],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

conversationSchema.index({ userId: 1, lastMessageAt: -1 });
conversationSchema.index({ influencerUserId: 1, lastMessageAt: -1 });

const Conversation = mongoose.model(
  "Conversation",
  conversationSchema,
  "conversations"
);

export default Conversation;

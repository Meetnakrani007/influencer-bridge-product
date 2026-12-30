import mongoose from "mongoose";

const botVectorChunkSchema = new mongoose.Schema(
  {
    chunkKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    content: {
      type: String,
      required: true,
    },
    contentHash: {
      type: String,
      required: true,
    },
    category: {
      type: String,
      enum: [
        "policy",
        "creator_profile",
        "deal_log",
        "insights_summary",
        "approach_log",
        "review",
        "admin_hidden_log",
        "admin_revenue",
        "subscription",
        "influencer_billing",
        "influencer_requests",
        "influencer_messages",
        "influencer_insights",
        "business_saved",
        "business_collaborations",
        "business_messages",
        "business_reviews",
      ],
      required: true,
    },
    visibilityScope: {
      type: String,
      enum: [
        "public_guide",
        "business_guide",
        "influencer_guide",
        "admin_guide",
        "public_creator",
        "business_private",
        "influencer_private",
        "admin_hidden",
      ],
      required: true,
    },
    allowedRoles: {
      type: [String],
      enum: ["business", "user", "influencer", "admin"],
      required: true,
    },
    ownerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    sourceModel: {
      type: String,
      default: null,
    },
    sourceId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    monthKey: {
      type: String,
      default: null,
    },
    metadata: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    embedding: {
      type: [Number],
      default: [],
    },
    keywords: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

botVectorChunkSchema.index({ allowedRoles: 1, visibilityScope: 1, ownerId: 1 });
botVectorChunkSchema.index({ category: 1, monthKey: -1 });

const BotVectorChunk = mongoose.model(
  "BotVectorChunk",
  botVectorChunkSchema,
  "bot_vector_chunks"
);

export default BotVectorChunk;

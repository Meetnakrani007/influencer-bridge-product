import mongoose from "mongoose";

// Minimal deal log: name + basic details only. Edit-only once created (no delete allowed).
const dealLogSchema = new mongoose.Schema(
  {
    influencerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "InfluencerProfile",
      required: true,
      index: true,
    },
    brandOrClientName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    dealAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    deliverableType: {
      type: String,
      enum: ["reel", "story", "post", "youtube", "package", "other"],
      default: "reel",
    },
    completedAt: {
      type: Date,
      default: Date.now,
    },
    monthKey: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}$/,
    },
    status: {
      type: String,
      enum: ["completed", "cancelled"],
      default: "completed",
    },
  },
  {
    versionKey: false,
    timestamps: { createdAt: false, updatedAt: true },
  }
);

dealLogSchema.index({ influencerId: 1, monthKey: -1, completedAt: -1 });

const DealLog = mongoose.model("DealLog", dealLogSchema, "deal_logs");

export default DealLog;

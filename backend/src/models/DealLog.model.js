import mongoose from "mongoose";

// Private creator notepad — completely decoupled from Admin analytics & pricing.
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
    notes: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: "",
    },
    dealAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    deliverableType: {
      type: String,
      enum: ["reel", "story", "post", "youtube", "package", "other"],
      default: "other",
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
      enum: ["note", "completed", "cancelled"],
      default: "note",
    },
  },
  {
    versionKey: false,
    timestamps: { createdAt: true, updatedAt: true },
  }
);

dealLogSchema.index({ influencerId: 1, monthKey: -1, completedAt: -1 });

const DealLog = mongoose.model("DealLog", dealLogSchema, "deal_logs");

export default DealLog;

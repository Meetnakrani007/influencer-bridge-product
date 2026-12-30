import mongoose from "mongoose";

// STRICTLY HIDDEN ADMIN-ONLY MODEL — Never return fields from this collection to influencers or public users
const adminInfluencerLogSchema = new mongoose.Schema(
  {
    influencerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "InfluencerProfile",
      required: true,
    },
    monthKey: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}$/,
    },
    approachesCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    selfLoggedDealsCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    selfLoggedDealValue: {
      type: Number,
      default: 0,
      min: 0,
    },
    reviewsCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    completedDealReviewsCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    avgRating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    effectiveDealsCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    conversionRate: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    successScore: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
    },
    underReportingDetected: {
      type: Boolean,
      default: false,
    },
    underReportingGap: {
      type: Number,
      default: 0,
      min: 0,
    },
    priceReviewSuggested: {
      type: Boolean,
      default: false,
    },
    suggestedNextPrice: {
      type: Number,
      default: 999,
      min: 1,
    },
    lastSyncedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

adminInfluencerLogSchema.index(
  { influencerId: 1, monthKey: 1 },
  { unique: true }
);
adminInfluencerLogSchema.index({ monthKey: 1, successScore: -1 });
adminInfluencerLogSchema.index({
  monthKey: 1,
  priceReviewSuggested: 1,
  underReportingDetected: 1,
});

const AdminInfluencerLog = mongoose.model(
  "AdminInfluencerLog",
  adminInfluencerLogSchema,
  "admin_influencer_logs"
);

export default AdminInfluencerLog;

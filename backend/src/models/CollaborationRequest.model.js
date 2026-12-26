import mongoose from "mongoose";

export const COLLAB_STATUSES = [
  "REQUESTED",
  "VIEWED",
  "IN_DISCUSSION",
  "ACCEPTED",
  "REJECTED",
  "DECLINED",
  "COMPLETED",
  "ARCHIVED",
];

export const USER_PRIVATE_STATUSES = [
  "IN_TALKS",
  "QUOTE_RECEIVED",
  "BOOKED",
  "NOT_AVAILABLE",
  "NO_LONGER_INTERESTED",
];

const statusHistoryEntrySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: COLLAB_STATUSES,
      required: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    note: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },
    at: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const collaborationRequestSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    influencerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "InfluencerProfile",
      required: true,
    },
    influencerUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    campaignBrief: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1500,
    },
    promotionMode: {
      type: String,
      enum: ["PHYSICAL_VISIT", "ONLINE"],
      required: true,
    },
    budgetINR: {
      type: Number,
      min: 0,
      default: null,
    },
    targetDate: {
      type: Date,
      default: null,
    },
    expectedTime: {
      type: String,
      trim: true,
      maxlength: 30,
      default: "",
    },
    eventLocation: {
      type: String,
      trim: true,
      maxlength: 200,
      default: "",
    },
    status: {
      type: String,
      enum: COLLAB_STATUSES,
      default: "REQUESTED",
    },
    statusHistory: {
      type: [statusHistoryEntrySchema],
      default: [],
    },
    firstInfluencerResponseAt: {
      type: Date,
      default: null,
    },
    viewedByInfluencerAt: {
      type: Date,
      default: null,
    },
    userPrivateStatus: {
      type: String,
      enum: [...USER_PRIVATE_STATUSES, null],
      default: null,
    },
    userPrivateNote: {
      type: String,
      maxlength: 500,
      trim: true,
      default: "",
    },
    closureReason: {
      type: String,
      maxlength: 300,
      trim: true,
      default: "",
    },
    closedBy: {
      type: String,
      enum: ["BUSINESS", "INFLUENCER", "ADMIN", null],
      default: null,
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

collaborationRequestSchema.index({ userId: 1, status: 1, createdAt: -1 });
collaborationRequestSchema.index({ influencerId: 1, status: 1, createdAt: -1 });

const CollaborationRequest = mongoose.model(
  "CollaborationRequest",
  collaborationRequestSchema,
  "collaboration_requests"
);

export default CollaborationRequest;

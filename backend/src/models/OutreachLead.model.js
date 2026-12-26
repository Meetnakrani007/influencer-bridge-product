import mongoose from "mongoose";

const outreachLeadSchema = new mongoose.Schema(
  {
    businessId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    influencerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "InfluencerProfile",
      required: true,
    },
    channel: {
      type: String,
      enum: [
        "WHATSAPP",
        "PHONE",
        "EMAIL",
        "INSTAGRAM_DM",
        "MANAGER",
        "INQUIRY",
      ],
      required: true,
    },
    searchQuery: {
      type: String,
      default: null,
      trim: true,
    },
    message: {
      type: String,
      maxlength: 1000,
      default: null,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

outreachLeadSchema.index({ influencerId: 1, createdAt: -1 });
outreachLeadSchema.index({ businessId: 1, createdAt: -1 });

const OutreachLead = mongoose.model(
  "OutreachLead",
  outreachLeadSchema,
  "outreach_leads"
);

export default OutreachLead;

import mongoose from "mongoose";

const aiInfluencerProfileSchema = new mongoose.Schema(
  {
    displayName: String,
    bio: String,
    niches: [String],
    platforms: [
      {
        name: String,
        handle: String,
        followers: Number,
        profileUrl: String,
      },
    ],
    maxFollowers: Number,
    location: {
      city: String,
      state: String,
      serviceableCities: [String],
    },
    promotionModes: [String],
    startingPriceINR: Number,
    responseStats: {
      avgResponseHours: Number,
      totalResponses: Number,
      typicalResponseLabel: String,
    },
    isActive: Boolean,
    isVerified: Boolean,
    embeddingText: String,
    profileEmbedding: {
      type: [Number],
      select: false,
    },
    embeddingStatus: {
      type: String,
      enum: ["PENDING", "READY", "FAILED"],
    },
  },
  {
    timestamps: true,
    strict: false,
  }
);

const InfluencerProfile = mongoose.model(
  "InfluencerProfile",
  aiInfluencerProfileSchema,
  "influencer_profiles"
);

export default InfluencerProfile;

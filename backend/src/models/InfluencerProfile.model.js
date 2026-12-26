import fs from "node:fs";
import mongoose from "mongoose";

const vectorIndexConfig = JSON.parse(
  fs.readFileSync(new URL("../config/vectorIndex.json", import.meta.url), "utf8")
);

const platformSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      enum: ["instagram", "youtube", "facebook", "linkedin"],
      required: true,
    },
    handle: {
      type: String,
      required: true,
      trim: true,
    },
    followers: {
      type: Number,
      required: true,
      min: 0,
    },
    profileUrl: {
      type: String,
      default: null,
      trim: true,
    },
  },
  { _id: false }
);

const contactSchema = new mongoose.Schema(
  {
    whatsappNumber: { type: String, default: null, trim: true },
    phoneNumber: { type: String, default: null, trim: true },
    businessEmail: { type: String, default: null, trim: true },
    instagramDmUrl: { type: String, default: null, trim: true },
    managerContact: { type: String, default: null, trim: true },
  },
  { _id: false }
);

function hasAtLeastOneContact(contact) {
  if (!contact || typeof contact !== "object") return false;
  const fields = [
    contact.whatsappNumber,
    contact.phoneNumber,
    contact.businessEmail,
    contact.instagramDmUrl,
    contact.managerContact,
  ];
  return fields.some((val) => typeof val === "string" && val.trim().length > 0);
}

const influencerProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    displayName: {
      type: String,
      required: true,
      trim: true,
    },
    bio: {
      type: String,
      required: true,
      maxlength: 1000,
      trim: true,
    },
    niches: [
      {
        type: String,
        lowercase: true,
        trim: true,
      },
    ],
    platforms: {
      type: [platformSchema],
      validate: {
        validator(arr) {
          return Array.isArray(arr) && arr.length >= 1;
        },
        message: "At least one social platform is required",
      },
    },
    maxFollowers: {
      type: Number,
      default: 0,
      min: 0,
    },
    location: {
      city: {
        type: String,
        required: true,
        lowercase: true,
        trim: true,
      },
      state: {
        type: String,
        required: true,
        lowercase: true,
        trim: true,
      },
      serviceableCities: [
        {
          type: String,
          lowercase: true,
          trim: true,
        },
      ],
    },
    promotionModes: {
      type: [String],
      enum: ["PHYSICAL_VISIT", "ONLINE"],
      validate: {
        validator(arr) {
          return Array.isArray(arr) && arr.length >= 1;
        },
        message: "At least one promotion mode is required",
      },
    },
    startingPriceINR: {
      type: Number,
      min: 0,
      default: 0,
    },
    contact: {
      type: contactSchema,
      required: true,
      validate: {
        validator: hasAtLeastOneContact,
        message:
          "At least one contact method (whatsappNumber, phoneNumber, businessEmail, instagramDmUrl, or managerContact) is required",
      },
    },
    paymentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Payment",
      default: null,
    },
    registrationSource: {
      type: String,
      enum: ["PAID_999", "ADMIN_DIRECT", "ADMIN_BULK_IMPORT"],
      default: "PAID_999",
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    isVerified: {
      type: Boolean,
      default: false,
    },
    avatarUrl: {
      type: String,
      default: null,
      trim: true,
    },
    embeddingText: {
      type: String,
      default: "",
    },
    profileEmbedding: {
      type: [Number],
      select: false,
      validate: {
        validator(arr) {
          return !arr || arr.length === 0 || arr.length === 384;
        },
        message: "profileEmbedding must be empty or exactly 384 dimensions",
      },
    },
    embeddingStatus: {
      type: String,
      enum: ["PENDING", "READY", "FAILED"],
      default: "PENDING",
    },
    chatSettings: {
      mode: {
        type: String,
        enum: ["INSTANT", "AFTER_ACCEPT"],
        default: "AFTER_ACCEPT",
      },
    },
    responseStats: {
      avgResponseHours: {
        type: Number,
        default: null,
      },
      totalResponses: {
        type: Number,
        default: 0,
      },
      typicalResponseLabel: {
        type: String,
        default: "New on platform",
      },
    },
  },
  {
    timestamps: true,
  }
);

influencerProfileSchema.pre("validate", function computeMaxFollowers() {
  if (Array.isArray(this.platforms) && this.platforms.length > 0) {
    this.maxFollowers = Math.max(
      0,
      ...this.platforms.map((p) => (typeof p.followers === "number" ? p.followers : 0))
    );
  } else {
    this.maxFollowers = 0;
  }
});

// Compound indexes for 50,000+ scale pre-filtered queries
influencerProfileSchema.index({ isActive: 1, "location.city": 1, maxFollowers: -1 });
influencerProfileSchema.index({
  isActive: 1,
  "location.serviceableCities": 1,
  maxFollowers: -1,
});
influencerProfileSchema.index({ isActive: 1, niches: 1, maxFollowers: -1 });

// Atlas Vector Search index definition
influencerProfileSchema.searchIndex({
  name: vectorIndexConfig.name,
  type: vectorIndexConfig.type,
  definition: vectorIndexConfig.definition,
});

const InfluencerProfile = mongoose.model(
  "InfluencerProfile",
  influencerProfileSchema,
  "influencer_profiles"
);

export default InfluencerProfile;

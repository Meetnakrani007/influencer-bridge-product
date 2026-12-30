import mongoose from "mongoose";

const platformConfigSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      required: true,
      unique: true,
      default: "global",
      trim: true,
    },
    defaultInfluencerMonthlyPrice: {
      type: Number,
      required: true,
      default: 999,
      min: 1,
    },
  },
  {
    timestamps: true,
  }
);

const PlatformConfig = mongoose.model(
  "PlatformConfig",
  platformConfigSchema,
  "platform_configs"
);

export default PlatformConfig;

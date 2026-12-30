import mongoose from "mongoose";

const reviewSchema = new mongoose.Schema(
  {
    influencerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "InfluencerProfile",
      required: true,
    },
    reviewerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
      validate: {
        validator: Number.isInteger,
        message: "Rating must be an integer between 1 and 5",
      },
    },
    comment: {
      type: String,
      default: "",
      trim: true,
      maxlength: 1000,
    },
    dealCompleted: {
      type: Boolean,
      default: true,
    },
    monthKey: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}$/,
    },
    isVerifiedInteraction: {
      type: Boolean,
      default: false,
    },
    status: {
      type: String,
      enum: ["published", "hidden"],
      default: "published",
    },
  },
  {
    timestamps: true,
  }
);

// 1 review per business-creator pair per month
reviewSchema.index(
  { influencerId: 1, reviewerId: 1, monthKey: 1 },
  { unique: true }
);
// Fast public read index
reviewSchema.index({ influencerId: 1, status: 1, createdAt: -1 });

const Review = mongoose.model("Review", reviewSchema, "reviews");

export default Review;

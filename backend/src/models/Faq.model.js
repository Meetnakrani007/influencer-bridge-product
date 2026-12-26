import mongoose from "mongoose";

export const FAQ_CATEGORIES = [
  "FOR_USERS",
  "FOR_INFLUENCERS",
  "PAYMENTS_999",
  "CHAT_SAFETY",
];

const faqSchema = new mongoose.Schema(
  {
    category: {
      type: String,
      enum: FAQ_CATEGORIES,
      required: true,
    },
    question: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    answer: {
      type: String,
      required: true,
      trim: true,
    },
    displayOrder: {
      type: Number,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

faqSchema.index({ isActive: 1, category: 1, displayOrder: 1 });

const Faq = mongoose.model("Faq", faqSchema, "faqs");

export default Faq;

import mongoose from "mongoose";

const aiFaqSchema = new mongoose.Schema(
  {
    category: String,
    question: String,
    answer: String,
    displayOrder: Number,
    isActive: Boolean,
  },
  {
    timestamps: true,
    strict: false,
  }
);

const Faq = mongoose.model("Faq", aiFaqSchema, "faqs");

export default Faq;

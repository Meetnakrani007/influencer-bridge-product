import mongoose from "mongoose";
import { PLANS } from "../constants/plans.js";

const paymentSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    razorpayOrderId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    razorpayPaymentId: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
    },
    razorpaySignature: {
      type: String,
      default: null,
      trim: true,
    },
    webhookEventId: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
    },
    amountINR: {
      type: Number,
      required: true,
      default: PLANS.ONBOARD_999.amountINR,
    },
    currency: {
      type: String,
      default: "INR",
    },
    planCode: {
      type: String,
      default: PLANS.ONBOARD_999.code,
    },
    status: {
      type: String,
      enum: ["CAPTURED", "REFUNDED"],
      default: "CAPTURED",
    },
    paidAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

const Payment = mongoose.model("Payment", paymentSchema, "payments");

export default Payment;

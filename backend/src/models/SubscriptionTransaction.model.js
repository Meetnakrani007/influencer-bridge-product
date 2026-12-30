import mongoose from "mongoose";

const subscriptionTransactionSchema = new mongoose.Schema(
  {
    influencerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "InfluencerProfile",
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    amount: {
      type: Number,
      required: true,
      min: 1,
    },
    amountPaise: {
      type: Number,
      default: null,
    },
    currency: {
      type: String,
      default: "INR",
      trim: true,
    },
    billingCycleNumber: {
      type: Number,
      required: true,
      min: 1,
    },
    periodStart: {
      type: Date,
      default: null,
    },
    periodEnd: {
      type: Date,
      default: null,
    },
    wasCustomPrice: {
      type: Boolean,
      default: false,
    },
    gatewayOrderId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    gatewayPaymentId: {
      type: String,
      default: null,
      trim: true,
    },
    gatewaySignature: {
      type: String,
      default: null,
      select: false,
    },
    paidAt: {
      type: Date,
      default: null,
    },
    failureReason: {
      type: String,
      default: "",
      trim: true,
    },
    status: {
      type: String,
      enum: ["created", "pending", "paid", "failed"],
      default: "pending",
    },
  },
  {
    timestamps: true,
  }
);

subscriptionTransactionSchema.index({ influencerId: 1, createdAt: -1 });

const SubscriptionTransaction = mongoose.model(
  "SubscriptionTransaction",
  subscriptionTransactionSchema,
  "subscription_transactions"
);

export default SubscriptionTransaction;

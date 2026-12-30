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
    status: {
      type: String,
      enum: ["created", "paid", "failed"],
      default: "created",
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

import mongoose from "mongoose";

const pendingRegistrationSchema = new mongoose.Schema({
  razorpayOrderId: {
    type: String,
    required: true,
    unique: true,
    trim: true,
  },
  email: {
    type: String,
    required: true,
    lowercase: true,
    trim: true,
  },
  phone: {
    type: String,
    required: true,
    trim: true,
  },
  passwordHash: {
    type: String,
    required: true,
  },
  amountINR: {
    type: Number,
    default: 999,
  },
  profileDraft: {
    type: mongoose.Schema.Types.Mixed,
    required: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
    expires: 86400, // 24 hours TTL
  },
});

const PendingRegistration = mongoose.model(
  "PendingRegistration",
  pendingRegistrationSchema,
  "pending_registrations"
);

export default PendingRegistration;

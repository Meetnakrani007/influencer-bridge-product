import mongoose from "mongoose";

const bannedIdentifierSchema = new mongoose.Schema({
  email: {
    type: String,
    lowercase: true,
    trim: true,
    index: true,
    sparse: true,
  },
  phone: {
    type: String,
    trim: true,
    index: true,
    sparse: true,
  },
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    default: null,
  },
  reason: {
    type: String,
    default: "Permanent ban (3 moderation strikes)",
    trim: true,
  },
  bannedAt: {
    type: Date,
    default: Date.now,
  },
});

const BannedIdentifier = mongoose.model(
  "BannedIdentifier",
  bannedIdentifierSchema,
  "banned_identifiers"
);

export default BannedIdentifier;

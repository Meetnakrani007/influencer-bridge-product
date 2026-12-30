import mongoose from "mongoose";
import { ROLES } from "../constants/roles.js";

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      default: undefined,
    },
    passwordHash: {
      type: String,
      required: function requirePasswordHash() {
        return this.authProvider !== "google";
      },
      select: false,
    },
    authProvider: {
      type: String,
      enum: ["local", "google", "hybrid"],
      default: "local",
    },
    googleId: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      default: undefined,
    },
    role: {
      type: String,
      enum: Object.values(ROLES),
      required: true,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    isEmailVerified: {
      type: Boolean,
      default: false,
    },
    emailVerificationTokenHash: {
      type: String,
      default: null,
      select: false,
    },
    emailVerificationExpiresAt: {
      type: Date,
      default: null,
    },
    emailVerifiedAt: {
      type: Date,
      default: null,
    },
    avatarUrl: {
      type: String,
      default: null,
      trim: true,
    },
    twoFactorEnabled: {
      type: Boolean,
      default: false,
    },
    twoFactorSecret: {
      type: String,
      default: null,
      select: false,
    },
    twoFactorBackupCodes: {
      type: [
        {
          codeHash: { type: String, required: true },
          used: { type: Boolean, default: false },
          _id: false,
        },
      ],
      default: [],
      select: false,
    },
    refreshTokenHash: {
      type: String,
      default: null,
      select: false,
    },
    savedInfluencers: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "InfluencerProfile",
      },
    ],
    moderationStrikes: {
      type: Number,
      default: 0,
      min: 0,
    },
    isChatSuspended: {
      type: Boolean,
      default: false,
    },
    strikeCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    chatTimeoutUntil: {
      type: Date,
      default: null,
    },
    isBanned: {
      type: Boolean,
      default: false,
    },
    bannedAt: {
      type: Date,
      default: null,
    },
    banReason: {
      type: String,
      default: "",
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

const User = mongoose.model("User", userSchema, "users");

export default User;

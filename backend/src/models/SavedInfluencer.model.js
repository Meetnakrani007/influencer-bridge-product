import mongoose from "mongoose";

const savedInfluencerSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  influencerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "InfluencerProfile",
    required: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

savedInfluencerSchema.index({ userId: 1, influencerId: 1 }, { unique: true });

const SavedInfluencer = mongoose.model(
  "SavedInfluencer",
  savedInfluencerSchema,
  "saved_influencers"
);

export default SavedInfluencer;

import InfluencerProfile from "../models/InfluencerProfile.model.js";
import Payment from "../models/Payment.model.js";
import OutreachLead from "../models/OutreachLead.model.js";
import User from "../models/User.model.js";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import { AppError } from "../utils/AppError.js";
import { enqueueProfileEmbedding } from "../queues/embedding.queue.js";
import { bumpInfluencerCacheVersion } from "./cache.service.js";

const SORT_MAP = {
  followers_desc: { maxFollowers: -1, createdAt: -1 },
  newest: { createdAt: -1 },
  price_asc: { startingPriceINR: 1, maxFollowers: -1 },
};

export async function browseInfluencers({
  page = 1,
  limit = 20,
  sortBy = "followers_desc",
  city,
  niche,
  promotionMode,
  verifiedOnly,
}) {
  const filter = { isActive: true };

  if (city) {
    filter.$or = [
      { "location.city": city },
      { "location.serviceableCities": city },
    ];
  }

  if (niche) {
    filter.niches = niche;
  }

  if (promotionMode) {
    filter.promotionModes = promotionMode;
  }

  if (verifiedOnly === true) {
    filter.isVerified = true;
  }

  const sort = SORT_MAP[sortBy] || SORT_MAP.followers_desc;
  const skip = (page - 1) * limit;

  const [items, totalItems] = await Promise.all([
    InfluencerProfile.find(filter)
      .select("-profileEmbedding")
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .lean(),
    InfluencerProfile.countDocuments(filter),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalItems / limit));

  return {
    items,
    pagination: {
      page,
      limit,
      totalItems,
      totalPages,
      hasNextPage: page < totalPages,
    },
  };
}

export async function getPublicInfluencerById(id) {
  const profile = await InfluencerProfile.findOne({ _id: id, isActive: true })
    .select("-profileEmbedding")
    .lean();

  if (!profile) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Influencer profile not found");
  }

  return profile;
}

export async function getMyInfluencerProfile(userId) {
  const profile = await InfluencerProfile.findOne({ userId })
    .select("-profileEmbedding")
    .lean();

  if (!profile) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Influencer profile not found");
  }

  const payment = await Payment.findById(profile.paymentId)
    .select("razorpayOrderId razorpayPaymentId amountINR currency planCode status paidAt")
    .lean();

  return {
    profile,
    payment: payment || null,
  };
}

export async function updateMyInfluencerProfile(userId, updates) {
  const profile = await InfluencerProfile.findOne({ userId });
  if (!profile) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Influencer profile not found");
  }

  const updatableFields = [
    "displayName",
    "bio",
    "niches",
    "platforms",
    "location",
    "promotionModes",
    "startingPriceINR",
    "avatarUrl",
    "chatSettings",
  ];

  for (const field of updatableFields) {
    if (updates[field] !== undefined) {
      profile[field] = updates[field];
    }
  }

  if (updates.contact !== undefined) {
    const existingContact = profile.contact?.toObject
      ? profile.contact.toObject()
      : profile.contact || {};
    profile.contact = {
      ...existingContact,
      ...updates.contact,
    };
  }

  profile.embeddingStatus = "PENDING";

  try {
    await profile.save();
  } catch (err) {
    if (err.name === "ValidationError") {
      throw new AppError(HTTP_STATUS.BAD_REQUEST, err.message);
    }
    throw err;
  }

  await enqueueProfileEmbedding(profile._id, "PROFILE_UPDATE");
  bumpInfluencerCacheVersion().catch(() => {});

  if (updates.avatarUrl !== undefined) {
    await User.findByIdAndUpdate(userId, {
      avatarUrl: profile.avatarUrl || null,
    }).catch(() => {});
  }

  const saved = profile.toObject();
  delete saved.profileEmbedding;
  return saved;
}

export async function getMyOutreachLeads(userId, { page = 1, limit = 20 }) {
  const profile = await InfluencerProfile.findOne({ userId })
    .select("_id")
    .lean();

  if (!profile) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Influencer profile not found");
  }

  const skip = (page - 1) * limit;
  const filter = { influencerId: profile._id };

  const [items, totalItems] = await Promise.all([
    OutreachLead.find(filter)
      .populate("businessId", "name email")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    OutreachLead.countDocuments(filter),
  ]);

  const totalPages = Math.max(1, Math.ceil(totalItems / limit));

  return {
    items,
    pagination: {
      page,
      limit,
      totalItems,
      totalPages,
      hasNextPage: page < totalPages,
    },
  };
}

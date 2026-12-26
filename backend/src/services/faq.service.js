import Faq from "../models/Faq.model.js";
import { redis } from "../config/redis.js";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import { AppError } from "../utils/AppError.js";

const AI_FAQ_CACHE_KEY = "ai:faqs:active:v1";

async function invalidateFaqCache() {
  try {
    if (redis && redis.status === "ready") {
      await redis.del(AI_FAQ_CACHE_KEY);
    }
  } catch {
    // Non-fatal cache invalidation
  }
}

export async function listPublicFaqs({ category }) {
  const filter = { isActive: true };
  if (category) {
    filter.category = category;
  }

  return Faq.find(filter).sort({ displayOrder: 1, createdAt: 1 }).lean();
}

export async function createFaq(payload) {
  try {
    const faq = await Faq.create(payload);
    await invalidateFaqCache();
    return faq;
  } catch (err) {
    if (err.code === 11000) {
      throw new AppError(
        HTTP_STATUS.CONFLICT,
        "An FAQ with this question already exists"
      );
    }
    throw err;
  }
}

export async function updateFaq(id, updates) {
  const faq = await Faq.findByIdAndUpdate(id, updates, {
    returnDocument: "after",
    runValidators: true,
  }).lean();

  if (!faq) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "FAQ not found");
  }

  await invalidateFaqCache();
  return faq;
}

export async function deleteFaq(id) {
  const result = await Faq.deleteOne({ _id: id });
  if (result.deletedCount === 0) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "FAQ not found");
  }
  await invalidateFaqCache();
  return { deleted: true };
}

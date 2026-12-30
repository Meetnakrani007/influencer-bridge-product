import { HTTP_STATUS } from "../constants/httpStatus.js";
import AdminInfluencerLog from "../models/AdminInfluencerLog.model.js";
import InfluencerProfile from "../models/InfluencerProfile.model.js";
import { AppError } from "../utils/AppError.js";
import { toMonthKey } from "../utils/monthKey.js";
import { syncMonthlyAdminLog } from "./adminLog.service.js";

/**
 * Counter-only approach tracking (zero per-user/who-chatted documents saved in DB).
 * Atomically increments approachesCount on AdminInfluencerLog for (influencerId, monthKey).
 */
export async function recordApproach({
  influencerId,
  monthKey = toMonthKey(),
  strict = true,
}) {
  if (!influencerId) {
    if (strict) {
      throw new AppError(HTTP_STATUS.BAD_REQUEST, "influencerId is required");
    }
    return null;
  }

  const profile = await InfluencerProfile.findById(influencerId)
    .select("_id")
    .lean();

  if (!profile) {
    if (strict) {
      throw new AppError(HTTP_STATUS.NOT_FOUND, "Influencer profile not found");
    }
    return null;
  }

  const safeMonth = toMonthKey(monthKey);

  const updated = await AdminInfluencerLog.findOneAndUpdate(
    { influencerId: profile._id, monthKey: safeMonth },
    {
      $inc: { approachesCount: 1 },
      $set: { lastSyncedAt: new Date() },
    },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  )
    .select("monthKey approachesCount")
    .lean();

  if (strict) {
    await syncMonthlyAdminLog(profile._id, safeMonth, null, updated.approachesCount);
  } else {
    syncMonthlyAdminLog(profile._id, safeMonth, null, updated.approachesCount).catch(
      (err) => {
        console.warn("[AdminLog] Async sync after approach failed:", err.message);
      }
    );
  }

  import("./vectorStore.service.js")
    .then((m) => {
      m.syncInfluencerPrivateChunks(profile._id, safeMonth).catch(() => {});
      m.scheduleAdminVectorRefresh({
        influencerId: profile._id,
        monthKey: safeMonth,
      });
    })
    .catch(() => {});

  return {
    monthKey: safeMonth,
    approachesCount: updated.approachesCount,
  };
}

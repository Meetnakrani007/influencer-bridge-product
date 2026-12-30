import InfluencerProfile from "../models/InfluencerProfile.model.js";
import OutreachLead from "../models/OutreachLead.model.js";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import { AppError } from "../utils/AppError.js";
import { recordApproach } from "./approach.service.js";

export async function logOutreachLead({
  businessId = null,
  influencerId,
  channel,
  searchQuery,
  message,
}) {
  const influencer = await InfluencerProfile.findOne({
    _id: influencerId,
    isActive: true,
  })
    .select("_id")
    .lean();

  if (!influencer) {
    throw new AppError(HTTP_STATUS.NOT_FOUND, "Influencer profile not found");
  }

  const lead = await OutreachLead.create({
    businessId: businessId || null,
    influencerId: influencer._id,
    channel,
    searchQuery: searchQuery || undefined,
    message: message || undefined,
  });

  if (businessId) {
    recordApproach({
      influencerId: influencer._id,
      strict: false,
    }).catch(() => {});
  }

  return lead;
}

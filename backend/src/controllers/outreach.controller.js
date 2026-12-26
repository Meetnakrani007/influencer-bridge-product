import { HTTP_STATUS } from "../constants/httpStatus.js";
import * as outreachService from "../services/outreach.service.js";

export async function logOutreachController(req, res, next) {
  try {
    const lead = await outreachService.logOutreachLead({
      businessId: req.user?.userId || null,
      influencerId: req.body.influencerId,
      channel: req.body.channel,
      searchQuery: req.body.searchQuery,
      message: req.body.message,
    });

    res.status(HTTP_STATUS.CREATED).json({
      success: true,
      message: "Outreach logged successfully",
      data: { lead },
    });
  } catch (err) {
    next(err);
  }
}

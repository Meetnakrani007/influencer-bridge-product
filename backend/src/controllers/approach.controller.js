import { HTTP_STATUS } from "../constants/httpStatus.js";
import * as approachService from "../services/approach.service.js";

export async function recordApproachController(req, res, next) {
  try {
    const data = await approachService.recordApproach({
      influencerId: req.body.influencerId,
      monthKey: req.body.monthKey,
      strict: true,
    });

    return res.status(HTTP_STATUS.OK).json({
      success: true,
      message: "Approach count updated.",
      data,
    });
  } catch (err) {
    return next(err);
  }
}

import { env } from "../config/env.js";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import * as influencerService from "../services/influencer.service.js";

export async function browseInfluencersController(req, res, next) {
  try {
    const result = await influencerService.browseInfluencers(req.query);
    if (env.NODE_ENV !== "production") {
      res.setHeader("X-Cache", result?.meta?.cacheHit ? "HIT" : "MISS");
    }
    if (!req.headers.authorization) {
      res.setHeader(
        "Cache-Control",
        "public, max-age=60, stale-while-revalidate=120"
      );
    }
    res.status(HTTP_STATUS.OK).json({
      success: true,
      data: result,
    });
  } catch (err) {
    next(err);
  }
}

export async function getPublicInfluencerByIdController(req, res, next) {
  try {
    const profile = await influencerService.getPublicInfluencerById(req.params.id);
    if (!req.headers.authorization) {
      res.setHeader(
        "Cache-Control",
        "public, max-age=60, stale-while-revalidate=120"
      );
    }
    res.status(HTTP_STATUS.OK).json({
      success: true,
      data: { profile },
    });
  } catch (err) {
    next(err);
  }
}

export async function getMyProfileController(req, res, next) {
  try {
    const data = await influencerService.getMyInfluencerProfile(req.user.userId);
    res.status(HTTP_STATUS.OK).json({
      success: true,
      data,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateMyProfileController(req, res, next) {
  try {
    const profile = await influencerService.updateMyInfluencerProfile(
      req.user.userId,
      req.body
    );
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: "Influencer profile updated successfully",
      data: { profile },
    });
  } catch (err) {
    next(err);
  }
}

export async function getMyOutreachLeadsController(req, res, next) {
  try {
    const data = await influencerService.getMyOutreachLeads(
      req.user.userId,
      req.query
    );
    res.status(HTTP_STATUS.OK).json({
      success: true,
      data,
    });
  } catch (err) {
    next(err);
  }
}

import { HTTP_STATUS } from "../constants/httpStatus.js";
import * as insightsService from "../services/insights.service.js";

export async function createDealLogController(req, res, next) {
  try {
    const deal = await insightsService.createDealLog(req.user.userId, req.body);
    return res.status(HTTP_STATUS.CREATED).json({
      success: true,
      message: "Deal note saved.",
      data: { deal },
    });
  } catch (err) {
    return next(err);
  }
}

export async function listDealLogsController(req, res, next) {
  try {
    const data = await insightsService.listDealLogs(req.user.userId, req.query);
    return res.status(HTTP_STATUS.OK).json({
      success: true,
      data,
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateDealLogController(req, res, next) {
  try {
    const deal = await insightsService.updateDealLog(
      req.user.userId,
      req.params.dealId,
      req.body
    );
    return res.status(HTTP_STATUS.OK).json({
      success: true,
      message: "Deal note updated.",
      data: { deal },
    });
  } catch (err) {
    return next(err);
  }
}

export async function deleteDealLogController(req, res, next) {
  try {
    const data = await insightsService.deleteDealLog(
      req.user.userId,
      req.params.dealId
    );
    return res.status(HTTP_STATUS.OK).json({
      success: true,
      message: "Deal note deleted.",
      data,
    });
  } catch (err) {
    return next(err);
  }
}

export async function getInsightsSummaryController(req, res, next) {
  try {
    const data = await insightsService.getInsightsSummary(
      req.user.userId,
      req.query.month
    );
    return res.status(HTTP_STATUS.OK).json({
      success: true,
      data,
    });
  } catch (err) {
    return next(err);
  }
}

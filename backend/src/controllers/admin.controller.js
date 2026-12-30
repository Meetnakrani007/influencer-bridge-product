import { HTTP_STATUS } from "../constants/httpStatus.js";
import * as adminService from "../services/admin.service.js";
import * as adminLogService from "../services/adminLog.service.js";

export async function getAdminStatsController(_req, res, next) {
  try {
    const stats = await adminService.getAdminStats();
    res.status(HTTP_STATUS.OK).json({
      success: true,
      data: stats,
    });
  } catch (err) {
    next(err);
  }
}

export async function listAdminInfluencersController(req, res, next) {
  try {
    const data = await adminService.listAdminInfluencers(req.query);
    res.status(HTTP_STATUS.OK).json({
      success: true,
      data,
    });
  } catch (err) {
    next(err);
  }
}

export async function updateInfluencerStatusController(req, res, next) {
  try {
    const profile = await adminService.updateInfluencerStatus(
      req.params.id,
      req.body
    );
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: "Influencer status updated successfully",
      data: { profile },
    });
  } catch (err) {
    next(err);
  }
}

export async function bulkImportInfluencersController(req, res, next) {
  try {
    const summary = await adminService.bulkImportInfluencers(req.file?.buffer);
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: "Bulk import processed",
      data: summary,
    });
  } catch (err) {
    next(err);
  }
}

export async function getModerationReportsController(_req, res, next) {
  try {
    const data = await adminService.getModerationReports();
    res.status(HTTP_STATUS.OK).json({
      success: true,
      data,
    });
  } catch (err) {
    next(err);
  }
}

export async function purgeReportedMessageController(req, res, next) {
  try {
    const data = await adminService.purgeReportedMessage(
      req.params.messageId,
      req.user.userId
    );
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: "Reported message permanently purged from database",
      data,
    });
  } catch (err) {
    next(err);
  }
}

export async function adminCreateInfluencerController(req, res, next) {
  try {
    const data = await adminService.adminCreateInfluencer(req.body);
    res.status(HTTP_STATUS.CREATED).json({
      success: true,
      message: "Influencer created directly without payment and queued for embedding",
      data,
    });
  } catch (err) {
    next(err);
  }
}

export async function reindexEmbeddingsController(req, res, next) {
  try {
    const data = await adminService.reindexEmbeddings({
      force: req.query.force === true,
    });
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: "Embedding re-index jobs queued",
      data,
    });
  } catch (err) {
    next(err);
  }
}

export async function getAdminDashboardOverviewController(req, res, next) {
  try {
    const data = await adminLogService.getAdminDashboardOverview(req.query.month);
    res.status(HTTP_STATUS.OK).json({
      success: true,
      data,
    });
  } catch (err) {
    next(err);
  }
}

export async function getAdminDashboardCreatorsController(req, res, next) {
  try {
    const data = await adminLogService.getAdminDashboardCreators(req.query);
    res.status(HTTP_STATUS.OK).json({
      success: true,
      data,
    });
  } catch (err) {
    next(err);
  }
}

export async function getAdminInfluencerLogsController(req, res, next) {
  try {
    const data = await adminLogService.getAdminInfluencerLogs(
      req.params.influencerId
    );
    res.status(HTTP_STATUS.OK).json({
      success: true,
      data,
    });
  } catch (err) {
    next(err);
  }
}

export async function recomputeAdminLogsController(req, res, next) {
  try {
    const data = await adminLogService.recomputeAllAdminLogs(
      req.body?.month || req.query?.month
    );
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: "Admin influencer logs recomputed",
      data,
    });
  } catch (err) {
    next(err);
  }
}

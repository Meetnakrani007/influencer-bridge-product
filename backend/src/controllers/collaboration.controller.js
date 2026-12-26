import { HTTP_STATUS } from "../constants/httpStatus.js";
import * as collaborationService from "../services/collaboration.service.js";

export async function saveController(req, res, next) {
  try {
    const data = await collaborationService.saveInfluencer(
      req.user.userId,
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

export async function unsaveController(req, res, next) {
  try {
    const data = await collaborationService.unsaveInfluencer(
      req.user.userId,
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

export async function toggleSavedController(req, res, next) {
  try {
    const data = await collaborationService.toggleSavedInfluencer(
      req.user.userId,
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

export async function listSavedController(req, res, next) {
  try {
    const data = await collaborationService.listSavedInfluencers(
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

export async function createRequestController(req, res, next) {
  try {
    const data = await collaborationService.createCollaborationRequest(
      req.user.userId,
      req.body
    );
    res.status(HTTP_STATUS.CREATED).json({
      success: true,
      message: "Collaboration request sent successfully",
      data,
    });
  } catch (err) {
    next(err);
  }
}

export async function listMyRequestsController(req, res, next) {
  try {
    const data = await collaborationService.listMyCollaborationRequests(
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

export async function listIncomingRequestsController(req, res, next) {
  try {
    const data = await collaborationService.listIncomingCollaborationRequests(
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

export async function updateRequestStatusController(req, res, next) {
  try {
    const data = await collaborationService.updateCollaborationStatus(
      req.params.id,
      req.user.userId,
      req.body
    );
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: "Collaboration status updated",
      data,
    });
  } catch (err) {
    next(err);
  }
}

export async function getRequestByIdController(req, res, next) {
  try {
    const data = await collaborationService.getCollaborationRequestById(
      req.params.id,
      req.user.userId,
      req.user.role
    );
    res.status(HTTP_STATUS.OK).json({
      success: true,
      data,
    });
  } catch (err) {
    next(err);
  }
}

export async function getActiveWithInfluencerController(req, res, next) {
  try {
    const data = await collaborationService.getActiveCollaborationWithInfluencer(
      req.user.userId,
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

export async function updatePrivateStatusController(req, res, next) {
  try {
    const data = await collaborationService.updateCollaborationPrivateStatus(
      req.params.id,
      req.user.userId,
      req.body
    );
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: "Private status updated",
      data,
    });
  } catch (err) {
    next(err);
  }
}

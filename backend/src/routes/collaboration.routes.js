import { Router } from "express";
import { ROLES } from "../constants/roles.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/rbac.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  collaborationRequestIdParamSchema,
  createCollaborationRequestSchema,
  listCollaborationRequestsQuerySchema,
  paginationQuerySchema,
  toggleSavedParamSchema,
  updateCollaborationStatusSchema,
  updatePrivateStatusSchema,
} from "../validators/collaboration.validator.js";
import {
  createRequestController,
  getActiveWithInfluencerController,
  getRequestByIdController,
  listIncomingRequestsController,
  listMyRequestsController,
  listSavedController,
  saveController,
  toggleSavedController,
  unsaveController,
  updatePrivateStatusController,
  updateRequestStatusController,
} from "../controllers/collaboration.controller.js";

const router = Router();

router.use(authenticate);

router.post(
  "/saved/:influencerId",
  validate(toggleSavedParamSchema),
  toggleSavedController
);
router.put(
  "/saved/:influencerId",
  validate(toggleSavedParamSchema),
  saveController
);
router.delete(
  "/saved/:influencerId",
  validate(toggleSavedParamSchema),
  unsaveController
);
router.post(
  "/save/:influencerId",
  validate(toggleSavedParamSchema),
  toggleSavedController
);
router.delete(
  "/save/:influencerId",
  validate(toggleSavedParamSchema),
  unsaveController
);
router.get("/saved", validate(paginationQuerySchema), listSavedController);
router.get(
  "/active-with/:influencerId",
  validate(toggleSavedParamSchema),
  getActiveWithInfluencerController
);

router.post(
  "/requests",
  authorizeRoles(ROLES.BUSINESS),
  validate(createCollaborationRequestSchema),
  createRequestController
);
router.get(
  "/requests/my",
  authorizeRoles(ROLES.BUSINESS),
  validate(listCollaborationRequestsQuerySchema),
  listMyRequestsController
);
router.get(
  "/requests/incoming",
  authorizeRoles(ROLES.INFLUENCER),
  validate(listCollaborationRequestsQuerySchema),
  listIncomingRequestsController
);
router.get(
  "/requests/:id",
  validate(collaborationRequestIdParamSchema),
  getRequestByIdController
);
router.patch(
  "/requests/:id/status",
  validate(updateCollaborationStatusSchema),
  updateRequestStatusController
);
router.patch(
  "/requests/:id/private-status",
  authorizeRoles(ROLES.BUSINESS),
  validate(updatePrivateStatusSchema),
  updatePrivateStatusController
);

export default router;

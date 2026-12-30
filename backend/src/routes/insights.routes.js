import { Router } from "express";
import { ROLES } from "../constants/roles.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/rbac.middleware.js";
import { requireEmailVerified } from "../middlewares/emailVerified.middleware.js";
import { requireActiveInfluencerSubscription } from "../middlewares/subscription.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  createDealLogSchema,
  dealIdParamSchema,
  insightsSummaryQuerySchema,
  listDealLogsQuerySchema,
  updateDealLogSchema,
} from "../validators/insights.validator.js";
import {
  createDealLogController,
  deleteDealLogController,
  getInsightsSummaryController,
  listDealLogsController,
  updateDealLogController,
} from "../controllers/insights.controller.js";

const router = Router();

router.use(
  authenticate,
  requireEmailVerified,
  authorizeRoles(ROLES.INFLUENCER),
  requireActiveInfluencerSubscription
);

router.post("/deals", validate(createDealLogSchema), createDealLogController);
router.get("/deals", validate(listDealLogsQuerySchema), listDealLogsController);
router.patch(
  "/deals/:dealId",
  validate(updateDealLogSchema),
  updateDealLogController
);
router.delete(
  "/deals/:dealId",
  validate(dealIdParamSchema),
  deleteDealLogController
);
router.get(
  "/summary",
  validate(insightsSummaryQuerySchema),
  getInsightsSummaryController
);

export default router;

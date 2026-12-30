import { Router } from "express";
import multer from "multer";
import { ROLES } from "../constants/roles.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/rbac.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  adminCreateInfluencerSchema,
  adminDashboardCreatorsQuerySchema,
  adminDashboardOverviewQuerySchema,
  adminInfluencerLogParamSchema,
  adminListInfluencersQuerySchema,
  adminLogsRecomputeSchema,
  adminReindexQuerySchema,
  adminUpdateInfluencerStatusSchema,
  purgeMessageParamSchema,
} from "../validators/admin.validator.js";
import {
  createFaqSchema,
  faqIdParamSchema,
  updateFaqSchema,
} from "../validators/faq.validator.js";
import {
  updateCustomPriceSchema,
  updateGlobalPricingSchema,
} from "../validators/subscription.validator.js";
import {
  adminCreateInfluencerController,
  bulkImportInfluencersController,
  getAdminDashboardCreatorsController,
  getAdminDashboardOverviewController,
  getAdminInfluencerLogsController,
  getAdminStatsController,
  getModerationReportsController,
  listAdminInfluencersController,
  purgeReportedMessageController,
  recomputeAdminLogsController,
  reindexEmbeddingsController,
  updateInfluencerStatusController,
} from "../controllers/admin.controller.js";
import {
  createFaqController,
  deleteFaqController,
  updateFaqController,
} from "../controllers/faq.controller.js";
import {
  getGlobalPricingController,
  updateGlobalPricingController,
  updateInfluencerCustomPriceController,
} from "../controllers/subscription.controller.js";
import {
  getAdminBotStatsController,
  reindexAdminBotController,
} from "../controllers/bot.controller.js";
import { botReindexSchema } from "../validators/bot.validator.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

const router = Router();

router.use(authenticate, authorizeRoles(ROLES.ADMIN));

router.get("/stats", getAdminStatsController);
router.post(
  "/influencers",
  validate(adminCreateInfluencerSchema),
  adminCreateInfluencerController
);
router.get(
  "/influencers",
  validate(adminListInfluencersQuerySchema),
  listAdminInfluencersController
);
router.post(
  "/embeddings/reindex",
  validate(adminReindexQuerySchema),
  reindexEmbeddingsController
);
router.patch(
  "/influencers/:id/status",
  validate(adminUpdateInfluencerStatusSchema),
  updateInfluencerStatusController
);
router.get("/pricing/global", getGlobalPricingController);
router.patch(
  "/pricing/global",
  validate(updateGlobalPricingSchema),
  updateGlobalPricingController
);
router.patch(
  "/influencers/:id/custom-price",
  validate(updateCustomPriceSchema),
  updateInfluencerCustomPriceController
);
router.get(
  "/dashboard/overview",
  validate(adminDashboardOverviewQuerySchema),
  getAdminDashboardOverviewController
);
router.get(
  "/dashboard/creators",
  validate(adminDashboardCreatorsQuerySchema),
  getAdminDashboardCreatorsController
);
router.get(
  "/logs/influencers/:influencerId",
  validate(adminInfluencerLogParamSchema),
  getAdminInfluencerLogsController
);
router.post(
  "/logs/recompute",
  validate(adminLogsRecomputeSchema),
  recomputeAdminLogsController
);
router.get("/bot/stats", getAdminBotStatsController);
router.post("/bot/reindex", validate(botReindexSchema), reindexAdminBotController);
router.post(
  "/influencers/bulk-import",
  upload.single("file"),
  bulkImportInfluencersController
);

router.get("/moderation/reports", getModerationReportsController);
router.delete(
  "/moderation/messages/:messageId",
  validate(purgeMessageParamSchema),
  purgeReportedMessageController
);

router.post("/faqs", validate(createFaqSchema), createFaqController);
router.patch("/faqs/:id", validate(updateFaqSchema), updateFaqController);
router.delete("/faqs/:id", validate(faqIdParamSchema), deleteFaqController);

export default router;

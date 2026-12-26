import { Router } from "express";
import multer from "multer";
import { ROLES } from "../constants/roles.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/rbac.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  adminCreateInfluencerSchema,
  adminListInfluencersQuerySchema,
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
  adminCreateInfluencerController,
  bulkImportInfluencersController,
  getAdminStatsController,
  getModerationReportsController,
  listAdminInfluencersController,
  purgeReportedMessageController,
  reindexEmbeddingsController,
  updateInfluencerStatusController,
} from "../controllers/admin.controller.js";
import {
  createFaqController,
  deleteFaqController,
  updateFaqController,
} from "../controllers/faq.controller.js";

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

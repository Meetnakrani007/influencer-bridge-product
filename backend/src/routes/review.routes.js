import { Router } from "express";
import { ROLES } from "../constants/roles.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/rbac.middleware.js";
import { requireEmailVerified } from "../middlewares/emailVerified.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  createReviewSchema,
  listInfluencerReviewsSchema,
} from "../validators/review.validator.js";
import {
  createReviewController,
  getInfluencerReviewsController,
} from "../controllers/review.controller.js";

const router = Router();

router.get(
  "/influencer/:influencerId",
  validate(listInfluencerReviewsSchema),
  getInfluencerReviewsController
);

router.post(
  "/",
  authenticate,
  requireEmailVerified,
  authorizeRoles(ROLES.BUSINESS),
  validate(createReviewSchema),
  createReviewController
);

export default router;

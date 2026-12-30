import { Router } from "express";
import { ROLES } from "../constants/roles.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/rbac.middleware.js";
import { requireEmailVerified } from "../middlewares/emailVerified.middleware.js";
import { requireActiveInfluencerSubscription } from "../middlewares/subscription.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import {
  browseInfluencersQuerySchema,
  influencerIdParamSchema,
  myLeadsQuerySchema,
  updateInfluencerProfileSchema,
} from "../validators/influencer.validator.js";
import {
  browseInfluencersController,
  getMyOutreachLeadsController,
  getMyProfileController,
  getPublicInfluencerByIdController,
  updateMyProfileController,
} from "../controllers/influencer.controller.js";

const router = Router();

router.get("/", validate(browseInfluencersQuerySchema), browseInfluencersController);

router.get(
  "/me",
  authenticate,
  requireEmailVerified,
  authorizeRoles(ROLES.INFLUENCER),
  requireActiveInfluencerSubscription,
  getMyProfileController
);

router.put(
  "/me",
  authenticate,
  requireEmailVerified,
  authorizeRoles(ROLES.INFLUENCER),
  requireActiveInfluencerSubscription,
  validate(updateInfluencerProfileSchema),
  updateMyProfileController
);

router.get(
  "/me/leads",
  authenticate,
  requireEmailVerified,
  authorizeRoles(ROLES.INFLUENCER),
  requireActiveInfluencerSubscription,
  validate(myLeadsQuerySchema),
  getMyOutreachLeadsController
);

router.get(
  "/:id",
  validate(influencerIdParamSchema),
  getPublicInfluencerByIdController
);

export default router;

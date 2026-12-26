import { Router } from "express";
import { ROLES } from "../constants/roles.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/rbac.middleware.js";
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
  authorizeRoles(ROLES.INFLUENCER),
  getMyProfileController
);

router.put(
  "/me",
  authenticate,
  authorizeRoles(ROLES.INFLUENCER),
  validate(updateInfluencerProfileSchema),
  updateMyProfileController
);

router.get(
  "/me/leads",
  authenticate,
  authorizeRoles(ROLES.INFLUENCER),
  validate(myLeadsQuerySchema),
  getMyOutreachLeadsController
);

router.get(
  "/:id",
  validate(influencerIdParamSchema),
  getPublicInfluencerByIdController
);

export default router;

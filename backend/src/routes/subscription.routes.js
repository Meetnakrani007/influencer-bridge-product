import { Router } from "express";
import { ROLES } from "../constants/roles.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/rbac.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import { verifyRenewalSchema } from "../validators/subscription.validator.js";
import {
  createRenewalOrderController,
  getSubscriptionStatusController,
  verifyRenewalOrderController,
} from "../controllers/subscription.controller.js";

const router = Router();

// All subscription routes are EXEMPT from requireActiveInfluencerSubscription
// so expired creators can always inspect status and renew.
router.use(authenticate, authorizeRoles(ROLES.INFLUENCER));

router.get("/status", getSubscriptionStatusController);
router.post("/renew/create-order", createRenewalOrderController);
router.post(
  "/renew/verify",
  validate(verifyRenewalSchema),
  verifyRenewalOrderController
);

export default router;

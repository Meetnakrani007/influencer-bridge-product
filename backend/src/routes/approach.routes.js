import { Router } from "express";
import { ROLES } from "../constants/roles.js";
import { authenticate } from "../middlewares/auth.middleware.js";
import { authorizeRoles } from "../middlewares/rbac.middleware.js";
import { requireEmailVerified } from "../middlewares/emailVerified.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import { createApproachSchema } from "../validators/approach.validator.js";
import { recordApproachController } from "../controllers/approach.controller.js";

const router = Router();

router.post(
  "/",
  authenticate,
  requireEmailVerified,
  authorizeRoles(ROLES.BUSINESS),
  validate(createApproachSchema),
  recordApproachController
);

export default router;

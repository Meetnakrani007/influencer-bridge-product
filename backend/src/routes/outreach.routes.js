import { Router } from "express";
import { optionalAuth } from "../middlewares/auth.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import { logOutreachSchema } from "../validators/outreach.validator.js";
import { logOutreachController } from "../controllers/outreach.controller.js";

const router = Router();

router.post(
  "/log",
  optionalAuth,
  validate(logOutreachSchema),
  logOutreachController
);

export default router;

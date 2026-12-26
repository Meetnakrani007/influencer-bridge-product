import { Router } from "express";
import { validate } from "../middlewares/validate.middleware.js";
import { listFaqsQuerySchema } from "../validators/faq.validator.js";
import { listPublicFaqsController } from "../controllers/faq.controller.js";

const router = Router();

router.get("/", validate(listFaqsQuerySchema), listPublicFaqsController);

export default router;

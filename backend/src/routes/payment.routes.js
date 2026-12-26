import { Router } from "express";
import { razorpayWebhookHandler } from "../controllers/payment.controller.js";

const router = Router();

router.post("/webhook", razorpayWebhookHandler);

export default router;

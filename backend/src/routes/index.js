import { Router } from "express";
import authRoutes from "./auth.routes.js";
import influencerRoutes from "./influencer.routes.js";
import outreachRoutes from "./outreach.routes.js";
import adminRoutes from "./admin.routes.js";
import collaborationRoutes from "./collaboration.routes.js";
import chatRoutes from "./chat.routes.js";
import notificationRoutes from "./notification.routes.js";
import faqRoutes from "./faq.routes.js";
import searchRoutes from "./search.routes.js";
import subscriptionRoutes from "./subscription.routes.js";
import internalRoutes from "./internal.routes.js";
import approachRoutes from "./approach.routes.js";
import insightsRoutes from "./insights.routes.js";
import reviewRoutes from "./review.routes.js";
import botRoutes from "./bot.routes.js";

const router = Router();

router.use("/auth", authRoutes);
router.use("/influencers", influencerRoutes);
router.use("/outreach", outreachRoutes);
router.use("/admin", adminRoutes);
router.use("/collaborations", collaborationRoutes);
router.use("/chat", chatRoutes);
router.use("/notifications", notificationRoutes);
router.use("/faqs", faqRoutes);
router.use("/search", searchRoutes);
router.use("/subscription", subscriptionRoutes);
router.use("/internal", internalRoutes);
router.use("/approaches", approachRoutes);
router.use("/insights", insightsRoutes);
router.use("/reviews", reviewRoutes);
router.use("/bot", botRoutes);

export default router;

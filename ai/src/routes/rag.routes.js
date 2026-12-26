import { Router } from "express";
import { requireInternalAuth } from "../middlewares/internalAuth.middleware.js";
import {
  getEmbeddingStats,
  getHealth,
  previewEmbedding,
  ragSearch,
} from "../controllers/rag.controller.js";

const router = Router();

router.get("/health", getHealth);

router.post(
  "/internal/embeddings/preview",
  requireInternalAuth,
  previewEmbedding
);
router.get(
  "/internal/embeddings/stats",
  requireInternalAuth,
  getEmbeddingStats
);
router.post("/internal/rag/search", requireInternalAuth, ragSearch);

export default router;

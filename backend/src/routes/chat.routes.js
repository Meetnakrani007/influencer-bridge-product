import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Router } from "express";
import multer from "multer";
import { authenticate } from "../middlewares/auth.middleware.js";
import { requireEmailVerified } from "../middlewares/emailVerified.middleware.js";
import { requireActiveInfluencerSubscription } from "../middlewares/subscription.middleware.js";
import { validate } from "../middlewares/validate.middleware.js";
import { AppError } from "../utils/AppError.js";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import {
  conversationMessagesQuerySchema,
  listConversationsQuerySchema,
  markConversationReadSchema,
  reportMessageSchema,
  sendMessageSchema,
} from "../validators/chat.validator.js";
import {
  deleteConversationController,
  getConversationMessagesController,
  listConversationsController,
  markConversationReadController,
  reportMessageController,
  sendMessageController,
  sendMessageWithAttachmentsController,
} from "../controllers/chat.controller.js";

const CHAT_UPLOAD_DIR = path.resolve("uploads/chat");
fs.mkdirSync(CHAT_UPLOAD_DIR, { recursive: true });

const ALLOWED_MIME_TYPES = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "application/pdf": ".pdf",
};

const chatStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, CHAT_UPLOAD_DIR),
  filename: (_req, file, cb) => {
    const ext = ALLOWED_MIME_TYPES[file.mimetype] || ".bin";
    cb(null, `${crypto.randomUUID()}${ext}`);
  },
});

const chatUpload = multer({
  storage: chatStorage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5 MB max per file
    files: 3, // Max 3 files per message
  },
  fileFilter: (_req, file, cb) => {
    if (!ALLOWED_MIME_TYPES[file.mimetype]) {
      return cb(
        new AppError(
          HTTP_STATUS.BAD_REQUEST,
          "Only JPG, PNG, WebP images and PDF files are allowed."
        )
      );
    }
    return cb(null, true);
  },
});

const router = Router();

router.use(authenticate, requireEmailVerified, requireActiveInfluencerSubscription);

router.get(
  "/conversations",
  validate(listConversationsQuerySchema),
  listConversationsController
);
router.get(
  "/conversations/:id/messages",
  validate(conversationMessagesQuerySchema),
  getConversationMessagesController
);
router.post(
  "/conversations/:id/messages",
  validate(sendMessageSchema),
  sendMessageController
);
router.post(
  "/conversations/:id/attachments",
  chatUpload.array("files", 3),
  sendMessageWithAttachmentsController
);
router.delete(
  "/conversations/:id",
  validate(markConversationReadSchema),
  deleteConversationController
);
router.patch(
  "/conversations/:id/read",
  validate(markConversationReadSchema),
  markConversationReadController
);
router.post(
  "/messages/:messageId/report",
  validate(reportMessageSchema),
  reportMessageController
);

export default router;

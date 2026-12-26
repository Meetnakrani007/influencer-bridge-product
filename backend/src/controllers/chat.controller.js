import fs from "node:fs";
import path from "node:path";
import { HTTP_STATUS } from "../constants/httpStatus.js";
import * as chatService from "../services/chat.service.js";

export async function listConversationsController(req, res, next) {
  try {
    const data = await chatService.listConversations(req.user.userId, req.query);
    res.status(HTTP_STATUS.OK).json({
      success: true,
      data,
    });
  } catch (err) {
    next(err);
  }
}

export async function getConversationMessagesController(req, res, next) {
  try {
    const data = await chatService.getConversationMessages(
      req.params.id,
      req.user.userId,
      req.query
    );
    res.status(HTTP_STATUS.OK).json({
      success: true,
      data,
    });
  } catch (err) {
    next(err);
  }
}

export async function sendMessageController(req, res, next) {
  try {
    const data = await chatService.sendMessage(
      req.params.id,
      req.user.userId,
      req.body.content
    );
    res.status(HTTP_STATUS.CREATED).json({
      success: true,
      data,
    });
  } catch (err) {
    next(err);
  }
}

export async function sendMessageWithAttachmentsController(req, res, next) {
  const files = Array.isArray(req.files) ? req.files : [];
  try {
    const convId = String(req.params.id || "");
    if (!/^[0-9a-fA-F]{24}$/.test(convId)) {
      throw Object.assign(new Error("Invalid conversation ID"), { statusCode: 400 });
    }

    const content = String(req.body?.content || "").trim().slice(0, 1500);
    const attachments = files.map((file) => ({
      url: `/uploads/chat/${file.filename}`,
      originalName: String(file.originalname || "attachment").slice(0, 200),
      mimeType: file.mimetype,
      size: file.size,
    }));

    const data = await chatService.sendMessage(
      convId,
      req.user.userId,
      content,
      attachments
    );
    res.status(HTTP_STATUS.CREATED).json({
      success: true,
      data,
    });
  } catch (err) {
    // Clean up uploaded files if message send failed (e.g., blocked by moderation or cooldown)
    for (const file of files) {
      fs.unlink(path.resolve(file.path), () => {});
    }
    next(err);
  }
}

export async function markConversationReadController(req, res, next) {
  try {
    const data = await chatService.markConversationRead(
      req.params.id,
      req.user.userId
    );
    res.status(HTTP_STATUS.OK).json({
      success: true,
      data,
    });
  } catch (err) {
    next(err);
  }
}

export async function reportMessageController(req, res, next) {
  try {
    const data = await chatService.reportMessage(
      req.params.messageId,
      req.user.userId,
      req.body.reason
    );
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: "Message reported for moderation review",
      data,
    });
  } catch (err) {
    next(err);
  }
}

export async function deleteConversationController(req, res, next) {
  try {
    const data = await chatService.deleteConversationForUser(
      req.params.id,
      req.user.userId
    );
    res.status(HTTP_STATUS.OK).json({
      success: true,
      message: "Chat removed from your inbox.",
      data,
    });
  } catch (err) {
    next(err);
  }
}

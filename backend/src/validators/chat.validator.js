import { z } from "zod";

const objectIdString = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid ObjectId");

export const listConversationsQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  }),
});

export const conversationMessagesQuerySchema = z.object({
  params: z.object({
    id: objectIdString,
  }),
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  }),
});

export const sendMessageSchema = z.object({
  params: z.object({
    id: objectIdString,
  }),
  body: z.object({
    content: z
      .string()
      .trim()
      .min(1, "Message content cannot be empty")
      .max(1500, "Message cannot exceed 1500 characters"),
  }),
});

export const markConversationReadSchema = z.object({
  params: z.object({
    id: objectIdString,
  }),
});

export const reportMessageSchema = z.object({
  params: z.object({
    messageId: objectIdString,
  }),
  body: z.object({
    reason: z
      .string()
      .trim()
      .min(3, "Report reason must be at least 3 characters")
      .max(500),
  }),
});

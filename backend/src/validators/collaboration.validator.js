import { z } from "zod";
import {
  COLLAB_STATUSES,
  USER_PRIVATE_STATUSES,
} from "../models/CollaborationRequest.model.js";

const objectIdString = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid ObjectId");

export const toggleSavedParamSchema = z.object({
  params: z.object({
    influencerId: objectIdString,
  }),
});

export const paginationQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  }),
});

export const createCollaborationRequestSchema = z.object({
  body: z.object({
    influencerId: objectIdString,
    title: z
      .string()
      .trim()
      .min(3, "Title must be at least 3 characters")
      .max(200),
    campaignBrief: z
      .string()
      .trim()
      .min(10, "Campaign brief must be at least 10 characters")
      .max(1500),
    promotionMode: z.enum(["PHYSICAL_VISIT", "ONLINE"]),
    budgetINR: z.coerce.number().min(0).optional().nullable(),
    targetDate: z.coerce
      .date()
      .refine(
        (d) => d.getUTCFullYear() >= 2020 && d.getUTCFullYear() <= 2099,
        "Target date must use a valid 4-digit year (2020-2099)"
      )
      .optional()
      .nullable(),
    expectedTime: z
      .string()
      .trim()
      .max(30, "Expected time is too long")
      .optional()
      .default(""),
    eventLocation: z
      .string()
      .trim()
      .max(200, "Location cannot exceed 200 characters")
      .optional()
      .default(""),
  }),
});

export const listCollaborationRequestsQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    status: z.enum(COLLAB_STATUSES).optional(),
    privateStatus: z.enum(USER_PRIVATE_STATUSES).optional(),
  }),
});

export const collaborationRequestIdParamSchema = z.object({
  params: z.object({
    id: objectIdString,
  }),
});

export const updateCollaborationStatusSchema = z.object({
  params: z.object({
    id: objectIdString,
  }),
  body: z.object({
    status: z.enum(COLLAB_STATUSES),
    note: z.string().trim().max(500).optional(),
  }),
});

export const updatePrivateStatusSchema = z.object({
  params: z.object({
    id: objectIdString,
  }),
  body: z.object({
    userPrivateStatus: z.enum(USER_PRIVATE_STATUSES).nullable(),
    userPrivateNote: z.string().trim().max(500).optional(),
  }),
});

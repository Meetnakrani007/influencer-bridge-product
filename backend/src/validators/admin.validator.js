import { z } from "zod";
import { influencerProfileBodySchema } from "./influencer.validator.js";

const booleanQueryParam = z
  .enum(["true", "false"])
  .optional()
  .transform((val) => (val === undefined ? undefined : val === "true"));

export const adminListInfluencersQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    isVerified: booleanQueryParam,
    isActive: booleanQueryParam,
    city: z.string().trim().toLowerCase().min(1).optional(),
    embeddingStatus: z.enum(["PENDING", "READY", "FAILED"]).optional(),
  }),
});

export const adminUpdateInfluencerStatusSchema = z.object({
  params: z.object({
    id: z.string().trim().regex(/^[0-9a-fA-F]{24}$/, "Invalid influencer id"),
  }),
  body: z
    .object({
      isVerified: z.boolean().optional(),
      isActive: z.boolean().optional(),
    })
    .refine(
      (data) => data.isVerified !== undefined || data.isActive !== undefined,
      {
        message: "At least one of isVerified or isActive must be provided",
      }
    ),
});

export const purgeMessageParamSchema = z.object({
  params: z.object({
    messageId: z
      .string()
      .trim()
      .regex(/^[0-9a-fA-F]{24}$/, "Invalid messageId"),
  }),
});

export const adminCreateInfluencerSchema = z.object({
  body: influencerProfileBodySchema.extend({
    email: z.string().trim().toLowerCase().email("Invalid email address"),
    phone: z
      .string()
      .trim()
      .min(8, "Phone number must be at least 8 characters")
      .max(20, "Phone number cannot exceed 20 characters"),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .optional(),
    isVerified: z.boolean().default(true),
    isActive: z.boolean().default(true),
  }),
});

export const adminReindexQuerySchema = z.object({
  query: z.object({
    force: booleanQueryParam,
  }),
});

export const adminDashboardOverviewQuerySchema = z.object({
  query: z.object({
    month: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}$/, "month must be YYYY-MM")
      .optional(),
  }),
});

export const adminDashboardCreatorsQuerySchema = z.object({
  query: z.object({
    month: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}$/, "month must be YYYY-MM")
      .optional(),
    status: z.enum(["active", "expired", "pending_payment"]).optional(),
    flaggedOnly: booleanQueryParam,
    priceReviewOnly: booleanQueryParam,
    search: z.string().trim().max(120).optional(),
    sortBy: z
      .enum([
        "successScore",
        "effectiveDeals",
        "reviewsCount",
        "approachesCount",
        "avgRating",
      ])
      .default("successScore"),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
});

export const adminInfluencerLogParamSchema = z.object({
  params: z.object({
    influencerId: z
      .string()
      .trim()
      .regex(/^[0-9a-fA-F]{24}$/, "Invalid influencerId"),
  }),
});

export const adminLogsRecomputeSchema = z.object({
  body: z
    .object({
      month: z
        .string()
        .trim()
        .regex(/^\d{4}-\d{2}$/, "month must be YYYY-MM")
        .optional(),
    })
    .optional()
    .default({}),
});

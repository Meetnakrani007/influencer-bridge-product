import { z } from "zod";

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid ObjectId");

const deliverableTypeEnum = z.enum([
  "reel",
  "story",
  "post",
  "youtube",
  "package",
  "other",
]);

const dealStatusEnum = z.enum(["completed", "cancelled"]);

export const createDealLogSchema = z.object({
  body: z.object({
    brandOrClientName: z
      .string()
      .trim()
      .min(1, "brandOrClientName is required")
      .max(120),
    dealAmount: z.coerce
      .number()
      .finite()
      .min(0, "dealAmount must be >= 0"),
    deliverableType: deliverableTypeEnum.optional().default("reel"),
    completedAt: z.string().trim().optional(),
    status: dealStatusEnum.optional().default("completed"),
  }),
});

export const listDealLogsQuerySchema = z.object({
  query: z.object({
    month: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}$/, "month must be YYYY-MM")
      .optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  }),
});

export const updateDealLogSchema = z.object({
  params: z.object({
    dealId: objectIdSchema,
  }),
  body: z.object({
    brandOrClientName: z.string().trim().min(1).max(120).optional(),
    dealAmount: z.coerce.number().finite().min(0).optional(),
    deliverableType: deliverableTypeEnum.optional(),
    completedAt: z.string().trim().optional(),
    status: dealStatusEnum.optional(),
  }),
});

export const dealIdParamSchema = z.object({
  params: z.object({
    dealId: objectIdSchema,
  }),
});

export const insightsSummaryQuerySchema = z.object({
  query: z.object({
    month: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}$/, "month must be YYYY-MM")
      .optional(),
  }),
});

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

const dealStatusEnum = z.enum(["note", "completed", "cancelled"]);

const optionalAmountSchema = z.preprocess(
  (val) => {
    if (val === "" || val === null || val === undefined) return 0;
    return val;
  },
  z.coerce.number().finite().min(0, "dealAmount must be >= 0").default(0)
);

export const createDealLogSchema = z.object({
  body: z.object({
    brandOrClientName: z
      .string()
      .trim()
      .min(1, "Brand / Deal title is required")
      .max(120),
    notes: z.string().trim().max(2000).optional().default(""),
    dealAmount: optionalAmountSchema,
    deliverableType: deliverableTypeEnum.optional().default("other"),
    completedAt: z.string().trim().optional(),
    status: dealStatusEnum.optional().default("note"),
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
    notes: z.string().trim().max(2000).optional(),
    dealAmount: z.preprocess(
      (val) => (val === "" || val === null ? 0 : val),
      z.coerce.number().finite().min(0).optional()
    ),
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

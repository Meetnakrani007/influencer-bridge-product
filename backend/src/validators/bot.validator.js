import { z } from "zod";

export const botQuerySchema = z.object({
  body: z.object({
    query: z
      .string()
      .trim()
      .min(2, "Query must be at least 2 characters")
      .max(600, "Query cannot exceed 600 characters"),
    topK: z.coerce.number().int().min(1).max(15).optional().default(5),
    monthKey: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}$/, "monthKey must be YYYY-MM")
      .optional(),
  }),
});

export const botReindexSchema = z.object({
  body: z
    .object({
      monthKey: z
        .string()
        .trim()
        .regex(/^\d{4}-\d{2}$/, "monthKey must be YYYY-MM")
        .optional(),
    })
    .optional()
    .default({}),
});

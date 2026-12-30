import { z } from "zod";

export const botQuerySchema = z.object({
  body: z.object({
    query: z
      .string()
      .trim()
      .min(1, "Query cannot be empty")
      .max(600, "Query cannot exceed 600 characters"),
    topK: z.coerce.number().int().min(1).max(30).optional().default(5),
    monthKey: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}$/, "monthKey must be YYYY-MM")
      .optional(),
    history: z
      .array(
        z.object({
          role: z.enum(["user", "assistant"]),
          content: z.string().trim().max(1500),
        })
      )
      .max(12)
      .optional()
      .default([]),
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

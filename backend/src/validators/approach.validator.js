import { z } from "zod";

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid ObjectId");

export const createApproachSchema = z.object({
  body: z.object({
    influencerId: objectIdSchema,
    monthKey: z
      .string()
      .trim()
      .regex(/^\d{4}-\d{2}$/, "monthKey must be YYYY-MM")
      .optional(),
  }),
});

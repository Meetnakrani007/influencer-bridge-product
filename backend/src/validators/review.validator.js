import { z } from "zod";

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid ObjectId");

export const createReviewSchema = z.object({
  body: z
    .object({
      influencerId: objectIdSchema,
      rating: z.coerce
        .number()
        .int("Rating must be an integer between 1 and 5")
        .min(1)
        .max(5),
      comment: z.string().trim().max(1000).optional(),
      description: z.string().trim().max(1000).optional(),
      dealCompleted: z.boolean().optional(),
      monthKey: z
        .string()
        .trim()
        .regex(/^\d{4}-\d{2}$/, "monthKey must be YYYY-MM")
        .optional(),
    })
    .refine(
      (data) => Boolean((data.comment || data.description || "").trim()),
      {
        message: "Review description is required",
        path: ["comment"],
      }
    ),
});

export const listInfluencerReviewsSchema = z.object({
  params: z.object({
    influencerId: objectIdSchema,
  }),
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(10),
  }),
});

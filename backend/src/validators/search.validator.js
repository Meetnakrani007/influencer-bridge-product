import { z } from "zod";

const booleanQueryParam = z
  .enum(["true", "false"])
  .optional()
  .transform((val) => (val === undefined ? undefined : val === "true"));

export const filterSearchSchema = z.object({
  query: z.object({
    q: z.string().trim().min(1).max(200).optional(),
    city: z.string().trim().toLowerCase().min(1).optional(),
    niche: z.string().trim().toLowerCase().min(1).optional(),
    promotionMode: z.enum(["PHYSICAL_VISIT", "ONLINE"]).optional(),
    minFollowers: z.coerce.number().int().min(0).optional(),
    maxFollowers: z.coerce.number().int().min(0).optional(),
    maxPriceINR: z.coerce.number().min(0).optional(),
    verifiedOnly: booleanQueryParam,
    fastRespondersOnly: booleanQueryParam,
    sortBy: z
      .enum(["followers_desc", "price_asc", "fastest_response", "newest"])
      .default("followers_desc"),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  }),
});

export const chatSearchSchema = z.object({
  body: z.object({
    query: z
      .string()
      .trim()
      .min(2, "Search query must be at least 2 characters")
      .max(400, "Search query cannot exceed 400 characters"),
    filters: z
      .object({
        city: z.string().trim().toLowerCase().min(1).optional(),
        promotionMode: z.enum(["PHYSICAL_VISIT", "ONLINE"]).optional(),
        minFollowers: z.coerce.number().int().min(0).optional(),
        maxPriceINR: z.coerce.number().min(0).optional(),
        verifiedOnly: z.boolean().optional(),
      })
      .optional()
      .default({}),
    limit: z.coerce.number().int().min(1).max(20).default(10),
  }),
});

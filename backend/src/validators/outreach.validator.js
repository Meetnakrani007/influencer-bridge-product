import { z } from "zod";

export const logOutreachSchema = z.object({
  body: z.object({
    influencerId: z
      .string()
      .trim()
      .regex(/^[0-9a-fA-F]{24}$/, "Invalid influencerId ObjectId"),
    channel: z.enum([
      "WHATSAPP",
      "PHONE",
      "EMAIL",
      "INSTAGRAM_DM",
      "MANAGER",
      "INQUIRY",
    ]),
    searchQuery: z.string().trim().max(500).optional(),
    message: z.string().trim().max(1000).optional(),
  }),
});

import { z } from "zod";

export const verifyRenewalSchema = z.object({
  body: z.object({
    orderId: z.string().trim().min(1, "orderId is required"),
    paymentId: z.string().trim().min(1, "paymentId is required"),
    signature: z.string().trim().optional().default(""),
  }),
});

export const updateGlobalPricingSchema = z.object({
  body: z.object({
    defaultInfluencerMonthlyPrice: z.coerce
      .number()
      .finite()
      .min(1, "Price must be at least ₹1"),
  }),
});

export const updateCustomPriceSchema = z.object({
  params: z.object({
    id: z.string().trim().regex(/^[a-fA-F0-9]{24}$/, "Invalid influencer ID"),
  }),
  body: z.object({
    nextCycleAmount: z.preprocess(
      (val) => (val === "" || val === undefined ? null : val),
      z
        .union([
          z.coerce
            .number()
            .finite()
            .min(1, "nextCycleAmount must be at least 1"),
          z.null(),
        ])
        .optional()
        .default(null)
    ),
    reason: z.string().trim().max(500).optional().default(""),
    resetAfterPayment: z.boolean().optional().default(false),
  }),
});

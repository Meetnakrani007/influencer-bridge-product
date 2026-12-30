import { z } from "zod";

export const verifyRenewalSchema = z.object({
  body: z
    .object({
      razorpay_order_id: z.string().trim().optional(),
      razorpay_payment_id: z.string().trim().optional(),
      razorpay_signature: z.string().trim().optional(),
      orderId: z.string().trim().optional(),
      paymentId: z.string().trim().optional(),
      signature: z.string().trim().optional(),
    })
    .superRefine((data, ctx) => {
      const orderId = data.razorpay_order_id || data.orderId || "";
      const paymentId = data.razorpay_payment_id || data.paymentId || "";
      if (!orderId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "razorpay_order_id (or orderId) is required",
          path: ["razorpay_order_id"],
        });
      }
      if (!paymentId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: "razorpay_payment_id (or paymentId) is required",
          path: ["razorpay_payment_id"],
        });
      }
    })
    .transform((data) => ({
      orderId: (data.razorpay_order_id || data.orderId || "").trim(),
      paymentId: (data.razorpay_payment_id || data.paymentId || "").trim(),
      signature: (data.razorpay_signature || data.signature || "").trim(),
    })),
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

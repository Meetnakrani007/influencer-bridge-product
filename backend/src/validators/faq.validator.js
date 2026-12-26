import { z } from "zod";
import { FAQ_CATEGORIES } from "../models/Faq.model.js";

const objectIdString = z
  .string()
  .trim()
  .regex(/^[0-9a-fA-F]{24}$/, "Invalid FAQ id");

export const listFaqsQuerySchema = z.object({
  query: z.object({
    category: z.enum(FAQ_CATEGORIES).optional(),
  }),
});

export const createFaqSchema = z.object({
  body: z.object({
    category: z.enum(FAQ_CATEGORIES),
    question: z.string().trim().min(5).max(300),
    answer: z.string().trim().min(10).max(2000),
    displayOrder: z.coerce.number().int().min(0).default(0),
    isActive: z.boolean().default(true),
  }),
});

export const updateFaqSchema = z.object({
  params: z.object({
    id: objectIdString,
  }),
  body: z
    .object({
      category: z.enum(FAQ_CATEGORIES).optional(),
      question: z.string().trim().min(5).max(300).optional(),
      answer: z.string().trim().min(10).max(2000).optional(),
      displayOrder: z.coerce.number().int().min(0).optional(),
      isActive: z.boolean().optional(),
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: "At least one field must be provided",
    }),
});

export const faqIdParamSchema = z.object({
  params: z.object({
    id: objectIdString,
  }),
});

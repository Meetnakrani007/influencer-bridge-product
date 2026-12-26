import { z } from "zod";

const optionalContactString = z
  .string()
  .trim()
  .optional()
  .nullable()
  .transform((val) => (val && val.length > 0 ? val : null));

export const contactSchema = z
  .object({
    whatsappNumber: optionalContactString,
    phoneNumber: optionalContactString,
    businessEmail: z
      .string()
      .trim()
      .email("Invalid business email")
      .optional()
      .nullable()
      .or(z.literal("").transform(() => null)),
    instagramDmUrl: optionalContactString,
    managerContact: optionalContactString,
  })
  .refine(
    (c) =>
      Boolean(
        c.whatsappNumber ||
          c.phoneNumber ||
          c.businessEmail ||
          c.instagramDmUrl ||
          c.managerContact
      ),
    {
      message:
        "At least one contact method (whatsappNumber, phoneNumber, businessEmail, instagramDmUrl, or managerContact) is required",
    }
  );

export const platformSchema = z.object({
  name: z.enum(["instagram", "youtube", "facebook", "linkedin"]),
  handle: z.string().trim().min(1, "Platform handle is required"),
  followers: z.coerce.number().int().min(0, "Followers cannot be negative"),
  profileUrl: z
    .string()
    .trim()
    .url("Invalid profile URL")
    .optional()
    .nullable(),
});

export const locationSchema = z.object({
  city: z.string().trim().toLowerCase().min(1, "City is required"),
  state: z.string().trim().toLowerCase().min(1, "State is required"),
  serviceableCities: z
    .array(z.string().trim().toLowerCase().min(1))
    .default([]),
});

export const influencerProfileBodySchema = z.object({
  displayName: z.string().trim().min(2, "Display name must be at least 2 characters"),
  bio: z
    .string()
    .trim()
    .min(10, "Bio must be at least 10 characters")
    .max(1000, "Bio cannot exceed 1000 characters"),
  niches: z
    .array(z.string().trim().toLowerCase().min(1))
    .min(1, "At least one niche is required"),
  platforms: z
    .array(platformSchema)
    .min(1, "At least one social platform is required"),
  location: locationSchema,
  promotionModes: z
    .array(z.enum(["PHYSICAL_VISIT", "ONLINE"]))
    .min(1, "At least one promotion mode is required"),
  startingPriceINR: z.coerce.number().min(0).default(0),
  contact: contactSchema,
  avatarUrl: z
    .string()
    .trim()
    .refine(
      (val) => {
        if (!val) return true;
        if (/^https?:\/\/.+/i.test(val)) return val.length <= 2048;
        if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(val)) {
          return val.length <= 700_000;
        }
        return false;
      },
      {
        message:
          "Avatar must be a valid http(s) URL or a compressed PNG/JPEG/WebP image under 500KB",
      }
    )
    .optional()
    .nullable()
    .transform((val) => (val && val.length > 0 ? val : null)),
  chatSettings: z
    .object({
      mode: z.enum(["INSTANT", "AFTER_ACCEPT"]),
    })
    .optional(),
});

export const updateInfluencerProfileSchema = z.object({
  body: influencerProfileBodySchema
    .partial()
    .refine((data) => Object.keys(data).length > 0, {
      message: "At least one field must be provided for update",
    }),
});

const booleanQueryParam = z
  .enum(["true", "false"])
  .optional()
  .transform((val) => (val === undefined ? undefined : val === "true"));

export const browseInfluencersQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
    sortBy: z
      .enum(["followers_desc", "newest", "price_asc"])
      .default("followers_desc"),
    city: z.string().trim().toLowerCase().min(1).optional(),
    niche: z.string().trim().toLowerCase().min(1).optional(),
    promotionMode: z.enum(["PHYSICAL_VISIT", "ONLINE"]).optional(),
    verifiedOnly: booleanQueryParam,
  }),
});

export const influencerIdParamSchema = z.object({
  params: z.object({
    id: z.string().trim().regex(/^[0-9a-fA-F]{24}$/, "Invalid influencer id"),
  }),
});

export const myLeadsQuerySchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(50).default(20),
  }),
});

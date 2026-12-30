import { z } from "zod";
import { influencerProfileBodySchema } from "./influencer.validator.js";

const phoneField = z
  .string()
  .trim()
  .min(8, "Phone number must be at least 8 digits")
  .max(20, "Phone number is too long");

const passwordField = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password is too long");

export const registerBusinessSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, "Name must be at least 2 characters"),
    email: z.string().trim().toLowerCase().email("Invalid email address"),
    phone: phoneField,
    password: passwordField,
    emailVerificationToken: z.string().trim().optional(),
  }),
});

export const initiateInfluencerRegistrationSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, "Name must be at least 2 characters"),
    email: z.string().trim().toLowerCase().email("Invalid email address"),
    phone: phoneField,
    password: passwordField,
    profile: influencerProfileBodySchema,
  }),
});

export const completeInfluencerRegistrationSchema = z.object({
  body: z.object({
    razorpayOrderId: z.string().trim().min(1, "razorpayOrderId is required"),
    razorpayPaymentId: z
      .string()
      .trim()
      .min(1, "razorpayPaymentId is required"),
    razorpaySignature: z
      .string()
      .trim()
      .min(1, "razorpaySignature is required"),
  }),
});

const avatarUrlField = z
  .string()
  .trim()
  .refine(
    (val) => {
      if (!val) return true;
      if (/^https?:\/\/.+/i.test(val)) return val.length <= 2048;
      if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(val)) {
        return val.length <= 700_000; // ~500KB decoded image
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
  .transform((val) => (val && val.length > 0 ? val : null));

export const loginSchema = z.object({
  body: z.object({
    email: z.string().trim().toLowerCase().email("Invalid email address"),
    password: z.string().min(1, "Password is required"),
  }),
});

export const updateMeSchema = z.object({
  body: z
    .object({
      name: z
        .string()
        .trim()
        .min(2, "Name must be at least 2 characters")
        .max(100, "Name is too long")
        .optional(),
      phone: phoneField.optional(),
      avatarUrl: avatarUrlField,
    })
    .refine((data) => Object.keys(data).length > 0, {
      message: "At least one field must be provided for update",
    }),
});

export const sendRegisterOtpSchema = z.object({
  body: z.object({
    email: z.string().trim().toLowerCase().email("Invalid email address"),
  }),
});

export const verifyRegisterOtpSchema = z.object({
  body: z.object({
    email: z.string().trim().toLowerCase().email("Invalid email address"),
    otp: z
      .string()
      .trim()
      .regex(/^\d{6}$/, "OTP must be a 6-digit code"),
  }),
});

export const verifyLogin2FASchema = z.object({
  body: z.object({
    twoFactorToken: z.string().trim().min(1, "2FA session token is required"),
    code: z.string().trim().min(6, "Verification code is required").max(20),
    isBackupCode: z.boolean().optional().default(false),
  }),
});

export const verifySetup2FASchema = z.object({
  body: z.object({
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/, "Authenticator code must be 6 digits"),
  }),
});

export const disable2FASchema = z.object({
  body: z.object({
    password: z.string().min(1, "Current password is required"),
    code: z.string().trim().min(6, "Verification code is required").max(20),
    isBackupCode: z.boolean().optional().default(false),
  }),
});

export const recover2FASendOtpSchema = z.object({
  body: z.object({
    twoFactorToken: z.string().trim().min(1, "2FA session token is required"),
  }),
});

export const recover2FAVerifyOtpSchema = z.object({
  body: z.object({
    twoFactorToken: z.string().trim().min(1, "2FA session token is required"),
    otp: z
      .string()
      .trim()
      .regex(/^\d{6}$/, "Recovery OTP must be 6 digits"),
  }),
});

export const forgotPasswordSchema = z.object({
  body: z.object({
    email: z.string().trim().toLowerCase().email("Invalid email address"),
  }),
});

export const resetPasswordSchema = z.object({
  body: z.object({
    email: z.string().trim().toLowerCase().email("Invalid email address"),
    otp: z
      .string()
      .trim()
      .regex(/^\d{6}$/, "Reset OTP must be 6 digits"),
    newPassword: passwordField,
  }),
});

export const changePasswordSchema = z.object({
  body: z.object({
    currentPassword: z.string().min(1, "Current password is required"),
    newPassword: passwordField,
  }),
});

export const registerLinkSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2, "Name must be at least 2 characters"),
    email: z.string().trim().toLowerCase().email("Invalid email address"),
    phone: phoneField.optional(),
    password: passwordField,
    role: z.enum(["business", "influencer"]).optional().default("business"),
  }),
});

export const verifyEmailQuerySchema = z.object({
  query: z.object({
    token: z.string().trim().min(1, "Verification token is required"),
  }),
});

export const verifyEmailBodySchema = z.object({
  body: z.object({
    token: z.string().trim().min(1, "Verification token is required"),
  }),
});

export const resendVerificationSchema = z.object({
  body: z.object({
    email: z.string().trim().toLowerCase().email("Invalid email address"),
  }),
});

export const googleAuthSchema = z.object({
  body: z.object({
    idToken: z.string().trim().min(1, "Google idToken is required"),
    role: z.enum(["business", "influencer"]).optional().default("business"),
    testGoogleProfile: z
      .object({
        googleId: z.string().trim().min(1),
        email: z.string().trim().toLowerCase().email(),
        name: z.string().trim().min(1).optional(),
        picture: z.string().trim().url().optional().nullable(),
      })
      .optional(),
  }),
});

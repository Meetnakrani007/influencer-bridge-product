import bcrypt from "bcryptjs";
import { env } from "../config/env.js";
import { connectDB, disconnectDB, isPlaceholderMongoUri } from "../config/db.js";
import { ROLES } from "../constants/roles.js";
import Faq from "../models/Faq.model.js";
import User from "../models/User.model.js";

const WEAK_DEFAULT_PASSWORDS = new Set([
  "Admin@12345",
  "admin123",
  "password",
  "12345678",
  "changeme",
]);

const DEFAULT_FAQS = [
  {
    category: "FOR_USERS",
    question: "How do I find and contact influencers on the platform?",
    answer:
      "You can browse all active creators on the public directory or filter by city, niche, budget, and promotion mode. You can also send a formal Collaboration Request or use their shared direct contact options (WhatsApp, email, call, or Instagram DM).",
    displayOrder: 1,
  },
  {
    category: "FOR_USERS",
    question: "What does the 'Typically responds within...' badge mean?",
    answer:
      "We automatically measure how quickly a creator first responds to incoming collaboration requests and display a rolling average badge so businesses can gauge responsiveness.",
    displayOrder: 2,
  },
  {
    category: "FOR_USERS",
    question: "Can I bookmark influencers to review later?",
    answer:
      "Yes! Logged-in users can save any creator profile to their Saved list from Explore or any creator profile page.",
    displayOrder: 3,
  },
  {
    category: "FOR_INFLUENCERS",
    question: "How does chat unlock work for influencers?",
    answer:
      "Creators can choose between 'AFTER_ACCEPT' (default, chat opens after you accept or start discussion) or 'INSTANT' (allowing businesses to message right after submitting a brief) in their profile settings.",
    displayOrder: 4,
  },
  {
    category: "FOR_INFLUENCERS",
    question: "Can I update my bio, pricing, or serviceable cities later?",
    answer:
      "Yes. You can update your profile details, social platforms, contact channels, and chat mode anytime from your dashboard.",
    displayOrder: 5,
  },
  {
    category: "PAYMENTS_999",
    question: "Why is there a ₹999 onboarding fee for influencers?",
    answer:
      "The one-time ₹999 onboarding fee keeps our creator directory spam-free and ensures only serious, auto-verified creators are listed for local businesses.",
    displayOrder: 6,
  },
  {
    category: "PAYMENTS_999",
    question: "When is my influencer profile created during ₹999 registration?",
    answer:
      "We follow strict pay-first onboarding: your account and public verified profile are created only after Razorpay payment signature or webhook verification succeeds.",
    displayOrder: 7,
  },
  {
    category: "CHAT_SAFETY",
    question: "Why was my chat message blocked before sending?",
    answer:
      "All platform chats are strictly for professional business collaborations. Automated moderation blocks abusive, profane, threatening, or scam/spam messages before they are saved and logs a strike.",
    displayOrder: 8,
  },
  {
    category: "CHAT_SAFETY",
    question: "Why is there a 24-hour cooldown between follow-up messages?",
    answer:
      "To protect creators from spam, a business user cannot send consecutive messages while waiting for a creator's reply. You may send one polite follow-up after 24 hours.",
    displayOrder: 9,
  },
  {
    category: "CHAT_SAFETY",
    question: "What happens when a harmful message is reported?",
    answer:
      "Reported messages confirmed by moderation are permanently deleted from the database, replaced in previews with '[Message removed by moderation]', and the sender receives a strike (3 strikes suspend chat access).",
    displayOrder: 10,
  },
];

async function seedProd() {
  if (isPlaceholderMongoUri()) {
    console.error("[seed:prod] MONGODB_URI is still a placeholder. Aborting.");
    process.exit(1);
  }

  const adminEmail = env.ADMIN_EMAIL.toLowerCase().trim();
  const adminPassword = String(env.ADMIN_PASSWORD || "");

  if (
    env.NODE_ENV === "production" &&
    (adminPassword.length < 10 || WEAK_DEFAULT_PASSWORDS.has(adminPassword))
  ) {
    console.error(
      "[seed:prod] Refusing to run in production with a weak or default ADMIN_PASSWORD (must be >= 10 chars and non-default)."
    );
    process.exit(1);
  }

  await connectDB();

  // 1. Idempotent Admin account (zero fake/dummy creators seeded)
  const existingAdmin = await User.findOne({ email: adminEmail }).lean();
  if (existingAdmin) {
    console.log(`[seed:prod] Admin already exists: ${existingAdmin.email}`);
  } else {
    const passwordHash = await bcrypt.hash(adminPassword, 12);
    await User.create({
      name: "Platform Admin",
      email: adminEmail,
      phone: "+919000000000",
      passwordHash,
      role: ROLES.ADMIN,
      isActive: true,
      isEmailVerified: true,
    });
    console.log(`[seed:prod] Created ADMIN account: ${adminEmail}`);
  }

  // 2. Seed platform FAQs ONLY if none exist yet
  const faqCount = await Faq.countDocuments();
  if (faqCount === 0) {
    await Faq.insertMany(DEFAULT_FAQS);
    console.log(`[seed:prod] Seeded ${DEFAULT_FAQS.length} default FAQs.`);
  } else {
    console.log(`[seed:prod] FAQs already present (${faqCount}), skipping.`);
  }

  await disconnectDB();
}

seedProd().catch(async (err) => {
  console.error("[seed:prod] Failed:", err);
  await disconnectDB();
  process.exit(1);
});

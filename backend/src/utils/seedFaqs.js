import { connectDB, disconnectDB, isPlaceholderMongoUri } from "../config/db.js";
import Faq from "../models/Faq.model.js";

const DEFAULT_FAQS = [
  {
    category: "FOR_USERS",
    question: "How do I find and contact influencers on the platform?",
    answer:
      "You can browse all active creators on the public directory or use filters by city, niche, and promotion mode. You can also send a formal Collaboration Request or use their shared direct contact options (WhatsApp, email, or Instagram DM).",
    displayOrder: 1,
  },
  {
    category: "FOR_USERS",
    question: "What does the 'Typically responds within...' badge mean?",
    answer:
      "We automatically measure how quickly an influencer first responds to incoming collaboration requests and display a rolling average badge (e.g., within 2 hrs, 6 hrs, or 24 hrs) so businesses can gauge responsiveness.",
    displayOrder: 2,
  },
  {
    category: "FOR_USERS",
    question: "Can I bookmark influencers to review later?",
    answer:
      "Yes! Logged-in users can save any influencer profile to their Saved Influencers list and compare them before sending collaboration requests.",
    displayOrder: 3,
  },
  {
    category: "FOR_INFLUENCERS",
    question: "How does chat unlock work for influencers?",
    answer:
      "Influencers can choose between 'AFTER_ACCEPT' (default, where chat opens only after you accept or move a request to discussion) or 'INSTANT' (allowing businesses to message right after submitting a collaboration request) in their profile settings.",
    displayOrder: 4,
  },
  {
    category: "FOR_INFLUENCERS",
    question: "Can I update my bio, pricing, or serviceable cities later?",
    answer:
      "Yes. You can update your profile details, platforms, contact channels, and chat mode anytime from your dashboard. Updating your profile automatically queues a search index refresh.",
    displayOrder: 5,
  },
  {
    category: "PAYMENTS_999",
    question: "Why is there a ₹999 onboarding fee for influencers?",
    answer:
      "The one-time ₹999 onboarding fee keeps our creator directory spam-free and ensures only serious, verified-intent creators are listed for local businesses.",
    displayOrder: 6,
  },
  {
    category: "PAYMENTS_999",
    question: "When is my influencer profile created during ₹999 registration?",
    answer:
      "We follow strict pay-first onboarding: your account and public influencer profile are only created after Razorpay payment signature or webhook verification succeeds. Unpaid drafts expire automatically after 24 hours.",
    displayOrder: 7,
  },
  {
    category: "CHAT_SAFETY",
    question: "Why was my chat message blocked before sending?",
    answer:
      "All platform chats are strictly for professional business collaborations. Our zero-cost deterministic moderation blocks abusive, profane, threatening, or scam/spam messages before they are ever saved, and logs a moderation strike.",
    displayOrder: 8,
  },
  {
    category: "CHAT_SAFETY",
    question: "Why is there a 24-hour cooldown between follow-up messages?",
    answer:
      "To protect creators from spam, a business user cannot send consecutive messages while waiting for an influencer's reply. You may send one polite follow-up after 24 hours.",
    displayOrder: 9,
  },
  {
    category: "CHAT_SAFETY",
    question: "What happens when a harmful message is reported?",
    answer:
      "If a message is reported and confirmed by an admin moderator, it is permanently purged from the database, replaced in previews with '[Message removed by moderation]', and the offender receives a strike (3 strikes suspend chat access).",
    displayOrder: 10,
  },
];

async function seedFaqs() {
  if (isPlaceholderMongoUri()) {
    console.error("Cannot seed FAQs: MONGODB_URI is still a placeholder.");
    process.exit(1);
  }

  await connectDB();

  let inserted = 0;
  for (const item of DEFAULT_FAQS) {
    const res = await Faq.updateOne(
      { question: item.question },
      { $setOnInsert: item },
      { upsert: true }
    );
    if (res.upsertedCount > 0) inserted += 1;
  }

  console.log(`FAQ seed complete. Newly inserted: ${inserted}, total defaults: ${DEFAULT_FAQS.length}`);
  await disconnectDB();
}

seedFaqs().catch(async (err) => {
  console.error("seedFaqs failed:", err);
  await disconnectDB();
  process.exit(1);
});

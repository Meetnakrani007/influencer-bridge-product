import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import { ROLES } from "../constants/roles.js";
import InfluencerProfile from "../models/InfluencerProfile.model.js";
import PlatformConfig from "../models/PlatformConfig.model.js";
import SubscriptionTransaction from "../models/SubscriptionTransaction.model.js";
import User from "../models/User.model.js";

const TEST_PASSWORD = "Test@1234";
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

function buildSeedAccounts(now) {
  const daysFromNow = (d) => new Date(now.getTime() + d * DAY_MS);
  const hoursFromNow = (h) => new Date(now.getTime() + h * HOUR_MS);

  return [
    {
      name: "Admin Test",
      email: "admin.test@influencerbridge.dev",
      phone: "+919000000001",
      role: ROLES.ADMIN,
    },
    {
      name: "Business Test",
      email: "business.test@influencerbridge.dev",
      phone: "+919000000002",
      role: ROLES.BUSINESS,
    },
    {
      name: "Active Creator",
      email: "creator.active@influencerbridge.dev",
      phone: "+919000000003",
      role: ROLES.INFLUENCER,
      profile: {
        displayName: "Active Test Creator",
        bio: "Baseline active verified creator for monthly subscription testing.",
        niches: ["fashion", "lifestyle"],
        platforms: [
          { name: "instagram", handle: "active_test_creator", followers: 55000 },
        ],
        location: {
          city: "surat",
          state: "gujarat",
          serviceableCities: ["surat", "ahmedabad"],
        },
        promotionModes: ["PHYSICAL_VISIT", "ONLINE"],
        startingPriceINR: 5000,
        contact: { whatsappNumber: "+919000000003" },
        registrationSource: "PAID_999",
        isActive: true,
        isVerified: true,
        planType: "monthly",
        subscriptionStatus: "active",
        subscriptionStartedAt: daysFromNow(-10),
        subscriptionExpiresAt: daysFromNow(20),
        billingCycleNumber: 1,
        customPricing: {
          nextCycleAmount: null,
          reason: "",
          resetAfterPayment: false,
          updatedBy: null,
          updatedAt: null,
        },
        renewalNotifications: {
          cycleNumber: 1,
          sentCount: 0,
          sentStages: [],
          lastSentAt: null,
        },
      },
    },
    {
      name: "Expired Creator",
      email: "creator.expired@influencerbridge.dev",
      phone: "+919000000004",
      role: ROLES.INFLUENCER,
      profile: {
        displayName: "Expired Test Creator",
        bio: "Deactivated expired creator used to test 403 guard and ₹999 renewal.",
        niches: ["food", "travel"],
        platforms: [
          { name: "instagram", handle: "expired_test_creator", followers: 42000 },
        ],
        location: { city: "mumbai", state: "maharashtra", serviceableCities: ["mumbai"] },
        promotionModes: ["ONLINE"],
        startingPriceINR: 4000,
        contact: { businessEmail: "creator.expired@influencerbridge.dev" },
        registrationSource: "PAID_999",
        isActive: true,
        isVerified: false,
        planType: "monthly",
        subscriptionStatus: "expired",
        subscriptionStartedAt: daysFromNow(-32),
        subscriptionExpiresAt: daysFromNow(-2),
        billingCycleNumber: 1,
        customPricing: {
          nextCycleAmount: null,
          reason: "",
          resetAfterPayment: false,
          updatedBy: null,
          updatedAt: null,
        },
        renewalNotifications: {
          cycleNumber: 1,
          sentCount: 3,
          sentStages: ["7d_before", "3d_before", "expired"],
          lastSentAt: daysFromNow(-2),
        },
      },
    },
    {
      name: "Overdue Lazy Creator",
      email: "creator.overdue.lazy@influencerbridge.dev",
      phone: "+919000000005",
      role: ROLES.INFLUENCER,
      profile: {
        displayName: "Overdue Lazy Creator",
        bio: "Still marked active in DB though expired 1 hour ago (tests lazy + cron expiry).",
        niches: ["tech", "gadgets"],
        platforms: [
          { name: "youtube", handle: "overdue_lazy_creator", followers: 68000 },
        ],
        location: { city: "bengaluru", state: "karnataka", serviceableCities: ["bengaluru"] },
        promotionModes: ["ONLINE"],
        startingPriceINR: 6000,
        contact: { businessEmail: "creator.overdue.lazy@influencerbridge.dev" },
        registrationSource: "PAID_999",
        isActive: true,
        isVerified: true,
        planType: "monthly",
        subscriptionStatus: "active",
        subscriptionStartedAt: daysFromNow(-30),
        subscriptionExpiresAt: hoursFromNow(-1),
        billingCycleNumber: 1,
        customPricing: {
          nextCycleAmount: null,
          reason: "",
          resetAfterPayment: false,
          updatedBy: null,
          updatedAt: null,
        },
        renewalNotifications: {
          cycleNumber: 1,
          sentCount: 2,
          sentStages: ["7d_before", "3d_before"],
          lastSentAt: daysFromNow(-3),
        },
      },
    },
    {
      name: "Expiring 3d Creator",
      email: "creator.expiring3d@influencerbridge.dev",
      phone: "+919000000006",
      role: ROLES.INFLUENCER,
      profile: {
        displayName: "Expiring 3d Creator",
        bio: "Expires in 2 days with 0 reminders sent (triggers 3d_before stage).",
        niches: ["beauty", "skincare"],
        platforms: [
          { name: "instagram", handle: "expiring3d_creator", followers: 39000 },
        ],
        location: { city: "delhi", state: "delhi", serviceableCities: ["delhi", "noida"] },
        promotionModes: ["PHYSICAL_VISIT", "ONLINE"],
        startingPriceINR: 4500,
        contact: { whatsappNumber: "+919000000006" },
        registrationSource: "PAID_999",
        isActive: true,
        isVerified: true,
        planType: "monthly",
        subscriptionStatus: "active",
        subscriptionStartedAt: daysFromNow(-28),
        subscriptionExpiresAt: daysFromNow(2),
        billingCycleNumber: 1,
        customPricing: {
          nextCycleAmount: null,
          reason: "",
          resetAfterPayment: false,
          updatedBy: null,
          updatedAt: null,
        },
        renewalNotifications: {
          cycleNumber: 1,
          sentCount: 0,
          sentStages: [],
          lastSentAt: null,
        },
      },
    },
    {
      name: "Custom Price Creator",
      email: "creator.customprice@influencerbridge.dev",
      phone: "+919000000007",
      role: ROLES.INFLUENCER,
      profile: {
        displayName: "Custom Price Creator",
        bio: "Expired creator with custom ₹1499 next-cycle pricing override.",
        niches: ["jewelry", "bridal"],
        platforms: [
          { name: "instagram", handle: "customprice_creator", followers: 91000 },
        ],
        location: { city: "surat", state: "gujarat", serviceableCities: ["surat"] },
        promotionModes: ["PHYSICAL_VISIT"],
        startingPriceINR: 12000,
        contact: { whatsappNumber: "+919000000007" },
        registrationSource: "PAID_999",
        isActive: true,
        isVerified: false,
        planType: "monthly",
        subscriptionStatus: "expired",
        subscriptionStartedAt: daysFromNow(-31),
        subscriptionExpiresAt: daysFromNow(-1),
        billingCycleNumber: 1,
        customPricing: {
          nextCycleAmount: 1499,
          reason: "Featured category tier update",
          resetAfterPayment: false,
          updatedBy: null,
          updatedAt: now,
        },
        renewalNotifications: {
          cycleNumber: 1,
          sentCount: 1,
          sentStages: ["price_updated"],
          lastSentAt: daysFromNow(-2),
        },
      },
    },
    {
      name: "Max Notified Creator",
      email: "creator.maxnotified@influencerbridge.dev",
      phone: "+919000000008",
      role: ROLES.INFLUENCER,
      profile: {
        displayName: "Max Notified Creator",
        bio: "Already hit the 3-notification cap; cron MUST skip sending a 4th reminder.",
        niches: ["fitness", "health"],
        platforms: [
          { name: "instagram", handle: "maxnotified_creator", followers: 47000 },
        ],
        location: { city: "pune", state: "maharashtra", serviceableCities: ["pune"] },
        promotionModes: ["ONLINE"],
        startingPriceINR: 5500,
        contact: { phoneNumber: "+919000000008" },
        registrationSource: "PAID_999",
        isActive: true,
        isVerified: true,
        planType: "monthly",
        subscriptionStatus: "active",
        subscriptionStartedAt: daysFromNow(-29),
        subscriptionExpiresAt: daysFromNow(1),
        billingCycleNumber: 1,
        customPricing: {
          nextCycleAmount: null,
          reason: "",
          resetAfterPayment: false,
          updatedBy: null,
          updatedAt: null,
        },
        renewalNotifications: {
          cycleNumber: 1,
          sentCount: 3,
          sentStages: ["price_updated", "7d_before", "3d_before"],
          lastSentAt: daysFromNow(-1),
        },
      },
    },
  ];
}

async function seedSubscriptionTestUsers() {
  await connectDB();

  const now = new Date();
  const passwordHash = await bcrypt.hash(TEST_PASSWORD, 10);

  // Ensure singleton global pricing document exists at ₹999
  await PlatformConfig.findOneAndUpdate(
    { key: "global" },
    { $setOnInsert: { key: "global", defaultInfluencerMonthlyPrice: 999 } },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  );

  const accounts = buildSeedAccounts(now);
  const summaryRows = [];

  for (const acc of accounts) {
    const user = await User.findOneAndUpdate(
      { email: acc.email },
      {
        $set: {
          name: acc.name,
          phone: acc.phone,
          passwordHash,
          role: acc.role,
          isActive: true,
          isEmailVerified: true,
          isBanned: false,
          twoFactorEnabled: false,
        },
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    );

    let profileId = "-";
    let subStatus = "-";
    let verified = "-";

    if (acc.profile) {
      const computedMaxFollowers = Math.max(
        0,
        ...(acc.profile.platforms || []).map((p) => Number(p.followers || 0))
      );
      const profile = await InfluencerProfile.findOneAndUpdate(
        { userId: user._id },
        {
          $set: {
            userId: user._id,
            ...acc.profile,
            maxFollowers: computedMaxFollowers,
          },
        },
        { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
      );
      // Reset any leftover test transactions so repeated runs are idempotent
      await SubscriptionTransaction.deleteMany({
        influencerId: profile._id,
        gatewayOrderId: /^order_test_/,
      });
      profileId = String(profile._id);
      subStatus = profile.subscriptionStatus;
      verified = String(profile.isVerified);
    }

    summaryRows.push({
      email: acc.email,
      role: acc.role,
      userId: String(user._id),
      profileId,
      subStatus,
      verified,
      password: TEST_PASSWORD,
    });
  }

  console.log("\n=== Subscription Edge-Case Test Users Ready ===");
  console.table(summaryRows);
  console.log("Global default price: ₹999 | Shared password:", TEST_PASSWORD, "\n");
}

seedSubscriptionTestUsers()
  .catch((err) => {
    console.error("[Seed Sub Test] Failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect().catch(() => {});
  });

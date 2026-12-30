import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import { ROLES } from "../constants/roles.js";
import AdminInfluencerLog from "../models/AdminInfluencerLog.model.js";
import CollaborationRequest from "../models/CollaborationRequest.model.js";
import Conversation from "../models/Conversation.model.js";
import DealLog from "../models/DealLog.model.js";
import InfluencerProfile from "../models/InfluencerProfile.model.js";
import PlatformConfig from "../models/PlatformConfig.model.js";
import Review from "../models/Review.model.js";
import SubscriptionTransaction from "../models/SubscriptionTransaction.model.js";
import User from "../models/User.model.js";
import { syncMonthlyAdminLog } from "../services/adminLog.service.js";
import { recomputeInfluencerRatingStats } from "../services/review.service.js";
import { reindexAllVectorChunks } from "../services/vectorStore.service.js";
import { toMonthKey } from "../utils/monthKey.js";

const TEST_PASSWORD = "Test@1234";
const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

function buildSeedAccounts(now) {
  const daysFromNow = (d) => new Date(now.getTime() + d * DAY_MS);
  const hoursFromNow = (h) => new Date(now.getTime() + h * HOUR_MS);

  const defaultCustomPricing = {
    nextCycleAmount: null,
    reason: "",
    resetAfterPayment: false,
    updatedBy: null,
    updatedAt: null,
  };

  return [
    // Admin
    {
      key: "admin",
      name: "Admin Test",
      email: "admin.test@influencerbridge.dev",
      phone: "+919000000001",
      role: ROLES.ADMIN,
    },
    // Businesses (5)
    {
      key: "business",
      name: "Business Test",
      email: "business.test@influencerbridge.dev",
      phone: "+919000000002",
      role: ROLES.BUSINESS,
    },
    {
      key: "biz1",
      name: "Biz One Studio",
      email: "biz1.test@influencerbridge.dev",
      phone: "+919000000101",
      role: ROLES.BUSINESS,
    },
    {
      key: "biz2",
      name: "Biz Two Retail",
      email: "biz2.test@influencerbridge.dev",
      phone: "+919000000102",
      role: ROLES.BUSINESS,
    },
    {
      key: "biz3",
      name: "Biz Three Cafe",
      email: "biz3.test@influencerbridge.dev",
      phone: "+919000000103",
      role: ROLES.BUSINESS,
    },
    {
      key: "biz4",
      name: "Biz Four Brands",
      email: "biz4.test@influencerbridge.dev",
      phone: "+919000000104",
      role: ROLES.BUSINESS,
    },
    {
      key: "unverified",
      name: "Unverified Test User",
      email: "unverified.test@influencerbridge.dev",
      phone: "+919000000199",
      role: ROLES.BUSINESS,
      isEmailVerified: false,
    },
    // Creators (9)
    {
      key: "active",
      name: "Active Creator",
      email: "creator.active@influencerbridge.dev",
      phone: "+919000000003",
      role: ROLES.INFLUENCER,
      profile: {
        displayName: "Active Test Creator",
        bio: "Baseline active verified creator for monthly subscription testing.",
        niches: ["fashion", "lifestyle"],
        platforms: [{ name: "instagram", handle: "active_test_creator", followers: 55000 }],
        location: { city: "surat", state: "gujarat", serviceableCities: ["surat", "ahmedabad"] },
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
        customPricing: defaultCustomPricing,
        renewalNotifications: { cycleNumber: 1, sentCount: 0, sentStages: [], lastSentAt: null },
      },
    },
    {
      key: "expired",
      name: "Expired Creator",
      email: "creator.expired@influencerbridge.dev",
      phone: "+919000000004",
      role: ROLES.INFLUENCER,
      profile: {
        displayName: "Expired Test Creator",
        bio: "Deactivated expired creator used to test 403 guard and ₹999 renewal.",
        niches: ["food", "travel"],
        platforms: [{ name: "instagram", handle: "expired_test_creator", followers: 42000 }],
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
        customPricing: defaultCustomPricing,
        renewalNotifications: {
          cycleNumber: 1,
          sentCount: 3,
          sentStages: ["7d_before", "3d_before", "expired"],
          lastSentAt: daysFromNow(-2),
        },
      },
    },
    {
      key: "overdueLazy",
      name: "Overdue Lazy Creator",
      email: "creator.overdue.lazy@influencerbridge.dev",
      phone: "+919000000005",
      role: ROLES.INFLUENCER,
      profile: {
        displayName: "Overdue Lazy Creator",
        bio: "Still marked active in DB though expired 1 hour ago (tests lazy + cron expiry).",
        niches: ["tech", "gadgets"],
        platforms: [{ name: "youtube", handle: "overdue_lazy_creator", followers: 68000 }],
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
        customPricing: defaultCustomPricing,
        renewalNotifications: {
          cycleNumber: 1,
          sentCount: 2,
          sentStages: ["7d_before", "3d_before"],
          lastSentAt: daysFromNow(-3),
        },
      },
    },
    {
      key: "expiring3d",
      name: "Expiring 3d Creator",
      email: "creator.expiring3d@influencerbridge.dev",
      phone: "+919000000006",
      role: ROLES.INFLUENCER,
      profile: {
        displayName: "Expiring 3d Creator",
        bio: "Expires in 2 days with 0 reminders sent (triggers 3d_before stage).",
        niches: ["beauty", "skincare"],
        platforms: [{ name: "instagram", handle: "expiring3d_creator", followers: 39000 }],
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
        customPricing: defaultCustomPricing,
        renewalNotifications: { cycleNumber: 1, sentCount: 0, sentStages: [], lastSentAt: null },
      },
    },
    {
      key: "customPrice",
      name: "Custom Price Creator",
      email: "creator.customprice@influencerbridge.dev",
      phone: "+919000000007",
      role: ROLES.INFLUENCER,
      profile: {
        displayName: "Custom Price Creator",
        bio: "Expired creator with custom ₹1499 next-cycle pricing override.",
        niches: ["jewelry", "bridal"],
        platforms: [{ name: "instagram", handle: "customprice_creator", followers: 91000 }],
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
          reason: "Featured tier update",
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
      key: "maxNotified",
      name: "Max Notified Creator",
      email: "creator.maxnotified@influencerbridge.dev",
      phone: "+919000000008",
      role: ROLES.INFLUENCER,
      profile: {
        displayName: "Max Notified Creator",
        bio: "Already hit the 3-notification cap; cron MUST skip sending a 4th reminder.",
        niches: ["fitness", "health"],
        platforms: [{ name: "instagram", handle: "maxnotified_creator", followers: 47000 }],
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
        customPricing: defaultCustomPricing,
        renewalNotifications: {
          cycleNumber: 1,
          sentCount: 3,
          sentStages: ["price_updated", "7d_before", "3d_before"],
          lastSentAt: daysFromNow(-1),
        },
      },
    },
    {
      key: "star",
      name: "Star Creator",
      email: "creator.star@influencerbridge.dev",
      phone: "+919000000201",
      role: ROLES.INFLUENCER,
      profile: {
        displayName: "Star Performer Creator",
        bio: "High-converting creator with 4 self-logged deals and 4.75 avg rating.",
        niches: ["fashion", "jewelry"],
        platforms: [{ name: "instagram", handle: "star_performer_creator", followers: 185000 }],
        location: { city: "surat", state: "gujarat", serviceableCities: ["surat", "mumbai"] },
        promotionModes: ["PHYSICAL_VISIT", "ONLINE"],
        startingPriceINR: 10000,
        contact: { whatsappNumber: "+919000000201" },
        registrationSource: "PAID_999",
        isActive: true,
        isVerified: true,
        planType: "monthly",
        subscriptionStatus: "active",
        subscriptionStartedAt: daysFromNow(-5),
        subscriptionExpiresAt: daysFromNow(25),
        billingCycleNumber: 2,
        customPricing: defaultCustomPricing,
        renewalNotifications: { cycleNumber: 2, sentCount: 0, sentStages: [], lastSentAt: null },
      },
    },
    {
      key: "hidingDeals",
      name: "Hiding Deals Creator",
      email: "creator.hidingdeals@influencerbridge.dev",
      phone: "+919000000202",
      role: ROLES.INFLUENCER,
      profile: {
        displayName: "Hiding Deals Creator",
        bio: "Active creator with 0 self-logged deals but 3 completed-deal reviews.",
        niches: ["food", "lifestyle"],
        platforms: [{ name: "instagram", handle: "hiding_deals_creator", followers: 112000 }],
        location: { city: "ahmedabad", state: "gujarat", serviceableCities: ["ahmedabad", "surat"] },
        promotionModes: ["PHYSICAL_VISIT", "ONLINE"],
        startingPriceINR: 8000,
        contact: { whatsappNumber: "+919000000202" },
        registrationSource: "PAID_999",
        isActive: true,
        isVerified: true,
        planType: "monthly",
        subscriptionStatus: "active",
        subscriptionStartedAt: daysFromNow(-5),
        subscriptionExpiresAt: daysFromNow(25),
        billingCycleNumber: 1,
        customPricing: defaultCustomPricing,
        renewalNotifications: { cycleNumber: 1, sentCount: 0, sentStages: [], lastSentAt: null },
      },
    },
    {
      key: "lowPerformer",
      name: "Low Performer Creator",
      email: "creator.lowperformer@influencerbridge.dev",
      phone: "+919000000203",
      role: ROLES.INFLUENCER,
      profile: {
        displayName: "Low Performer Creator",
        bio: "Active creator with 8 approaches, 0 deals, and 1 low 2-star non-deal review.",
        niches: ["comedy", "entertainment"],
        platforms: [{ name: "youtube", handle: "low_performer_creator", followers: 28000 }],
        location: { city: "jaipur", state: "rajasthan", serviceableCities: ["jaipur"] },
        promotionModes: ["ONLINE"],
        startingPriceINR: 3000,
        contact: { businessEmail: "creator.lowperformer@influencerbridge.dev" },
        registrationSource: "PAID_999",
        isActive: true,
        isVerified: true,
        planType: "monthly",
        subscriptionStatus: "active",
        subscriptionStartedAt: daysFromNow(-5),
        subscriptionExpiresAt: daysFromNow(25),
        billingCycleNumber: 1,
        customPricing: defaultCustomPricing,
        renewalNotifications: { cycleNumber: 1, sentCount: 0, sentStages: [], lastSentAt: null },
      },
    },
  ];
}

async function seedBackendTest() {
  await connectDB();

  const now = new Date();
  const monthKey = toMonthKey(now);
  const passwordHash = await bcrypt.hash(TEST_PASSWORD, 10);

  // Reset global pricing cleanly to ₹999
  await PlatformConfig.findOneAndUpdate(
    { key: "global" },
    { $set: { key: "global", defaultInfluencerMonthlyPrice: 999 } },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
  );

  const accounts = buildSeedAccounts(now);
  const usersByKey = {};
  const profilesByKey = {};
  const summaryRows = [];

  for (const acc of accounts) {
    const emailVerified = acc.isEmailVerified !== undefined ? acc.isEmailVerified : true;
    const user = await User.findOneAndUpdate(
      { email: acc.email },
      {
        $set: {
          name: acc.name,
          phone: acc.phone,
          passwordHash,
          authProvider: "local",
          role: acc.role,
          isActive: true,
          isEmailVerified: emailVerified,
          emailVerifiedAt: emailVerified ? now : null,
          emailVerificationTokenHash: null,
          emailVerificationExpiresAt: null,
          isBanned: false,
          twoFactorEnabled: false,
        },
      },
      { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
    );
    usersByKey[acc.key] = user;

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
            ratingStats: { average: 0, count: 0 },
          },
        },
        { upsert: true, returnDocument: "after", setDefaultsOnInsert: true }
      );
      profilesByKey[acc.key] = profile;
      profileId = String(profile._id);
      subStatus = profile.subscriptionStatus;
      verified = String(profile.isVerified);
    }

    summaryRows.push({
      key: acc.key,
      email: acc.email,
      role: acc.role,
      userId: String(user._id),
      profileId,
      subStatus,
      verified,
    });
  }

  // Wipe previous seeded activity rows for all 9 test creators so re-runs are 100% idempotent
  const creatorProfileIds = Object.values(profilesByKey).map((p) => p._id);
  const testBizUserIds = ["business", "biz1", "biz2", "biz3", "biz4"].map(
    (k) => usersByKey[k]._id
  );

  await Promise.all([
    DealLog.deleteMany({ influencerId: { $in: creatorProfileIds } }),
    Review.deleteMany({ influencerId: { $in: creatorProfileIds } }),
    AdminInfluencerLog.deleteMany({ influencerId: { $in: creatorProfileIds } }),
    SubscriptionTransaction.deleteMany({
      influencerId: { $in: creatorProfileIds },
      gatewayOrderId: /^(order_test_|order_seed_)/,
    }),
    CollaborationRequest.deleteMany({
      influencerId: { $in: creatorProfileIds },
      userId: { $in: testBizUserIds },
    }),
    Conversation.deleteMany({
      influencerProfileId: { $in: creatorProfileIds },
      userId: { $in: testBizUserIds },
    }),
  ]);

  // Seed paid transaction for star creator this month so revenue overview is non-zero
  await SubscriptionTransaction.create({
    influencerId: profilesByKey.star._id,
    userId: usersByKey.star._id,
    amount: 999,
    currency: "INR",
    billingCycleNumber: 2,
    periodStart: new Date(now.getTime() - 5 * DAY_MS),
    periodEnd: new Date(now.getTime() + 25 * DAY_MS),
    wasCustomPrice: false,
    gatewayOrderId: "order_seed_star_cycle2",
    gatewayPaymentId: "pay_seed_star_cycle2",
    status: "paid",
  });

  // --- creator.star: approachesCount=5 (biz4 has 1 real CollaborationRequest so it can review), 4 minimal deals (₹45,000), 4 reviews (avg 4.75) ---
  await CollaborationRequest.create({
    userId: usersByKey.biz4._id,
    influencerId: profilesByKey.star._id,
    influencerUserId: usersByKey.star._id,
    title: "Seeded Campaign Inquiry",
    campaignBrief: "Baseline verified interaction for review testing.",
    promotionMode: "ONLINE",
    status: "ACCEPTED",
  });
  await DealLog.insertMany([
    { influencerId: profilesByKey.star._id, brandOrClientName: "Business Test", dealAmount: 15000, deliverableType: "package", completedAt: now, monthKey, status: "completed" },
    { influencerId: profilesByKey.star._id, brandOrClientName: "Biz One Studio", dealAmount: 12000, deliverableType: "reel", completedAt: now, monthKey, status: "completed" },
    { influencerId: profilesByKey.star._id, brandOrClientName: "Biz Two Retail", dealAmount: 10000, deliverableType: "post", completedAt: now, monthKey, status: "completed" },
    { influencerId: profilesByKey.star._id, brandOrClientName: "Biz Three Cafe", dealAmount: 8000, deliverableType: "story", completedAt: now, monthKey, status: "completed" },
  ]);
  await Review.insertMany([
    { influencerId: profilesByKey.star._id, reviewerId: usersByKey.business._id, rating: 5, comment: "Top-notch reels and timely delivery.", dealCompleted: true, monthKey, isVerifiedInteraction: true, status: "published" },
    { influencerId: profilesByKey.star._id, reviewerId: usersByKey.biz1._id, rating: 5, comment: "Great ROI on our launch campaign.", dealCompleted: true, monthKey, isVerifiedInteraction: true, status: "published" },
    { influencerId: profilesByKey.star._id, reviewerId: usersByKey.biz2._id, rating: 5, comment: "Professional communication throughout.", dealCompleted: true, monthKey, isVerifiedInteraction: true, status: "published" },
    { influencerId: profilesByKey.star._id, reviewerId: usersByKey.biz3._id, rating: 4, comment: "Good footfall driven from stories.", dealCompleted: true, monthKey, isVerifiedInteraction: true, status: "published" },
  ]);

  // --- creator.hidingdeals: approachesCount=4, 0 deals, 3 completed-deal reviews (avg 4.67) -> underReportingDetected: true ---
  await Review.insertMany([
    { influencerId: profilesByKey.hidingDeals._id, reviewerId: usersByKey.business._id, rating: 5, comment: "Completed deal smoothly!", dealCompleted: true, monthKey, isVerifiedInteraction: true, status: "published" },
    { influencerId: profilesByKey.hidingDeals._id, reviewerId: usersByKey.biz1._id, rating: 5, comment: "Loved the finished reel.", dealCompleted: true, monthKey, isVerifiedInteraction: true, status: "published" },
    { influencerId: profilesByKey.hidingDeals._id, reviewerId: usersByKey.biz2._id, rating: 4, comment: "Delivered as promised.", dealCompleted: true, monthKey, isVerifiedInteraction: true, status: "published" },
  ]);

  // --- creator.lowperformer: approachesCount=8 (NO interaction from biz4.test), 0 deals, 1 review (2★, dealCompleted: false) ---
  await Review.insertMany([
    { influencerId: profilesByKey.lowPerformer._id, reviewerId: usersByKey.biz1._id, rating: 2, comment: "Did not close the campaign.", dealCompleted: false, monthKey, isVerifiedInteraction: true, status: "published" },
  ]);

  const approachCountsByKey = {
    star: 5,
    hidingDeals: 4,
    lowPerformer: 8,
  };

  // Clean up throwaway Postman auth test accounts on re-seed
  await User.deleteMany({
    email: {
      $in: [
        "google.postman.test@influencerbridge.dev",
        "linkreg.postman.test@influencerbridge.dev",
      ],
    },
  });

  // Recompute public ratingStats + hidden AdminInfluencerLog counters for all 9 test creators
  for (const [key, profile] of Object.entries(profilesByKey)) {
    await recomputeInfluencerRatingStats(profile._id);
    await syncMonthlyAdminLog(
      profile._id,
      monthKey,
      999,
      approachCountsByKey[key] ?? 0
    );
  }

  // Populate role-based BotVectorChunk store for BridgeBot RAG testing
  const vectorStats = await reindexAllVectorChunks(monthKey);

  console.log("\n=== Unified Backend Test Seed Ready (month:", monthKey, ") ===");
  console.table(summaryRows);
  console.log("Vector store indexed:", vectorStats.totalIndexed, "chunks | scopes:", vectorStats.byScope);
  console.log("Global default price: ₹999 | Shared password:", TEST_PASSWORD, "\n");
}

seedBackendTest()
  .catch((err) => {
    console.error("[Seed Backend Test] Failed:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect().catch(() => {});
  });

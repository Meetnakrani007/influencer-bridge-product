import assert from "node:assert/strict";
import mongoose from "mongoose";
import { env } from "../config/env.js";
import { connectDB, disconnectDB, isPlaceholderMongoUri } from "../config/db.js";
import { ROLES } from "../constants/roles.js";
import { PLANS } from "../constants/plans.js";
import User from "../models/User.model.js";
import PendingRegistration from "../models/PendingRegistration.model.js";
import Payment from "../models/Payment.model.js";
import InfluencerProfile from "../models/InfluencerProfile.model.js";
import OutreachLead from "../models/OutreachLead.model.js";
import {
  registerBusinessSchema,
  initiateInfluencerRegistrationSchema,
  completeInfluencerRegistrationSchema,
  loginSchema,
} from "../validators/auth.validator.js";
import { updateInfluencerProfileSchema } from "../validators/influencer.validator.js";
import {
  filterSearchSchema,
  chatSearchSchema,
} from "../validators/search.validator.js";
import { logOutreachSchema } from "../validators/outreach.validator.js";

async function expectValidationError(fn, label) {
  let failed = false;
  try {
    await fn();
  } catch {
    failed = true;
  }
  assert.equal(failed, true, `Expected validation failure for: ${label}`);
}

async function verifyModels() {
  console.log("1. Verifying Mongoose models & indexes...");

  const fakeUserId = new mongoose.Types.ObjectId();
  const fakePaymentId = new mongoose.Types.ObjectId();
  const fakeInfluencerId = new mongoose.Types.ObjectId();

  // User model
  const validUser = new User({
    name: "Aarav Mehta",
    email: "AARAV@Example.com",
    phone: "+919876543210",
    passwordHash: "hashed_pw_123",
    role: ROLES.BUSINESS,
  });
  await validUser.validate();
  assert.equal(validUser.email, "aarav@example.com");
  assert.equal(User.schema.path("passwordHash").options.select, false);
  assert.equal(User.schema.path("refreshTokenHash").options.select, false);

  await expectValidationError(
    () =>
      new User({
        name: "Bad Role",
        email: "bad@example.com",
        phone: "9876543210",
        passwordHash: "hash",
        role: "SUPERUSER",
      }).validate(),
    "User invalid role"
  );

  // PendingRegistration model & 24h TTL index
  const validPending = new PendingRegistration({
    razorpayOrderId: "order_test_123",
    email: "creator@example.com",
    phone: "+919988776655",
    passwordHash: "hashed_pw",
    amountINR: PLANS.ONBOARD_999.amountINR,
    profileDraft: { displayName: "Creator" },
  });
  await validPending.validate();
  const pendingIndexes = PendingRegistration.schema.indexes();
  const ttlIndex = pendingIndexes.find(
    ([fields, opts]) => fields.createdAt === 1 && opts.expireAfterSeconds === 86400
  );
  assert.ok(ttlIndex, "PendingRegistration must have 24h (86400s) TTL index");

  // Payment model
  const validPayment = new Payment({
    userId: fakeUserId,
    razorpayOrderId: "order_test_123",
    razorpayPaymentId: "pay_test_123",
    amountINR: 999,
  });
  await validPayment.validate();

  // InfluencerProfile model
  const validProfile = new InfluencerProfile({
    userId: fakeUserId,
    displayName: "Riya Food Trails",
    bio: "Exploring street food and cafes across Surat and Ahmedabad.",
    niches: ["Food", "Lifestyle"],
    platforms: [
      { name: "instagram", handle: "@riyafoods", followers: 48000 },
      { name: "youtube", handle: "RiyaFoodTrails", followers: 125000 },
    ],
    location: {
      city: "Surat",
      state: "Gujarat",
      serviceableCities: ["Surat", "Ahmedabad"],
    },
    promotionModes: ["PHYSICAL_VISIT", "ONLINE"],
    startingPriceINR: 5000,
    contact: {
      whatsappNumber: "+919876543210",
    },
    paymentId: fakePaymentId,
    profileEmbedding: Array.from({ length: 384 }, () => 0.01),
  });
  await validProfile.validate();
  assert.equal(
    validProfile.maxFollowers,
    125000,
    "maxFollowers must auto-compute from platforms"
  );
  assert.equal(
    InfluencerProfile.schema.path("profileEmbedding").options.select,
    false,
    "profileEmbedding must have select: false"
  );

  // Reject empty contact
  await expectValidationError(
    () =>
      new InfluencerProfile({
        userId: fakeUserId,
        displayName: "No Contact Creator",
        bio: "Testing missing contact validation.",
        niches: ["tech"],
        platforms: [{ name: "instagram", handle: "@nocontact", followers: 1000 }],
        location: { city: "mumbai", state: "maharashtra" },
        promotionModes: ["ONLINE"],
        contact: {
          whatsappNumber: "",
          phoneNumber: null,
          businessEmail: "   ",
        },
        paymentId: fakePaymentId,
      }).validate(),
    "InfluencerProfile empty contact"
  );

  // Reject wrong embedding dimension
  await expectValidationError(
    () =>
      new InfluencerProfile({
        userId: fakeUserId,
        displayName: "Bad Embedding",
        bio: "Testing embedding dimension validation.",
        niches: ["tech"],
        platforms: [{ name: "instagram", handle: "@bademb", followers: 1000 }],
        location: { city: "mumbai", state: "maharashtra" },
        promotionModes: ["ONLINE"],
        contact: { phoneNumber: "+919876543210" },
        paymentId: fakePaymentId,
        profileEmbedding: [0.1, 0.2, 0.3],
      }).validate(),
    "InfluencerProfile non-384 profileEmbedding"
  );

  // Check compound indexes and ensure no 2dsphere index
  const profileIndexes = InfluencerProfile.schema.indexes();
  assert.ok(
    profileIndexes.some(
      ([f]) => f.isActive === 1 && f["location.city"] === 1 && f.maxFollowers === -1
    ),
    "Missing compound index on { isActive, location.city, maxFollowers }"
  );
  assert.ok(
    profileIndexes.some(
      ([f]) =>
        f.isActive === 1 &&
        f["location.serviceableCities"] === 1 &&
        f.maxFollowers === -1
    ),
    "Missing compound index on { isActive, location.serviceableCities, maxFollowers }"
  );
  assert.ok(
    profileIndexes.some(
      ([f]) => f.isActive === 1 && f.niches === 1 && f.maxFollowers === -1
    ),
    "Missing compound index on { isActive, niches, maxFollowers }"
  );
  assert.ok(
    !profileIndexes.some(([f]) => Object.values(f).includes("2dsphere")),
    "2dsphere index is strictly forbidden"
  );

  // OutreachLead model
  const validLead = new OutreachLead({
    businessId: fakeUserId,
    influencerId: fakeInfluencerId,
    channel: "WHATSAPP",
    searchQuery: "food creators in surat",
  });
  await validLead.validate();

  await expectValidationError(
    () =>
      new OutreachLead({
        influencerId: fakeInfluencerId,
        channel: "TELEGRAM",
      }).validate(),
    "OutreachLead invalid channel"
  );

  console.log("   ✓ All 5 Mongoose models and indexes verified.");
}

async function verifyValidators() {
  console.log("2. Verifying Zod validators...");

  const sampleProfile = {
    displayName: "Riya Food Trails",
    bio: "Food and lifestyle creator covering Surat and Ahmedabad.",
    niches: ["food", "lifestyle"],
    platforms: [{ name: "instagram", handle: "@riyafoods", followers: 48000 }],
    location: {
      city: "Surat",
      state: "Gujarat",
      serviceableCities: ["Ahmedabad"],
    },
    promotionModes: ["PHYSICAL_VISIT"],
    startingPriceINR: 5000,
    contact: { whatsappNumber: "+919876543210" },
  };

  // Passing cases
  registerBusinessSchema.parse({
    body: {
      name: "Cafe Mocha",
      email: "owner@cafemocha.in",
      phone: "+919876543210",
      password: "Password123!",
    },
  });

  initiateInfluencerRegistrationSchema.parse({
    body: {
      name: "Riya Patel",
      email: "riya@example.com",
      phone: "+919876543210",
      password: "Password123!",
      profile: sampleProfile,
    },
  });

  completeInfluencerRegistrationSchema.parse({
    body: {
      razorpayOrderId: "order_123",
      razorpayPaymentId: "pay_123",
      razorpaySignature: "sig_123",
    },
  });

  loginSchema.parse({
    body: { email: "riya@example.com", password: "Password123!" },
  });

  updateInfluencerProfileSchema.parse({
    body: { startingPriceINR: 7500 },
  });

  filterSearchSchema.parse({
    query: { city: "Surat", minFollowers: "10000", page: "1", limit: "20" },
  });

  chatSearchSchema.parse({
    body: { query: "Need food vloggers in Surat under 10k" },
  });

  logOutreachSchema.parse({
    body: {
      influencerId: new mongoose.Types.ObjectId().toString(),
      channel: "WHATSAPP",
      searchQuery: "food vloggers surat",
    },
  });

  // Failing cases
  await expectValidationError(
    () =>
      registerBusinessSchema.parse({
        body: { name: "A", email: "bad-email", phone: "123", password: "short" },
      }),
    "registerBusinessSchema invalid"
  );

  await expectValidationError(
    () =>
      initiateInfluencerRegistrationSchema.parse({
        body: {
          name: "Riya",
          email: "riya@example.com",
          phone: "+919876543210",
          password: "Password123!",
          profile: { ...sampleProfile, contact: {} },
        },
      }),
    "initiateInfluencerRegistrationSchema empty contact"
  );

  await expectValidationError(
    () => updateInfluencerProfileSchema.parse({ body: {} }),
    "updateInfluencerProfileSchema empty body"
  );

  await expectValidationError(
    () => chatSearchSchema.parse({ body: { query: "a" } }),
    "chatSearchSchema too short"
  );

  await expectValidationError(
    () =>
      logOutreachSchema.parse({
        body: { influencerId: "not-an-objectid", channel: "WHATSAPP" },
      }),
    "logOutreachSchema invalid ObjectId"
  );

  console.log("   ✓ All Zod validators verified.");
}

async function verifyOptionalLiveDb() {
  if (isPlaceholderMongoUri(env.MONGODB_URI)) {
    console.log(
      "3. Skipping live MongoDB index sync (MONGODB_URI is still a placeholder)."
    );
    return;
  }

  console.log("3. Testing live MongoDB connection & index sync...");
  const conn = await connectDB();
  if (!conn) {
    throw new Error("MONGODB_URI is set but connection failed.");
  }

  await Promise.all([
    User.syncIndexes(),
    PendingRegistration.syncIndexes(),
    Payment.syncIndexes(),
    InfluencerProfile.syncIndexes(),
    OutreachLead.syncIndexes(),
  ]);
  await disconnectDB();
  console.log("   ✓ Live MongoDB connection & index sync verified.");
}

async function main() {
  await verifyModels();
  await verifyValidators();
  await verifyOptionalLiveDb();
  console.log("\nPhase 1 verification PASSED.");
}

main().catch((err) => {
  console.error("\nPhase 1 verification FAILED:", err);
  process.exit(1);
});

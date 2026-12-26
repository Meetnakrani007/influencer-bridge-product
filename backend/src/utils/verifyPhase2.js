import assert from "node:assert/strict";
import crypto from "node:crypto";
import app from "../app.js";
import { connectDB, disconnectDB } from "../config/db.js";
import { env } from "../config/env.js";
import { ROLES } from "../constants/roles.js";
import InfluencerProfile from "../models/InfluencerProfile.model.js";
import Payment from "../models/Payment.model.js";
import PendingRegistration from "../models/PendingRegistration.model.js";
import User from "../models/User.model.js";

function signPayment(orderId, paymentId) {
  return crypto
    .createHmac("sha256", env.RAZORPAY_KEY_SECRET)
    .update(`${orderId}|${paymentId}`)
    .digest("hex")
    .toLowerCase();
}

function signWebhook(rawBody) {
  return crypto
    .createHmac("sha256", env.RAZORPAY_WEBHOOK_SECRET)
    .update(rawBody)
    .digest("hex")
    .toLowerCase();
}

async function main() {
  const conn = await connectDB();
  if (!conn) {
    throw new Error("MongoDB connection required for Phase 2 verification");
  }

  const server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}/api/v1`;

  const ts = Date.now();
  const bizEmail = `verify_p2_biz_${ts}@example.com`;
  const bizPhone = `+919100${String(ts).slice(-6)}`;
  const infEmail = `verify_p2_inf_${ts}@example.com`;
  const infPhone = `+919200${String(ts).slice(-6)}`;
  let createdOrderId = null;

  try {
    console.log("1. Testing Business Registration & Auth lifecycle...");
    const bizRes = await fetch(`${baseUrl}/auth/business/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Verify Biz",
        email: bizEmail,
        phone: bizPhone,
        password: "Password123!",
      }),
    });
    assert.equal(bizRes.status, 201, "Business register should return 201");
    const bizJson = await bizRes.json();
    assert.equal(bizJson.data.user.role, ROLES.BUSINESS);
    assert.ok(bizJson.data.accessToken);
    assert.ok(bizJson.data.refreshToken);

    // Duplicate email -> 409
    const dupBizRes = await fetch(`${baseUrl}/auth/business/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Verify Biz Dup",
        email: bizEmail,
        phone: `+919300${String(ts).slice(-6)}`,
        password: "Password123!",
      }),
    });
    assert.equal(dupBizRes.status, 409, "Duplicate email should return 409");

    // /auth/me unauthenticated -> 401
    const unauthMe = await fetch(`${baseUrl}/auth/me`);
    assert.equal(unauthMe.status, 401, "Unauthenticated /auth/me must return 401");

    // /auth/me authenticated -> 200
    const authMe = await fetch(`${baseUrl}/auth/me`, {
      headers: { Authorization: `Bearer ${bizJson.data.accessToken}` },
    });
    assert.equal(authMe.status, 200, "Authenticated /auth/me must return 200");

    // /auth/refresh -> 200
    const refreshRes = await fetch(`${baseUrl}/auth/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: bizJson.data.refreshToken }),
    });
    assert.equal(refreshRes.status, 200, "Refresh token should return 200");
    const refreshJson = await refreshRes.json();
    assert.ok(refreshJson.data.accessToken);

    // /auth/logout -> 200
    const logoutRes = await fetch(`${baseUrl}/auth/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${refreshJson.data.accessToken}` },
    });
    assert.equal(logoutRes.status, 200, "Logout should return 200");
    console.log("   ✓ Business registration, duplicate check, /me, refresh, logout passed.");

    console.log("2. Testing Pay-First Influencer Initiation (₹999)...");
    const initRes = await fetch(`${baseUrl}/auth/influencer/initiate-payment`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Verify Creator",
        email: infEmail,
        phone: infPhone,
        password: "Password123!",
        profile: {
          displayName: "Verify Creator Studio",
          bio: "Tech and gadget reviewer based in Pune and Mumbai.",
          niches: ["tech", "gadgets"],
          platforms: [
            { name: "youtube", handle: "@verifytech", followers: 85000 },
          ],
          location: {
            city: "pune",
            state: "maharashtra",
            serviceableCities: ["pune", "mumbai"],
          },
          promotionModes: ["ONLINE", "PHYSICAL_VISIT"],
          startingPriceINR: 8000,
          contact: { whatsappNumber: infPhone },
        },
      }),
    });
    assert.equal(initRes.status, 201, "Initiate payment should return 201");
    const initJson = await initRes.json();
    createdOrderId = initJson.data.orderId;
    assert.ok(createdOrderId, "Razorpay orderId must be returned");
    assert.equal(initJson.data.amount, 99900);

    // Verify ZERO unpaid influencer in users or influencer_profiles
    assert.equal(
      await User.exists({ email: infEmail }),
      null,
      "Unpaid influencer MUST NOT exist in users"
    );
    assert.ok(
      await PendingRegistration.exists({ razorpayOrderId: createdOrderId }),
      "Draft must exist in pending_registrations"
    );
    console.log("   ✓ Pay-first staging verified (unpaid influencer absent from users).");

    console.log("3. Testing Invalid Signature Rejection...");
    const fakeRes = await fetch(
      `${baseUrl}/auth/influencer/complete-registration`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          razorpayOrderId: createdOrderId,
          razorpayPaymentId: `pay_fake_${ts}`,
          razorpaySignature: "deadbeef".repeat(8),
        }),
      }
    );
    assert.equal(fakeRes.status, 400, "Invalid signature must return 400");
    assert.equal(
      await User.exists({ email: infEmail }),
      null,
      "Failed signature MUST NOT create user"
    );
    console.log("   ✓ Invalid signature rejected (400) with zero DB commits.");

    console.log("4. Testing Valid Signature Completion...");
    const paymentId = `pay_verify_${ts}`;
    const validSig = signPayment(createdOrderId, paymentId);
    const completeRes = await fetch(
      `${baseUrl}/auth/influencer/complete-registration`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          razorpayOrderId: createdOrderId,
          razorpayPaymentId: paymentId,
          razorpaySignature: validSig,
        }),
      }
    );
    assert.equal(completeRes.status, 201, "Valid signature must return 201");
    const completeJson = await completeRes.json();
    assert.equal(completeJson.data.user.role, ROLES.INFLUENCER);
    assert.equal(completeJson.data.profile.embeddingStatus, "PENDING");
    assert.equal(
      await PendingRegistration.exists({ razorpayOrderId: createdOrderId }),
      null,
      "PendingRegistration must be deleted after commit"
    );
    assert.ok(
      await Payment.exists({ razorpayOrderId: createdOrderId }),
      "Payment record must exist"
    );
    console.log("   ✓ Valid signature committed User, Payment, and InfluencerProfile.");

    console.log("5. Testing Influencer Login & Webhook Idempotency...");
    const infLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: infEmail, password: "Password123!" }),
    });
    assert.equal(infLoginRes.status, 200, "Paid influencer login must return 200");

    const webhookRaw = JSON.stringify({
      event: "order.paid",
      payload: {
        payment: {
          entity: {
            id: paymentId,
            order_id: createdOrderId,
            status: "captured",
          },
        },
      },
    });

    // Invalid webhook signature -> 400
    const badWebhookRes = await fetch(`${baseUrl}/payments/webhook`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": "invalid_sig",
        "x-razorpay-event-id": `evt_bad_${ts}`,
      },
      body: webhookRaw,
    });
    assert.equal(badWebhookRes.status, 400, "Invalid webhook signature must return 400");

    // Valid webhook signature -> 200, deduplicated
    const goodWebhookRes = await fetch(`${baseUrl}/payments/webhook`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-razorpay-signature": signWebhook(webhookRaw),
        "x-razorpay-event-id": `evt_verify_${ts}`,
      },
      body: webhookRaw,
    });
    assert.equal(goodWebhookRes.status, 200, "Valid webhook must return 200");
    const goodWebhookJson = await goodWebhookRes.json();
    assert.equal(goodWebhookJson.data.deduplicated, true);

    const paymentCount = await Payment.countDocuments({
      razorpayOrderId: createdOrderId,
    });
    assert.equal(paymentCount, 1, "Duplicate webhook must not create duplicate Payment");
    console.log("   ✓ Influencer login and webhook idempotency verified.");
  } finally {
    console.log("6. Cleaning up synthetic Phase 2 test records...");
    const usersToDelete = await User.find({
      email: { $in: [bizEmail, infEmail] },
    }).select("_id");
    const userIds = usersToDelete.map((u) => u._id);

    if (userIds.length > 0) {
      await Promise.all([
        InfluencerProfile.deleteMany({ userId: { $in: userIds } }),
        Payment.deleteMany({ userId: { $in: userIds } }),
        User.deleteMany({ _id: { $in: userIds } }),
      ]);
    }
    if (createdOrderId) {
      await PendingRegistration.deleteMany({ razorpayOrderId: createdOrderId });
    }

    await new Promise((resolve) => server.close(resolve));
    await disconnectDB();
    console.log("   ✓ Cleanup complete.");
  }

  console.log("\nPhase 2 verification PASSED.");
}

main().catch((err) => {
  console.error("\nPhase 2 verification FAILED:", err);
  process.exit(1);
});

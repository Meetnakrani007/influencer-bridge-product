import assert from "node:assert/strict";
import http from "node:http";
import bcrypt from "bcryptjs";
import { env } from "../config/env.js";
import { connectDB, disconnectDB, isPlaceholderMongoUri } from "../config/db.js";
import { ROLES } from "../constants/roles.js";
import User from "../models/User.model.js";
import Payment from "../models/Payment.model.js";
import InfluencerProfile from "../models/InfluencerProfile.model.js";
import OutreachLead from "../models/OutreachLead.model.js";
import app from "../app.js";

async function startTestServer() {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${address.port}/api/v1` });
    });
  });
}

async function run() {
  if (isPlaceholderMongoUri()) {
    throw new Error("MONGODB_URI is a placeholder. Cannot run Phase 3 verification.");
  }

  await connectDB();
  const { server, baseUrl } = await startTestServer();

  const ts = Date.now();
  const createdUserIds = [];
  const createdProfileIds = [];
  const createdPaymentIds = [];

  try {
    // 1. Ensure an ADMIN user exists (use seeded admin or create temporary)
    let adminUser = await User.findOne({ email: env.ADMIN_EMAIL.toLowerCase() });
    let createdTempAdmin = false;
    if (!adminUser) {
      const passwordHash = await bcrypt.hash(env.ADMIN_PASSWORD, 10);
      adminUser = await User.create({
        name: "Temp Admin",
        email: env.ADMIN_EMAIL.toLowerCase(),
        phone: `+9190000${String(ts).slice(-5)}`,
        passwordHash,
        role: ROLES.ADMIN,
        isActive: true,
      });
      createdUserIds.push(adminUser._id);
      createdTempAdmin = true;
    }

    // Login as Admin
    const adminLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: env.ADMIN_EMAIL,
        password: env.ADMIN_PASSWORD,
      }),
    });
    const adminLoginJson = await adminLoginRes.json();
    assert.equal(adminLoginRes.status, 200, "Admin login should succeed");
    const adminToken = adminLoginJson.data.accessToken;
    console.log("[PASS] Admin login succeeded");

    // 2. Create synthetic Influencer + Payment + Profile for self-service & outreach tests
    const infEmail = `verify.p3.inf.${ts}@example.com`;
    const infPassword = "InfPassword@123";
    const infUser = await User.create({
      name: "Verify P3 Influencer",
      email: infEmail,
      phone: `+9198111${String(ts).slice(-5)}`,
      passwordHash: await bcrypt.hash(infPassword, 10),
      role: ROLES.INFLUENCER,
      isActive: true,
    });
    createdUserIds.push(infUser._id);

    const infPayment = await Payment.create({
      userId: infUser._id,
      razorpayOrderId: `order_p3_verify_${ts}`,
      razorpayPaymentId: `pay_p3_verify_${ts}`,
      amountINR: 999,
      currency: "INR",
      planCode: "ONBOARD_999",
      status: "CAPTURED",
    });
    createdPaymentIds.push(infPayment._id);

    const infProfile = await InfluencerProfile.create({
      userId: infUser._id,
      displayName: "Verify P3 Creator",
      bio: "Surat fashion and lifestyle creator for Phase 3 automated verification.",
      niches: ["fashion", "lifestyle"],
      platforms: [
        {
          name: "instagram",
          handle: "@verifyp3",
          followers: 15000,
          profileUrl: "https://instagram.com/verifyp3",
        },
      ],
      location: {
        city: "surat",
        state: "gujarat",
        serviceableCities: ["surat", "navsari"],
      },
      promotionModes: ["PHYSICAL_VISIT", "ONLINE"],
      startingPriceINR: 2500,
      contact: {
        whatsappNumber: "+919811100001",
      },
      paymentId: infPayment._id,
      isActive: true,
      isVerified: false,
      embeddingStatus: "READY",
    });
    createdProfileIds.push(infProfile._id);

    // Login as Influencer
    const infLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: infEmail, password: infPassword }),
    });
    const infLoginJson = await infLoginRes.json();
    assert.equal(infLoginRes.status, 200, "Influencer login should succeed");
    const infToken = infLoginJson.data.accessToken;

    // 3. RBAC: Non-admin blocked from /admin/* with 403
    const rbacRes = await fetch(`${baseUrl}/admin/stats`, {
      headers: { Authorization: `Bearer ${infToken}` },
    });
    assert.equal(rbacRes.status, 403, "Non-admin must get 403 on /admin/stats");
    console.log("[PASS] RBAC blocks non-admin from /admin/* with 403");

    // 4. Public Browse All + Pagination + Single Profile (no profileEmbedding)
    const browseRes = await fetch(`${baseUrl}/influencers?page=1&limit=10`);
    const browseJson = await browseRes.json();
    assert.equal(browseRes.status, 200, "Public browse should return 200");
    assert.ok(Array.isArray(browseJson.data.items), "items must be an array");
    assert.ok(browseJson.data.pagination.totalItems >= 1, "should have >= 1 item");
    assert.equal(
      browseJson.data.items[0].profileEmbedding,
      undefined,
      "profileEmbedding must never be exposed"
    );

    const singleRes = await fetch(`${baseUrl}/influencers/${infProfile._id}`);
    const singleJson = await singleRes.json();
    assert.equal(singleRes.status, 200, "Single public profile should return 200");
    assert.equal(
      singleJson.data.profile.profileEmbedding,
      undefined,
      "profileEmbedding must never be exposed in single profile"
    );
    console.log("[PASS] Public browse all, pagination, and single profile");

    // 5. Influencer PUT /influencers/me (reject empty contacts, recalculate maxFollowers)
    const emptyContactRes = await fetch(`${baseUrl}/influencers/me`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${infToken}`,
      },
      body: JSON.stringify({
        contact: {
          whatsappNumber: null,
          phoneNumber: null,
          businessEmail: null,
          instagramDmUrl: null,
          managerContact: null,
        },
      }),
    });
    assert.equal(
      emptyContactRes.status,
      400,
      "PUT /influencers/me with all empty contacts must fail with 400"
    );

    const updateRes = await fetch(`${baseUrl}/influencers/me`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${infToken}`,
      },
      body: JSON.stringify({
        platforms: [
          {
            name: "instagram",
            handle: "@verifyp3",
            followers: 55000,
            profileUrl: "https://instagram.com/verifyp3",
          },
          {
            name: "youtube",
            handle: "@verifyp3yt",
            followers: 12000,
          },
        ],
      }),
    });
    const updateJson = await updateRes.json();
    assert.equal(updateRes.status, 200, "PUT /influencers/me should succeed");
    assert.equal(
      updateJson.data.profile.maxFollowers,
      55000,
      "maxFollowers must recalculate to 55000"
    );
    assert.equal(
      updateJson.data.profile.embeddingStatus,
      "PENDING",
      "embeddingStatus must reset to PENDING"
    );
    console.log("[PASS] PUT /influencers/me validation, maxFollowers & PENDING reset");

    // 6. Optional Outreach Log + Influencer /me/leads
    const outreachRes = await fetch(`${baseUrl}/outreach/log`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        influencerId: String(infProfile._id),
        channel: "WHATSAPP",
        searchQuery: "fashion creator surat",
      }),
    });
    assert.equal(outreachRes.status, 201, "Public optional outreach log should return 201");

    const leadsRes = await fetch(`${baseUrl}/influencers/me/leads`, {
      headers: { Authorization: `Bearer ${infToken}` },
    });
    const leadsJson = await leadsRes.json();
    assert.equal(leadsRes.status, 200, "GET /influencers/me/leads should return 200");
    assert.equal(leadsJson.data.items.length, 1, "Influencer should see 1 lead");
    console.log("[PASS] Optional outreach log & influencer leads history");

    // 7. Admin verify / suspend toggle & stats
    const verifyToggleRes = await fetch(
      `${baseUrl}/admin/influencers/${infProfile._id}/status`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({ isVerified: true, isActive: false }),
      }
    );
    const verifyToggleJson = await verifyToggleRes.json();
    assert.equal(verifyToggleRes.status, 200, "Admin status toggle should return 200");
    assert.equal(verifyToggleJson.data.profile.isVerified, true);
    assert.equal(verifyToggleJson.data.profile.isActive, false);

    // Suspended profile should return 404 on public GET /:id
    const hiddenRes = await fetch(`${baseUrl}/influencers/${infProfile._id}`);
    assert.equal(hiddenRes.status, 404, "Suspended profile should be hidden publicly");

    const statsRes = await fetch(`${baseUrl}/admin/stats`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const statsJson = await statsRes.json();
    assert.equal(statsRes.status, 200, "Admin stats should return 200");
    assert.ok(typeof statsJson.data.totalUsers === "number");
    console.log("[PASS] Admin verify/suspend toggle & stats");

    // 8. Admin CSV Bulk Import (including duplicate row skip)
    const csvEmail1 = `csv.p3.1.${ts}@example.com`;
    const csvPhone1 = `+9197222${String(ts).slice(-5)}`;
    const csvContent = [
      "displayName,email,phone,bio,niches,city,state,serviceableCities,platformName,platformHandle,followers,profileUrl,promotionModes,startingPriceINR,whatsappNumber,businessEmail,instagramDmUrl",
      `CSV Creator One,${csvEmail1},${csvPhone1},"CSV imported creator bio for testing bulk upload.",tech|reviews,pune,maharashtra,pune|mumbai,instagram,@csvone,42000,https://instagram.com/csvone,ONLINE,3000,+919722200001,,`,
      `CSV Duplicate,${csvEmail1},${csvPhone1},"Duplicate email row should be skipped.",tech,pune,maharashtra,pune,instagram,@csvdup,1000,https://instagram.com/csvdup,ONLINE,1000,+919722200002,,`,
    ].join("\n");

    const formData = new FormData();
    formData.append(
      "file",
      new Blob([csvContent], { type: "text/csv" }),
      "test-import.csv"
    );

    const importRes = await fetch(`${baseUrl}/admin/influencers/bulk-import`, {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: formData,
    });
    const importJson = await importRes.json();
    assert.equal(importRes.status, 200, "CSV bulk import should return 200");
    assert.equal(importJson.data.totalRows, 2);
    assert.equal(importJson.data.importedCount, 1);
    assert.equal(importJson.data.skippedCount, 1);
    assert.equal(importJson.data.errors.length, 1);

    const importedUser = await User.findOne({ email: csvEmail1 }).lean();
    if (importedUser) {
      createdUserIds.push(importedUser._id);
      const importedProfile = await InfluencerProfile.findOne({
        userId: importedUser._id,
      }).lean();
      if (importedProfile) createdProfileIds.push(importedProfile._id);
      const importedPayment = await Payment.findOne({
        userId: importedUser._id,
      }).lean();
      if (importedPayment) createdPaymentIds.push(importedPayment._id);
    }
    console.log("[PASS] Admin CSV bulk import & duplicate skip");

    if (createdTempAdmin) {
      console.log("Note: temporary admin was created and will be cleaned up.");
    }
    console.log("ALL PHASE 3 CHECKS PASSED!");
  } finally {
    await OutreachLead.deleteMany({ influencerId: { $in: createdProfileIds } });
    await InfluencerProfile.deleteMany({ _id: { $in: createdProfileIds } });
    await Payment.deleteMany({ _id: { $in: createdPaymentIds } });
    await User.deleteMany({ _id: { $in: createdUserIds } });

    await new Promise((resolve) => server.close(resolve));
    await disconnectDB();
  }
}

run().catch((err) => {
  console.error("Phase 3 verification failed:", err);
  process.exit(1);
});

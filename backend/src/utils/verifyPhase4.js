import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { env } from "../config/env.js";
import { connectDB, disconnectDB, isPlaceholderMongoUri } from "../config/db.js";
import { ROLES } from "../constants/roles.js";
import User from "../models/User.model.js";
import InfluencerProfile from "../models/InfluencerProfile.model.js";
import { closeEmbeddingQueue } from "../queues/embedding.queue.js";

const BACKEND_BASE = `http://127.0.0.1:${env.PORT}/api/v1`;
const AI_BASE = env.AI_SERVICE_URL;

async function waitForEmbeddingReady(profileId, timeoutMs = 60000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const doc = await InfluencerProfile.findById(profileId)
      .select("+profileEmbedding")
      .lean();
    if (doc && doc.embeddingStatus === "READY") {
      return doc;
    }
    if (doc && doc.embeddingStatus === "FAILED") {
      throw new Error(`Embedding marked FAILED for profile ${profileId}`);
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`Timed out waiting for embedding READY on profile ${profileId}`);
}

async function run() {
  if (isPlaceholderMongoUri()) {
    throw new Error("MONGODB_URI is a placeholder. Cannot run Phase 4 verification.");
  }

  await connectDB();

  const ts = Date.now();
  const createdUserIds = [];
  const createdProfileIds = [];

  try {
    // 1. Verify AI Service Health
    const aiHealthRes = await fetch(`${AI_BASE}/health`);
    const aiHealthJson = await aiHealthRes.json();
    assert.equal(aiHealthRes.status, 200, "AI service /health should return 200");
    assert.equal(aiHealthJson.mongoConnected, true, "AI mongoConnected must be true");
    assert.equal(aiHealthJson.workerRunning, true, "AI workerRunning must be true");
    console.log("[PASS] AI service health check (mongoConnected & workerRunning)");

    // 2. Ensure Admin exists & login
    let adminUser = await User.findOne({ email: env.ADMIN_EMAIL.toLowerCase() });
    if (!adminUser) {
      adminUser = await User.create({
        name: "Temp Admin P4",
        email: env.ADMIN_EMAIL.toLowerCase(),
        phone: `+9190002${String(ts).slice(-5)}`,
        passwordHash: await bcrypt.hash(env.ADMIN_PASSWORD, 10),
        role: ROLES.ADMIN,
        isActive: true,
      });
      createdUserIds.push(adminUser._id);
    }

    const adminLoginRes = await fetch(`${BACKEND_BASE}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: env.ADMIN_EMAIL,
        password: env.ADMIN_PASSWORD,
      }),
    });
    const adminToken = (await adminLoginRes.json()).data.accessToken;

    // 3. Create synthetic Business user to verify 403 RBAC on POST /admin/influencers
    const bizEmail = `verify.p4.biz.${ts}@example.com`;
    const bizPass = "BizPass@123";
    const bizUser = await User.create({
      name: "Verify P4 Biz",
      email: bizEmail,
      phone: `+9198331${String(ts).slice(-5)}`,
      passwordHash: await bcrypt.hash(bizPass, 10),
      role: ROLES.BUSINESS,
      isActive: true,
    });
    createdUserIds.push(bizUser._id);

    const bizToken = (
      await (
        await fetch(`${BACKEND_BASE}/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: bizEmail, password: bizPass }),
        })
      ).json()
    ).data.accessToken;

    const samplePayload = {
      email: `verify.p4.inf.${ts}@example.com`,
      phone: `+9198332${String(ts).slice(-5)}`,
      displayName: "Verify P4 Jewelry Creator",
      bio: "Surat-based bridal jewelry and fashion creator available for store visits.",
      niches: ["jewelry", "fashion"],
      platforms: [
        {
          name: "instagram",
          handle: `@verifyp4_${ts}`,
          followers: 45000,
          profileUrl: "https://instagram.com/verifyp4",
        },
      ],
      location: {
        city: "surat",
        state: "gujarat",
        serviceableCities: ["surat", "navsari"],
      },
      promotionModes: ["PHYSICAL_VISIT", "ONLINE"],
      startingPriceINR: 4000,
      contact: {
        whatsappNumber: `+9198332${String(ts).slice(-5)}`,
      },
    };

    // Non-admin blocked with 403
    const nonAdminRes = await fetch(`${BACKEND_BASE}/admin/influencers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${bizToken}`,
      },
      body: JSON.stringify(samplePayload),
    });
    assert.equal(nonAdminRes.status, 403, "Non-admin must get 403 on POST /admin/influencers");
    console.log("[PASS] Non-admin blocked from POST /admin/influencers (403)");

    // 4. Admin Direct Add Influencer (no payment)
    const createRes = await fetch(`${BACKEND_BASE}/admin/influencers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify(samplePayload),
    });
    const createJson = await createRes.json();
    assert.equal(createRes.status, 201, "Admin direct add must return 201");
    assert.equal(createJson.data.profile.paymentId, null, "paymentId must be null");
    assert.equal(
      createJson.data.profile.registrationSource,
      "ADMIN_DIRECT",
      "registrationSource must be ADMIN_DIRECT"
    );
    assert.ok(createJson.data.temporaryPassword, "temporaryPassword should be returned");

    const profileId = createJson.data.profile._id;
    const infUserId = createJson.data.user._id;
    createdProfileIds.push(profileId);
    createdUserIds.push(infUserId);
    console.log("[PASS] Admin direct add created influencer (paymentId: null, ADMIN_DIRECT)");

    // 5. Duplicate email/phone rejected with 409
    const dupRes = await fetch(`${BACKEND_BASE}/admin/influencers`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify(samplePayload),
    });
    assert.equal(dupRes.status, 409, "Duplicate email/phone must return 409");
    console.log("[PASS] Duplicate email/phone rejected (409)");

    // 6. Wait for BullMQ -> AI ONNX Worker -> MongoDB READY (384 dims)
    const embeddedDoc = await waitForEmbeddingReady(profileId, 60000);
    assert.equal(embeddedDoc.embeddingStatus, "READY");
    assert.equal(
      embeddedDoc.profileEmbedding.length,
      384,
      "profileEmbedding must have 384 dimensions"
    );
    assert.ok(embeddedDoc.embeddingText.length > 20, "embeddingText must be populated");
    console.log("[PASS] BullMQ -> AI ONNX Worker embedded profile (READY, 384 dims)");

    // 7. Verify AI preview endpoint
    const previewRes = await fetch(`${AI_BASE}/internal/embeddings/preview`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-internal-api-key": env.INTERNAL_API_KEY,
      },
      body: JSON.stringify({ text: "jewelry influencer in surat" }),
    });
    const previewJson = await previewRes.json();
    assert.equal(previewRes.status, 200);
    assert.equal(previewJson.data.dimensions, 384);
    console.log(
      `[PASS] AI /internal/embeddings/preview (384 dims in ${previewJson.data.latencyMs}ms)`
    );

    console.log("ALL PHASE 4 CHECKS PASSED!");
  } finally {
    await InfluencerProfile.deleteMany({ _id: { $in: createdProfileIds } });
    await User.deleteMany({ _id: { $in: createdUserIds } });
    await closeEmbeddingQueue().catch(() => {});
    await disconnectDB();
  }
}

run().catch((err) => {
  console.error("Phase 4 verification failed:", err);
  process.exit(1);
});

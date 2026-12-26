import assert from "node:assert/strict";
import http from "node:http";
import bcrypt from "bcryptjs";
import app from "../app.js";
import { env } from "../config/env.js";
import { connectDB, disconnectDB, isPlaceholderMongoUri } from "../config/db.js";
import { initSocket } from "../config/socket.js";
import { ROLES } from "../constants/roles.js";
import User from "../models/User.model.js";
import Payment from "../models/Payment.model.js";
import InfluencerProfile from "../models/InfluencerProfile.model.js";
import SavedInfluencer from "../models/SavedInfluencer.model.js";
import CollaborationRequest from "../models/CollaborationRequest.model.js";
import Conversation from "../models/Conversation.model.js";
import Message from "../models/Message.model.js";
import ModerationLog from "../models/ModerationLog.model.js";
import Notification from "../models/Notification.model.js";

async function startTestServer() {
  return new Promise((resolve) => {
    const server = http.createServer(app);
    initSocket(server);
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolve({
        server,
        port: address.port,
        baseUrl: `http://127.0.0.1:${address.port}/api/v1`,
      });
    });
  });
}

function connectSocketClient(port, token, conversationId) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(
      `ws://127.0.0.1:${port}/socket.io/?EIO=4&transport=websocket`
    );
    const receivedEvents = [];
    const timer = setTimeout(() => {
      reject(new Error("Socket.io connection timeout"));
    }, 5000);

    ws.addEventListener("message", (event) => {
      const data = String(event.data);
      if (data === "2") {
        ws.send("3"); // Engine.IO pong
        return;
      }
      if (data.startsWith("0")) {
        ws.send(`40${JSON.stringify({ token })}`);
        return;
      }
      if (data.startsWith("40")) {
        ws.send(`42${JSON.stringify(["conversation:join", conversationId])}`);
        clearTimeout(timer);
        resolve({ ws, receivedEvents });
        return;
      }
      if (data.startsWith("42")) {
        try {
          const parsed = JSON.parse(data.slice(2));
          receivedEvents.push(parsed);
        } catch {
          // ignore non-JSON frames
        }
      }
    });

    ws.addEventListener("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

async function run() {
  if (isPlaceholderMongoUri()) {
    throw new Error("MONGODB_URI is a placeholder. Cannot run Phase 3.5 verification.");
  }

  await connectDB();
  const { server, port, baseUrl } = await startTestServer();

  const ts = Date.now();
  const createdUserIds = [];
  const createdProfileIds = [];
  const createdPaymentIds = [];
  const createdRequestIds = [];
  const createdConversationIds = [];
  let wsClient = null;

  try {
    // 1. Public FAQs check
    const faqRes = await fetch(`${baseUrl}/faqs`);
    const faqJson = await faqRes.json();
    assert.equal(faqRes.status, 200, "GET /faqs should return 200");
    assert.ok(faqJson.data.items.length >= 1, "Seeded FAQs should be present");
    console.log(`[PASS] Public FAQs fetch (${faqJson.data.items.length} items)`);

    // 2. Ensure Admin exists & login
    let adminUser = await User.findOne({ email: env.ADMIN_EMAIL.toLowerCase() });
    if (!adminUser) {
      adminUser = await User.create({
        name: "Temp Admin P3.5",
        email: env.ADMIN_EMAIL.toLowerCase(),
        phone: `+9190001${String(ts).slice(-5)}`,
        passwordHash: await bcrypt.hash(env.ADMIN_PASSWORD, 10),
        role: ROLES.ADMIN,
        isActive: true,
      });
      createdUserIds.push(adminUser._id);
    }

    const adminLoginRes = await fetch(`${baseUrl}/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: env.ADMIN_EMAIL,
        password: env.ADMIN_PASSWORD,
      }),
    });
    const adminToken = (await adminLoginRes.json()).data.accessToken;

    // 3. Create synthetic Business User & Influencer User + Profile
    const bizEmail = `verify.p35.biz.${ts}@example.com`;
    const bizPass = "BizPass@123";
    const bizUser = await User.create({
      name: "Verify P3.5 Business",
      email: bizEmail,
      phone: `+9198221${String(ts).slice(-5)}`,
      passwordHash: await bcrypt.hash(bizPass, 10),
      role: ROLES.BUSINESS,
      isActive: true,
    });
    createdUserIds.push(bizUser._id);

    const infEmail = `verify.p35.inf.${ts}@example.com`;
    const infPass = "InfPass@123";
    const infUser = await User.create({
      name: "Verify P3.5 Influencer",
      email: infEmail,
      phone: `+9198222${String(ts).slice(-5)}`,
      passwordHash: await bcrypt.hash(infPass, 10),
      role: ROLES.INFLUENCER,
      isActive: true,
    });
    createdUserIds.push(infUser._id);

    const infPayment = await Payment.create({
      userId: infUser._id,
      razorpayOrderId: `order_p35_${ts}`,
      razorpayPaymentId: `pay_p35_${ts}`,
      amountINR: 999,
      planCode: "ONBOARD_999",
      status: "CAPTURED",
    });
    createdPaymentIds.push(infPayment._id);

    const infProfile = await InfluencerProfile.create({
      userId: infUser._id,
      displayName: "Verify P3.5 Creator",
      bio: "Phase 3.5 verification creator profile for chat and collaborations.",
      niches: ["fashion", "lifestyle"],
      platforms: [
        { name: "instagram", handle: "@verifyp35", followers: 25000 },
      ],
      location: { city: "surat", state: "gujarat", serviceableCities: ["surat"] },
      promotionModes: ["PHYSICAL_VISIT", "ONLINE"],
      startingPriceINR: 3000,
      contact: { whatsappNumber: "+919822200001" },
      paymentId: infPayment._id,
      isActive: true,
      chatSettings: { mode: "AFTER_ACCEPT" },
    });
    createdProfileIds.push(infProfile._id);

    const bizToken = (
      await (
        await fetch(`${baseUrl}/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: bizEmail, password: bizPass }),
        })
      ).json()
    ).data.accessToken;

    const infToken = (
      await (
        await fetch(`${baseUrl}/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: infEmail, password: infPass }),
        })
      ).json()
    ).data.accessToken;

    // 4. Save / Unsave toggle
    const saveRes1 = await fetch(
      `${baseUrl}/collaborations/saved/${infProfile._id}`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${bizToken}` },
      }
    );
    assert.equal((await saveRes1.json()).data.saved, true, "First toggle saves");

    const savedListRes = await fetch(`${baseUrl}/collaborations/saved`, {
      headers: { Authorization: `Bearer ${bizToken}` },
    });
    assert.equal((await savedListRes.json()).data.items.length, 1);

    const saveRes2 = await fetch(
      `${baseUrl}/collaborations/saved/${infProfile._id}`,
      {
        method: "POST",
        headers: { Authorization: `Bearer ${bizToken}` },
      }
    );
    assert.equal((await saveRes2.json()).data.saved, false, "Second toggle unsaves");
    console.log("[PASS] Bookmark save/unsave toggle & list");

    // 5. Collaboration Request Creation
    const reqRes = await fetch(`${baseUrl}/collaborations/requests`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${bizToken}`,
      },
      body: JSON.stringify({
        influencerId: String(infProfile._id),
        title: "Store Launch Reel Campaign",
        campaignBrief:
          "Need 1 Instagram Reel and 2 stories for our new Surat store opening.",
        promotionMode: "PHYSICAL_VISIT",
        budgetINR: 4500,
      }),
    });
    const reqJson = await reqRes.json();
    assert.equal(reqRes.status, 201, "Collaboration request should return 201");
    const requestId = reqJson.data.request._id;
    const conversationId = reqJson.data.conversationId;
    createdRequestIds.push(requestId);
    createdConversationIds.push(conversationId);
    assert.equal(reqJson.data.isChatUnlocked, false, "AFTER_ACCEPT starts locked");
    console.log("[PASS] Collaboration request created (AFTER_ACCEPT locked)");

    // 6. Business tries chatting before unlock -> 403
    const lockedChatRes = await fetch(
      `${baseUrl}/chat/conversations/${conversationId}/messages`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${bizToken}`,
        },
        body: JSON.stringify({ content: "Hello before accept" }),
      }
    );
    assert.equal(lockedChatRes.status, 403, "Locked chat must return 403");
    console.log("[PASS] AFTER_ACCEPT chat lock returns 403");

    // 7. Connect Socket.io client as Business User to verify live events
    wsClient = await connectSocketClient(port, bizToken, conversationId);

    // 7b. Two-Layer Status: Auto-VIEWED + Private Status hidden from Influencer
    const infViewRes = await fetch(
      `${baseUrl}/collaborations/requests/${requestId}`,
      {
        headers: { Authorization: `Bearer ${infToken}` },
      }
    );
    const infViewJson = await infViewRes.json();
    assert.equal(infViewRes.status, 200);
    assert.equal(
      infViewJson.data.request.status,
      "VIEWED",
      "Influencer opening REQUESTED request must auto-flip status to VIEWED"
    );
    assert.ok(
      infViewJson.data.request.viewedByInfluencerAt,
      "viewedByInfluencerAt must be set"
    );
    assert.equal(infViewJson.data.isChatUnlocked, false, "VIEWED must NOT unlock AFTER_ACCEPT chat");

    const infNotifCountBefore = await Notification.countDocuments({
      recipientId: infUser._id,
    });

    const privRes = await fetch(
      `${baseUrl}/collaborations/requests/${requestId}/private-status`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${bizToken}`,
        },
        body: JSON.stringify({
          userPrivateStatus: "QUOTE_RECEIVED",
          userPrivateNote: "Quoted 4500 INR",
        }),
      }
    );
    assert.equal(privRes.status, 200, "Private status update must return 200");

    const infNotifCountAfter = await Notification.countDocuments({
      recipientId: infUser._id,
    });
    assert.equal(
      infNotifCountAfter,
      infNotifCountBefore,
      "Private status update must create ZERO notifications for influencer"
    );

    const incomingRes = await fetch(
      `${baseUrl}/collaborations/requests/incoming`,
      {
        headers: { Authorization: `Bearer ${infToken}` },
      }
    );
    const incomingJson = await incomingRes.json();
    assert.equal(incomingRes.status, 200);
    assert.equal(
      incomingJson.data.items[0].userPrivateStatus,
      undefined,
      "userPrivateStatus must be undefined in /requests/incoming"
    );
    assert.equal(
      incomingJson.data.items[0].userPrivateNote,
      undefined,
      "userPrivateNote must be undefined in /requests/incoming"
    );

    const infViewAfterRes = await fetch(
      `${baseUrl}/collaborations/requests/${requestId}`,
      {
        headers: { Authorization: `Bearer ${infToken}` },
      }
    );
    const infViewAfterJson = await infViewAfterRes.json();
    assert.equal(
      infViewAfterJson.data.request.userPrivateStatus,
      undefined,
      "userPrivateStatus must be undefined in /requests/:id for influencer"
    );
    assert.equal(
      infViewAfterJson.data.request.userPrivateNote,
      undefined,
      "userPrivateNote must be undefined in /requests/:id for influencer"
    );

    const myFilteredRes = await fetch(
      `${baseUrl}/collaborations/requests/my?privateStatus=QUOTE_RECEIVED`,
      {
        headers: { Authorization: `Bearer ${bizToken}` },
      }
    );
    const myFilteredJson = await myFilteredRes.json();
    assert.equal(myFilteredRes.status, 200);
    assert.equal(myFilteredJson.data.items.length, 1);
    assert.equal(myFilteredJson.data.items[0].userPrivateStatus, "QUOTE_RECEIVED");
    console.log("[PASS] Two-layer status (auto-VIEWED + private status hidden from influencer)");

    // 8. Influencer accepts request -> unlocks chat & updates responseStats
    const acceptRes = await fetch(
      `${baseUrl}/collaborations/requests/${requestId}/status`,
      {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${infToken}`,
        },
        body: JSON.stringify({
          status: "ACCEPTED",
          note: "Happy to collaborate!",
        }),
      }
    );
    const acceptJson = await acceptRes.json();
    assert.equal(acceptRes.status, 200);
    assert.equal(acceptJson.data.isChatUnlocked, true);

    const updatedProfile = await InfluencerProfile.findById(infProfile._id).lean();
    assert.equal(updatedProfile.responseStats.totalResponses, 1);
    assert.equal(
      updatedProfile.responseStats.typicalResponseLabel,
      "Typically responds within 2 hrs"
    );
    console.log("[PASS] Influencer accept unlocks chat & updates responseStats");

    // 9. Business sends clean message -> 201
    const msg1Res = await fetch(
      `${baseUrl}/chat/conversations/${conversationId}/messages`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${bizToken}`,
        },
        body: JSON.stringify({
          content: "Thanks for accepting! Let us finalize the shoot date.",
        }),
      }
    );
    const msg1Json = await msg1Res.json();
    assert.equal(msg1Res.status, 201, "Clean business message should return 201");
    const msg1Id = msg1Json.data.message._id;
    console.log("[PASS] Clean business message sent (201)");

    // 10. Immediate second business message -> 429 cooldown
    const spamRes = await fetch(
      `${baseUrl}/chat/conversations/${conversationId}/messages`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${bizToken}`,
        },
        body: JSON.stringify({ content: "Are you there??" }),
      }
    );
    assert.equal(spamRes.status, 429, "Immediate consecutive message must return 429");
    console.log("[PASS] Immediate second message blocked (429 cooldown)");

    // 11. Backdate lastUserMessageAt by 25h -> allows 1 follow-up (201), blocks 2nd (429)
    await Conversation.updateOne(
      { _id: conversationId },
      { $set: { lastUserMessageAt: new Date(Date.now() - 25 * 60 * 60 * 1000) } }
    );
    const followUp1Res = await fetch(
      `${baseUrl}/chat/conversations/${conversationId}/messages`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${bizToken}`,
        },
        body: JSON.stringify({ content: "Gentle follow-up on our Friday shoot." }),
      }
    );
    assert.equal(followUp1Res.status, 201, "1 follow-up after 24h should succeed");

    // Even if 25h passed again, 2nd follow-up without influencer reply is blocked
    await Conversation.updateOne(
      { _id: conversationId },
      { $set: { lastUserMessageAt: new Date(Date.now() - 25 * 60 * 60 * 1000) } }
    );
    const followUp2Res = await fetch(
      `${baseUrl}/chat/conversations/${conversationId}/messages`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${bizToken}`,
        },
        body: JSON.stringify({ content: "Second follow-up attempt." }),
      }
    );
    assert.equal(followUp2Res.status, 429, "2nd follow-up before reply must return 429");
    console.log("[PASS] 24h cooldown allows 1 follow-up and blocks 2nd");

    // 12. Influencer replies -> resets cooldown & triggers Socket.io event
    const infReplyRes = await fetch(
      `${baseUrl}/chat/conversations/${conversationId}/messages`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${infToken}`,
        },
        body: JSON.stringify({ content: "Friday 4 PM works! See you there." }),
      }
    );
    assert.equal(infReplyRes.status, 201, "Influencer reply should return 201");

    // Give Socket.io a brief moment to deliver message:new
    await new Promise((r) => setTimeout(r, 150));
    const hasSocketMessageNew = wsClient.receivedEvents.some(
      ([evt]) => evt === "message:new"
    );
    assert.ok(hasSocketMessageNew, "Socket.io client should receive message:new");
    console.log("[PASS] Influencer reply resets cooldown & emits Socket.io message:new");

    // 13. Abusive message -> 400 blocked pre-save, NOT in messages, strike incremented
    const countBefore = await Message.countDocuments({ conversationId });
    const abuseRes = await fetch(
      `${baseUrl}/chat/conversations/${conversationId}/messages`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${bizToken}`,
        },
        body: JSON.stringify({
          content: "You are a f u c k i n g scammer, I will blackmail you!",
        }),
      }
    );
    assert.equal(abuseRes.status, 400, "Abusive message must be blocked pre-save (400)");

    const threatRes = await fetch(
      `${baseUrl}/chat/conversations/${conversationId}/messages`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${bizToken}`,
        },
        body: JSON.stringify({
          content: "i will kill your family ",
        }),
      }
    );
    assert.equal(threatRes.status, 400, "Threatening message must be blocked pre-save (400)");

    const countAfter = await Message.countDocuments({ conversationId });
    assert.equal(countAfter, countBefore, "Abusive/threatening messages must NOT be saved in DB");
    const updatedBiz = await User.findById(bizUser._id).lean();
    assert.equal(updatedBiz.moderationStrikes, 2, "Strikes must increment to 2");
    console.log("[PASS] Pre-save moderation blocks abusive & threatening messages (400) & increments strikes");

    // 14. Report message + Admin permanent DB purge
    const reportRes = await fetch(`${baseUrl}/chat/messages/${msg1Id}/report`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${infToken}`,
      },
      body: JSON.stringify({ reason: "Reported for verification test" }),
    });
    assert.equal(reportRes.status, 200);

    const purgeRes = await fetch(
      `${baseUrl}/admin/moderation/messages/${msg1Id}`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${adminToken}` },
      }
    );
    assert.equal(purgeRes.status, 200, "Admin purge should return 200");
    const purgedCheck = await Message.findById(msg1Id);
    assert.equal(purgedCheck, null, "Purged message must be null in MongoDB");
    console.log("[PASS] Report & Admin permanent DB purge verified");

    // 15. Notifications unread count + mark-all-read
    const notifRes = await fetch(`${baseUrl}/notifications`, {
      headers: { Authorization: `Bearer ${bizToken}` },
    });
    const notifJson = await notifRes.json();
    assert.equal(notifRes.status, 200);
    assert.ok(notifJson.data.unreadCount >= 1, "Business user should have unread notifications");

    const markAllRes = await fetch(`${baseUrl}/notifications/read-all`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${bizToken}` },
    });
    assert.equal(markAllRes.status, 200);

    const notifAfterRes = await fetch(`${baseUrl}/notifications`, {
      headers: { Authorization: `Bearer ${bizToken}` },
    });
    assert.equal((await notifAfterRes.json()).data.unreadCount, 0);
    console.log("[PASS] Notifications unread count & mark-all-read");

    console.log("ALL PHASE 3.5 CHECKS PASSED!");
  } finally {
    if (wsClient?.ws) {
      wsClient.ws.close();
    }
    await Notification.deleteMany({ recipientId: { $in: createdUserIds } });
    await ModerationLog.deleteMany({ offenderUserId: { $in: createdUserIds } });
    await Message.deleteMany({ conversationId: { $in: createdConversationIds } });
    await Conversation.deleteMany({ _id: { $in: createdConversationIds } });
    await CollaborationRequest.deleteMany({ _id: { $in: createdRequestIds } });
    await SavedInfluencer.deleteMany({ userId: { $in: createdUserIds } });
    await InfluencerProfile.deleteMany({ _id: { $in: createdProfileIds } });
    await Payment.deleteMany({ _id: { $in: createdPaymentIds } });
    await User.deleteMany({ _id: { $in: createdUserIds } });

    await new Promise((resolve) => server.close(resolve));
    await disconnectDB();
  }
}

run().catch((err) => {
  console.error("Phase 3.5 verification failed:", err);
  process.exit(1);
});

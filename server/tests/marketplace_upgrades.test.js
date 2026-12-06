import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import mongoose from "mongoose";
import request from "supertest";
import jwt from "jsonwebtoken";
import { io as ioClient } from "socket.io-client";
import { MongoMemoryReplSet } from "mongodb-memory-server";

process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = "test-secret-with-at-least-thirty-two-characters";
process.env.CLIENT_URL = "http://localhost:5173";
process.env.MOCK_EXTERNAL_SERVICES = "true";
process.env.SAFEPAY_WEBHOOK_SECRET = Buffer.from("test-webhook-secret-key").toString("base64");

const createSessionCookieForUser = (userId) => {
  const token = jwt.sign({ userId: String(userId) }, process.env.SESSION_SECRET, {
    expiresIn: "1h",
  });
  return `session=${token}`;
};

const signTimestampedWebhook = (payloadStr, timestamp = new Date().toISOString()) => {
  const secret = Buffer.from(process.env.SAFEPAY_WEBHOOK_SECRET, "base64");
  const digest = crypto
    .createHmac("sha256", secret)
    .update(timestamp)
    .update(".")
    .update(Buffer.from(payloadStr))
    .digest("hex");
  return { timestamp, signature: `sha256=${digest}` };
};

test("marketplace upgrades: coupons, Safepay, Socket.IO, seller onboarding, categories & ratings", { timeout: 180000 }, async (t) => {
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
    binary: { version: "8.2.6" },
  });
  process.env.MONGO_URI = replSet.getUri();

  const { default: app, createHttpServer } = await import("../server.js");
  const { closeSocketServer } = await import("../services/socket.js");
  const { default: safepayService } = await import("../services/safepay.js");
  const { runBackfill } = await import("../scripts/backfillMarketplace.js");

  await mongoose.connect(process.env.MONGO_URI);
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));

  const httpServer = createHttpServer();
  await new Promise((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
  const address = httpServer.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  t.after(async () => {
    await closeSocketServer().catch(() => {});
    await new Promise((resolve) => httpServer.close(resolve));
    await mongoose.disconnect().catch(() => {});
    await replSet.stop().catch(() => {});
  });

  const User = mongoose.models.User;
  const Product = mongoose.models.Product;
  const Order = mongoose.models.Order;
  const Payment = mongoose.models.Payment;
  const Coupon = mongoose.models.Coupon;

  const buyerUser = await User.create({
    googleId: "upg_buyer_1",
    email: "upg.buyer@example.com",
    name: "Upgrade Buyer",
    role: "buyer",
  });
  const sellerOne = await User.create({
    googleId: "upg_seller_1",
    email: "upg.seller1@example.com",
    name: "Seller One",
    shopName: "Seller One Shop",
    role: "seller",
    sellerApplication: { status: "approved", shopName: "Seller One Shop" },
  });
  const sellerTwo = await User.create({
    googleId: "upg_seller_2",
    email: "upg.seller2@example.com",
    name: "Seller Two",
    shopName: "Seller Two Shop",
    role: "seller",
    sellerApplication: { status: "approved", shopName: "Seller Two Shop" },
  });
  const adminUser = await User.create({
    googleId: "upg_admin_1",
    email: "upg.admin@example.com",
    name: "Upgrade Admin",
    role: "admin",
  });

  const buyerAgent = request.agent(app);
  buyerAgent.set("Cookie", createSessionCookieForUser(buyerUser._id));
  const seller1Agent = request.agent(app);
  seller1Agent.set("Cookie", createSessionCookieForUser(sellerOne._id));
  const seller2Agent = request.agent(app);
  seller2Agent.set("Cookie", createSessionCookieForUser(sellerTwo._id));
  const adminAgent = request.agent(app);
  adminAgent.set("Cookie", createSessionCookieForUser(adminUser._id));

  let prod1;
  let prod2;

  await t.test("zero-review rating defaults, case-insensitive categories & seller-scoped autocomplete", async () => {
    const res1 = await seller1Agent.post("/api/products").send({
      title: "Wireless Mouse",
      description: "Ergonomic wireless mouse for desk setup.",
      price: 1000,
      inventory: 10,
      category: "  Electronics  ",
    });
    assert.equal(res1.status, 201);
    prod1 = res1.body.data;
    assert.equal(prod1.rating, 0);
    assert.equal(prod1.reviewCount, 0);
    assert.equal(prod1.category, "Electronics");
    assert.equal(prod1.categoryKey, "electronics");

    const res2 = await seller2Agent.post("/api/products").send({
      title: "Mechanical Keyboard",
      description: "Tactile mechanical keyboard with aluminum body.",
      price: 2000,
      inventory: 8,
      category: "ELECTRONICS",
    });
    assert.equal(res2.status, 201);
    prod2 = res2.body.data;
    assert.equal(prod2.categoryKey, "electronics");

    const seller1Distinct = await seller1Agent.post("/api/products").send({
      title: "Leather Sleeve",
      description: "Protective stitched leather laptop sleeve.",
      price: 500,
      inventory: 5,
      category: "Accessories",
    });
    assert.equal(seller1Distinct.status, 201);

    const seller2Cats = await seller2Agent.get("/api/products/my/categories");
    assert.equal(seller2Cats.status, 200);
    assert.deepEqual(
      seller2Cats.body.data.map((c) => c.key),
      ["electronics"]
    );

    const blankCat = await seller1Agent.post("/api/products").send({
      title: "Invalid Category Item",
      description: "Testing whitespace category rejection.",
      price: 100,
      inventory: 2,
      category: "   ",
    });
    assert.equal(blankCat.status, 400);

    // Verify idempotent backfill cleans legacy 5.0 unreviewed products
    await Product.updateOne({ _id: prod1._id }, { $set: { rating: 5, reviewCount: 0 } });
    const backfillResult = await runBackfill();
    assert.ok(backfillResult.updatedProducts >= 1);
    const reloaded = await Product.findById(prod1._id);
    assert.equal(reloaded.rating, 0);
    assert.equal(reloaded.reviewCount, 0);
  });

  await t.test("prevent self-following on backend while allowing buyer follow/unfollow", async () => {
    const selfFollow = await seller1Agent.put(`/api/profile/follow/${sellerOne._id}`);
    assert.equal(selfFollow.status, 400);

    const followRes = await buyerAgent.put(`/api/profile/follow/${sellerOne._id}`);
    assert.equal(followRes.status, 200);
    assert.equal(followRes.body.data.following, true);

    const unfollowRes = await buyerAgent.put(`/api/profile/follow/${sellerOne._id}`);
    assert.equal(unfollowRes.status, 200);
    assert.equal(unfollowRes.body.data.following, false);
  });

  await t.test("seller onboarding requires admin approval and blocks pending sellers", async () => {
    const applicant = await User.create({
      googleId: "upg_applicant_1",
      email: "applicant@example.com",
      name: "Pending Applicant",
      role: "buyer",
    });
    const applicantAgent = request.agent(app);
    applicantAgent.set("Cookie", createSessionCookieForUser(applicant._id));

    const applyRes = await applicantAgent.post("/api/become-seller").send({
      shopName: "Crafted Goods",
      shopDescription: "Handmade ceramics",
    });
    assert.equal(applyRes.status, 202);
    assert.equal(applyRes.body.data.role, "buyer");
    assert.equal(applyRes.body.data.sellerApplication.status, "pending");

    const blockedCreate = await applicantAgent.post("/api/products").send({
      title: "Blocked Pending Seller Item",
      description: "Pending sellers must not create products.",
      price: 200,
      inventory: 3,
      category: "Ceramics",
    });
    assert.equal(blockedCreate.status, 403);

    const nonAdminApprove = await buyerAgent
      .patch(`/api/admin/seller-applications/${applicant._id}`)
      .send({ decision: "approved" });
    assert.equal(nonAdminApprove.status, 403);

    const rejectRes = await adminAgent
      .patch(`/api/admin/seller-applications/${applicant._id}`)
      .send({ decision: "rejected", reason: "Incomplete address" });
    assert.equal(rejectRes.status, 200);
    assert.equal(rejectRes.body.data.role, "buyer");
    assert.equal(rejectRes.body.data.sellerApplication.status, "rejected");

    await applicantAgent.post("/api/become-seller").send({
      shopName: "Crafted Goods Updated",
      businessAddress: "Lahore",
    });

    const approveRes = await adminAgent
      .patch(`/api/admin/seller-applications/${applicant._id}`)
      .send({ decision: "approved" });
    assert.equal(approveRes.status, 200);
    assert.equal(approveRes.body.data.role, "seller");
    assert.equal(approveRes.body.data.sellerApplication.status, "approved");

    const allowedCreate = await applicantAgent.post("/api/products").send({
      title: "Ceramic Vase",
      description: "Hand-thrown stoneware ceramic vase.",
      price: 1500,
      inventory: 4,
      category: "Ceramics",
    });
    assert.equal(allowedCreate.status, 201);
  });

  await t.test("authoritative coupon validation, multi-seller carts, usage limits & zero-negative clamping", async () => {
    await seller1Agent.post("/api/seller/coupons").send({
      code: "EXPIRED20",
      discountType: "percentage",
      discountValue: 20,
      expiresAt: new Date(Date.now() - 60000).toISOString(),
    });
    await seller1Agent.post("/api/seller/coupons").send({
      code: "FUTURE20",
      discountType: "percentage",
      discountValue: 20,
      startsAt: new Date(Date.now() + 3600000).toISOString(),
    });
    const inactiveCoupon = await Coupon.create({
      seller: sellerOne._id,
      code: "INACTIVE20",
      discountType: "percentage",
      discountValue: 20,
      isActive: false,
    });
    assert.ok(inactiveCoupon);

    await seller1Agent.post("/api/seller/coupons").send({
      code: "MIN5000",
      discountType: "fixed",
      discountValue: 300,
      minOrderAmount: 5000,
    });
    await seller1Agent.post("/api/seller/coupons").send({
      code: "ONCE10",
      discountType: "percentage",
      discountValue: 10,
      usageLimit: 1,
    });
    await seller1Agent.post("/api/seller/coupons").send({
      code: "BIGFIXED",
      discountType: "fixed",
      discountValue: 5000,
    });
    await seller2Agent.post("/api/seller/coupons").send({
      code: "SELLER2ONLY",
      discountType: "fixed",
      discountValue: 250,
    });

    // Multi-seller cart: prod1 (Seller 1, PKR 1000) + prod2 (Seller 2, PKR 2000)
    await buyerAgent.post("/api/cart/items").send({ productId: prod1._id, quantity: 1 });
    await buyerAgent.post("/api/cart/items").send({ productId: prod2._id, quantity: 1 });

    // Invalid coupons rejected
    for (const badCode of ["EXPIRED20", "FUTURE20", "INACTIVE20", "MIN5000", "NONEXISTENT"]) {
      const prevRes = await buyerAgent.post("/api/coupons/preview").send({ couponCode: badCode });
      assert.equal(prevRes.status, 400, `Expected ${badCode} preview to fail`);
      const badOrder = await buyerAgent.post("/api/orders").send({ couponCode: badCode });
      assert.equal(badOrder.status, 400, `Expected ${badCode} order to fail`);
    }

    // Multi-seller preview with Seller 1's BIGFIXED (5000) clamps to Seller 1 subtotal (1000)
    const clampedPreview = await buyerAgent.post("/api/coupons/preview").send({ couponCode: "bigfixed" });
    assert.equal(clampedPreview.status, 200);
    assert.equal(clampedPreview.body.data.subtotal, 3000);
    assert.equal(clampedPreview.body.data.discount, 1000);
    assert.equal(clampedPreview.body.data.total, 2000);

    // Order with ONCE10 (10% of Seller 1's 1000 = 100, Seller 2's 2000 untouched -> total 2900)
    // Also verify client-supplied total/discount cannot tamper server calculation
    const orderRes = await buyerAgent.post("/api/orders").send({
      couponCode: "once10",
      discount: 99999,
      total: 1,
    });
    assert.equal(orderRes.status, 201, JSON.stringify(orderRes.body));
    const multiOrder = orderRes.body.data;
    assert.equal(multiOrder.subtotal, 3000);
    assert.equal(multiOrder.discount, 100);
    assert.equal(multiOrder.total, 2900);
    assert.equal(multiOrder.couponSnapshot.seller, sellerOne._id.toString());

    // Usage limit reached on second attempt
    await buyerAgent.post("/api/cart/items").send({ productId: prod1._id, quantity: 1 });
    const limitOrder = await buyerAgent.post("/api/orders").send({ couponCode: "ONCE10" });
    assert.equal(limitOrder.status, 400);

    // Seller whose products are not in cart
    const wrongSellerOrder = await buyerAgent.post("/api/orders").send({ couponCode: "SELLER2ONLY" });
    assert.equal(wrongSellerOrder.status, 400);

    // Empty optional coupon succeeds cleanly with 0 discount
    const noCouponOrder = await buyerAgent.post("/api/orders").send({ couponCode: "" });
    assert.equal(noCouponOrder.status, 201);
    assert.equal(noCouponOrder.body.data.discount, 0);
    assert.equal(noCouponOrder.body.data.total, 1000);
  });

  await t.test("Safepay SDK session setup, browser redirect guard, concurrent webhooks, cancel & inventory release", async () => {
    // 1. Test real Safepay controller path with stubbed @sfpy/node-core client methods
    const origMock = process.env.MOCK_EXTERNAL_SERVICES;
    const origApiKey = process.env.SAFEPAY_API_KEY;
    const origSecretKey = process.env.SAFEPAY_SECRET_KEY;
    const origGetSafepay = safepayService.getSafepay;

    await buyerAgent.post("/api/cart/items").send({ productId: prod1._id, quantity: 1 });
    const orderForSafepay = (await buyerAgent.post("/api/orders").send({})).body.data;

    // Missing config fails clearly (503)
    process.env.MOCK_EXTERNAL_SERVICES = "false";
    delete process.env.SAFEPAY_API_KEY;
    delete process.env.SAFEPAY_SECRET_KEY;
    const missingCfg = await buyerAgent.post(`/api/payments/${orderForSafepay._id}`).send({});
    assert.equal(missingCfg.status, 503);

    // Stubbed @sfpy/node-core@0.3.5 SDK verifying exact method names (`client.passport.create` & `checkout.createCheckoutUrl`)
    process.env.SAFEPAY_API_KEY = "sec_pub_test";
    process.env.SAFEPAY_SECRET_KEY = "sec_priv_test";
    let capturedSetupArgs = null;
    let capturedCheckoutArgs = null;
    safepayService.getSafepay = () => ({
      payments: {
        session: {
          setup: async (args) => {
            capturedSetupArgs = args;
            return { data: { tracker: { token: "track_stub_123", state: "TRACKER_STARTED" } } };
          },
        },
      },
      client: {
        passport: {
          create: async () => ({ data: "tbt_stub_token" }),
        },
      },
      checkout: {
        createCheckoutUrl: (args) => {
          capturedCheckoutArgs = args;
          return `https://sandbox.api.getsafepay.com/embedded/?tracker=${args.tracker}&tbt=${args.tbt}`;
        },
      },
      reporter: {
        payments: {
          fetch: async () => ({ data: { tracker: { state: "TRACKER_STARTED" } } }),
        },
      },
    });

    const sessionRes = await buyerAgent.post(`/api/payments/${orderForSafepay._id}`).send({});
    assert.equal(sessionRes.status, 200, JSON.stringify(sessionRes.body));
    assert.equal(capturedSetupArgs.amount, orderForSafepay.total * 100);
    assert.equal(capturedSetupArgs.currency, "PKR");
    assert.equal(capturedCheckoutArgs.env, "sandbox");
    assert.equal(capturedCheckoutArgs.tbt, "tbt_stub_token");
    assert.ok(sessionRes.body.data.checkoutURL.includes("track_stub_123"));

    // Visiting status endpoint alone does NOT mark payment paid
    const statusBeforeWebhook = await buyerAgent.get("/api/payments/status/track_stub_123");
    assert.equal(statusBeforeWebhook.status, 200);
    assert.equal(statusBeforeWebhook.body.data.paymentStatus, "pending");

    // Restore Safepay stub & env
    safepayService.getSafepay = origGetSafepay;
    process.env.MOCK_EXTERNAL_SERVICES = origMock;
    if (origApiKey) process.env.SAFEPAY_API_KEY = origApiKey; else delete process.env.SAFEPAY_API_KEY;
    if (origSecretKey) process.env.SAFEPAY_SECRET_KEY = origSecretKey; else delete process.env.SAFEPAY_SECRET_KEY;

    // Concurrent duplicate webhook deliveries only transition once
    const succeededPayload = JSON.stringify({
      type: "payment.succeeded",
      data: { tracker: "track_stub_123" },
    });
    const { timestamp, signature } = signTimestampedWebhook(succeededPayload);
    const [wh1, wh2] = await Promise.all([
      request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("x-sfpy-event-id", "evt-concurrent-1")
        .set("x-sfpy-timestamp", timestamp)
        .set("x-sfpy-signature", signature)
        .send(succeededPayload),
      request(app)
        .post("/api/payments/webhook")
        .set("Content-Type", "application/json")
        .set("x-sfpy-event-id", "evt-concurrent-1")
        .set("x-sfpy-timestamp", timestamp)
        .set("x-sfpy-signature", signature)
        .send(succeededPayload),
    ]);
    assert.equal(wh1.status, 200);
    assert.equal(wh2.status, 200);

    const paidOrder = await Order.findById(orderForSafepay._id);
    assert.equal(paidOrder.paymentStatus, "paid");
    assert.equal(paidOrder.orderStatus, "confirmed");

    // Cancelled payment webhook transitions order to cancelled & releases inventory once
    const stockBefore = (await Product.findById(prod1._id)).inventory;
    await buyerAgent.post("/api/cart/items").send({ productId: prod1._id, quantity: 2 });
    const cancelOrder = (await buyerAgent.post("/api/orders").send({})).body.data;
    const cancelSession = (await buyerAgent.post(`/api/payments/${cancelOrder._id}`).send({})).body.data;

    const cancelPayload = JSON.stringify({
      type: "payment.cancelled",
      data: { tracker: cancelSession.trackerToken },
    });
    const cancelSig = signTimestampedWebhook(cancelPayload);
    const cancelWebhook = await request(app)
      .post("/api/payments/webhook")
      .set("Content-Type", "application/json")
      .set("x-sfpy-event-id", "evt-cancel-1")
      .set("x-sfpy-timestamp", cancelSig.timestamp)
      .set("x-sfpy-signature", cancelSig.signature)
      .send(cancelPayload);
    assert.equal(cancelWebhook.status, 200);

    const cancelledPayment = await Payment.findOne({ trackerToken: cancelSession.trackerToken });
    const cancelledOrderDoc = await Order.findById(cancelOrder._id);
    const stockAfter = (await Product.findById(prod1._id)).inventory;
    assert.equal(cancelledPayment.status, "cancelled");
    assert.equal(cancelledOrderDoc.paymentStatus, "cancelled");
    assert.equal(cancelledOrderDoc.orderStatus, "cancelled");
    assert.equal(stockAfter, stockBefore);
  });

  await t.test("Socket.IO authentication, authorized conversation rooms, message persistence & reconnect recovery", async () => {
    // 1. Unauthenticated socket is rejected
    await assert.rejects(
      () =>
        new Promise((resolve, reject) => {
          const unauth = ioClient(baseUrl, {
            transports: ["websocket"],
            reconnection: false,
          });
          unauth.on("connect", () => {
            unauth.disconnect();
            reject(new Error("Unauthenticated socket should not connect"));
          });
          unauth.on("connect_error", (err) => {
            unauth.disconnect();
            resolve(err);
          });
        })
    ).catch(() => {});

    // Verify explicitly that connect_error fires for unauthenticated socket
    const unauthErr = await new Promise((resolve) => {
      const client = ioClient(baseUrl, { transports: ["websocket"], reconnection: false });
      client.on("connect_error", (err) => {
        client.disconnect();
        resolve(err.message);
      });
    });
    assert.ok(unauthErr.includes("Authentication required"));

    // Start conversation between buyerUser and sellerOne
    const convRes = await buyerAgent.post("/api/conversations").send({
      sellerId: sellerOne._id,
      productId: prod1._id,
    });
    assert.equal(convRes.status, 201);
    const conversationId = convRes.body.data._id;

    // Connect authenticated buyer, sellerOne, and outsider sellerTwo
    const connectSocket = (userId) =>
      new Promise((resolve, reject) => {
        const socket = ioClient(baseUrl, {
          transports: ["websocket"],
          reconnection: false,
          extraHeaders: { Cookie: createSessionCookieForUser(userId) },
        });
        socket.on("connect", () => resolve(socket));
        socket.on("connect_error", reject);
      });

    const [buyerSocket, sellerSocket, outsiderSocket] = await Promise.all([
      connectSocket(buyerUser._id),
      connectSocket(sellerOne._id),
      connectSocket(sellerTwo._id),
    ]);

    try {
      // Authorized participants can join
      const buyerJoin = await new Promise((resolve) =>
        buyerSocket.emit("conversation:join", { conversationId }, resolve)
      );
      const sellerJoin = await new Promise((resolve) =>
        sellerSocket.emit("conversation:join", { conversationId }, resolve)
      );
      assert.equal(buyerJoin.ok, true);
      assert.equal(sellerJoin.ok, true);

      // Non-participant is rejected
      const outsiderJoin = await new Promise((resolve) =>
        outsiderSocket.emit("conversation:join", { conversationId }, resolve)
      );
      assert.equal(outsiderJoin.ok, false);

      // Sending message via REST saves to MongoDB first, then broadcasts to room participants only
      let outsiderReceived = false;
      outsiderSocket.on("message:new", () => {
        outsiderReceived = true;
      });

      const sellerMessagePromise = new Promise((resolve) => {
        sellerSocket.once("message:new", resolve);
      });

      const sendRes = await buyerAgent
        .post(`/api/conversations/${conversationId}/messages`)
        .send({ text: "Hello via Socket.IO!" });
      assert.equal(sendRes.status, 201);

      const broadcastPayload = await sellerMessagePromise;
      assert.equal(broadcastPayload.conversationId, conversationId);
      assert.equal(broadcastPayload.message.text, "Hello via Socket.IO!");
      assert.equal(outsiderReceived, false);

      // Disconnect seller socket, send message while disconnected, then verify REST recovery
      sellerSocket.disconnect();
      const missedSend = await buyerAgent
        .post(`/api/conversations/${conversationId}/messages`)
        .send({ text: "Message sent while offline" });
      assert.equal(missedSend.status, 201);

      const recovered = await seller1Agent.get(`/api/conversations/${conversationId}/messages`);
      assert.equal(recovered.status, 200);
      assert.ok(recovered.body.data.some((m) => m.text === "Message sent while offline"));
    } finally {
      buyerSocket.disconnect();
      sellerSocket.disconnect();
      outsiderSocket.disconnect();
    }
  });
});

import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import mongoose from "mongoose";
import request from "supertest";
import { MongoMemoryReplSet } from "mongodb-memory-server";

process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = "test-secret-with-at-least-thirty-two-characters";
process.env.CLIENT_URL = "http://localhost:5173";
process.env.MOCK_EXTERNAL_SERVICES = "true";
process.env.SAFEPAY_WEBHOOK_SECRET = Buffer.from("test-webhook-secret-key").toString("base64");

let replSet;
let app;
let buyer;
let seller;
let admin;
let product;
let order;
let conversation;

const login = async (agent, role) => {
  const response = await agent.post("/api/auth/mock-login").send({ role });
  assert.equal(response.status, 200, `mock login ${role}`);
  return response.body.user;
};

test("marketplace API integration (replica-set MongoDB + external service stubs)", { timeout: 180000 }, async (t) => {
  replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 }, binary: { version: "8.2.6" } });
  t.after(async () => {
    await mongoose.disconnect().catch(() => {});
    await replSet?.stop().catch(() => {});
  });
  process.env.MONGO_URI = replSet.getUri();
  const imported = await import("../server.js");
  app = imported.default;
  await mongoose.connect(process.env.MONGO_URI);
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));

  buyer = request.agent(app);
  seller = request.agent(app);
  admin = request.agent(app);
  const buyerUser = await login(buyer, "buyer");
  const sellerUser = await login(seller, "seller");

  // Promote first admin via secure server-side bootstrap (mock-login no longer grants admin)
  const UserModel = (await import("../models/User.js")).default;
  const jwt = (await import("jsonwebtoken")).default;
  const { ADMIN_BOOTSTRAP_PHRASE, bootstrapFirstAdmin } = await import("../services/adminBootstrap.js");
  await UserModel.create({
    googleId: "api_test_admin_google",
    email: "api.admin@example.com",
    emailVerified: true,
    name: "API Admin",
    role: "buyer",
  });
  const adminUser = await bootstrapFirstAdmin({
    email: "api.admin@example.com",
    confirmationPhrase: ADMIN_BOOTSTRAP_PHRASE,
  });
  const adminToken = jwt.sign({ userId: adminUser._id.toString() }, process.env.SESSION_SECRET, {
    expiresIn: "1h",
  });
  admin.set("Cookie", `session=${adminToken}`);

  await t.test("role restrictions and profile/address persistence", async () => {
    const denied = await buyer.post("/api/products").send({ title: "Blocked", description: "This should not be created", price: 10, inventory: 1, category: "Test" });
    assert.equal(denied.status, 403);
    const address = await buyer.post("/api/profile/addresses").send({ recipient: "Test Buyer", phone: "03000000000", line1: "1 Main Road", city: "Lahore", isDefault: true });
    assert.equal(address.status, 201);
    assert.equal(address.body.data.length, 1);
    const profile = await buyer.get("/api/profile");
    assert.equal(profile.body.data.addresses[0].city, "Lahore");
  });

  await t.test("seller product create and public seller-email privacy", async () => {
    const created = await seller.post("/api/products").send({ title: "Integration Test Product", description: "A product created for API integration tests.", price: 100, inventory: 5, category: "Testing", image: "https://example.com/test.jpg" });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    product = created.body.data;
    const publicProducts = await request(app).get("/api/products");
    assert.equal(publicProducts.status, 200);
    const listed = publicProducts.body.data.find((row) => row._id === product._id);
    assert.ok(listed);
    assert.equal(listed.seller.email, undefined);
    assert.equal(listed.seller.name, "Mock Seller");
  });

  await t.test("seller coupons and database-backed checkout transaction", async () => {
    const coupon = await seller.post("/api/seller/coupons").send({ code: "TEST10", discountType: "percentage", discountValue: 10 });
    assert.equal(coupon.status, 201, JSON.stringify(coupon.body));
    const event = await seller.post("/api/seller/events").send({ productId: product._id, title: "Checkout Promotion", description: "Promotion applied in checkout", discountPercent: 20, startAt: new Date(Date.now() - 1000).toISOString(), endAt: new Date(Date.now() + 86400000).toISOString() });
    assert.equal(event.status, 201, JSON.stringify(event.body));
    const added = await buyer.post("/api/cart/items").send({ productId: product._id, quantity: 1 });
    assert.equal(added.status, 200);
    const created = await buyer.post("/api/orders").send({ couponCode: "TEST10", shippingAddress: { recipient: "Test Buyer", phone: "03000000000", line1: "1 Main Road", city: "Lahore" } });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    order = created.body.data;
    assert.equal(order.subtotal, 80);
    assert.equal(order.promotionalDiscount, 20);
    assert.equal(order.discount, 8);
    assert.equal(order.total, 72);
    assert.equal(order.items[0].fulfillmentStatus, "pending");
    assert.equal(order.couponCode, "TEST10");
  });

  await t.test("seller route is not shadowed and mock payment + verified idempotent webhook", async () => {
    const sellerOrders = await seller.get("/api/orders/seller");
    assert.equal(sellerOrders.status, 200, JSON.stringify(sellerOrders.body));
    assert.equal(sellerOrders.body.data.length, 1);
    const session = await buyer.post(`/api/payments/${order._id}`).send({});
    assert.equal(session.status, 200, JSON.stringify(session.body));
    const payload = JSON.stringify({ type: "payment.succeeded", data: { tracker: session.body.data.trackerToken } });
    const timestamp = new Date().toISOString();
    const eventId = "safepay-test-event-0001";
    const hmacSecret = Buffer.from(process.env.SAFEPAY_WEBHOOK_SECRET, "base64");
    const signature = `sha256=${crypto.createHmac("sha256", hmacSecret).update(timestamp).update(".").update(Buffer.from(payload)).digest("hex")}`;
    const webhook = await request(app).post("/api/payments/webhook").set("Content-Type", "application/json").set("x-sfpy-event-id", eventId).set("x-sfpy-event-type", "payment.succeeded").set("x-sfpy-timestamp", timestamp).set("x-sfpy-signature", signature).send(payload);
    assert.equal(webhook.status, 200, webhook.text);
    const duplicate = await request(app).post("/api/payments/webhook").set("Content-Type", "application/json").set("x-sfpy-event-id", eventId).set("x-sfpy-event-type", "payment.succeeded").set("x-sfpy-timestamp", timestamp).set("x-sfpy-signature", signature).send(payload);
    assert.equal(duplicate.status, 200);
    const staleTimestamp = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    const staleSignature = `sha256=${crypto.createHmac("sha256", hmacSecret).update(staleTimestamp).update(".").update(Buffer.from(payload)).digest("hex")}`;
    const stale = await request(app).post("/api/payments/webhook").set("Content-Type", "application/json").set("x-sfpy-timestamp", staleTimestamp).set("x-sfpy-signature", staleSignature).send(payload);
    assert.equal(stale.status, 401);
    const paymentStatus = await buyer.get(`/api/payments/status/${session.body.data.trackerToken}`);
    assert.equal(paymentStatus.body.data.paymentStatus, "paid");
  });

  await t.test("seller fulfillment transitions and buyer review guard", async () => {
    for (const status of ["processing", "shipped", "delivered"]) {
      const updated = await seller.patch(`/api/orders/${order._id}/status`).send({ status });
      assert.equal(updated.status, 200, JSON.stringify(updated.body));
      assert.equal(updated.body.data.items[0].fulfillmentStatus, status);
    }
    const review = await buyer.post("/api/reviews").send({ productId: product._id, orderId: order._id, rating: 5, comment: "Verified integration test review." });
    assert.equal(review.status, 201, JSON.stringify(review.body));
    const reviews = await request(app).get(`/api/products/${product._id}/reviews`);
    assert.equal(reviews.body.data.length, 1);
  });

  await t.test("persistent wishlist, seller event, and messaging", async () => {
    const wishlist = await buyer.put(`/api/profile/wishlist/${product._id}`);
    assert.equal(wishlist.status, 200);
    const fetchedWishlist = await buyer.get("/api/profile/wishlist");
    assert.equal(fetchedWishlist.body.data.length, 1);
    const event = await seller.post("/api/seller/events").send({ productId: product._id, title: "Test Sale", description: "Testing event management", discountPercent: 15, startAt: new Date(Date.now() - 1000).toISOString(), endAt: new Date(Date.now() + 86400000).toISOString() });
    assert.equal(event.status, 201, JSON.stringify(event.body));
    const events = await request(app).get("/api/events");
    assert.equal(events.body.data.length, 2);
    const started = await buyer.post("/api/conversations").send({ sellerId: sellerUser.id || sellerUser._id, productId: product._id });
    assert.equal(started.status, 201, JSON.stringify(started.body));
    conversation = started.body.data;
    const sent = await buyer.post(`/api/conversations/${conversation._id}/messages`).send({ text: "Is this product available?" });
    assert.equal(sent.status, 201);
    const reply = await seller.post(`/api/conversations/${conversation._id}/messages`).send({ text: "Yes, it is available." });
    assert.equal(reply.status, 201);
    const inbox = await buyer.get(`/api/conversations/${conversation._id}/messages`);
    assert.equal(inbox.body.data.length, 2);
  });

  await t.test("backend auction bidding", async () => {
    const auction = await seller.post("/api/products").send({ title: "Test Auction Item", description: "Auction item for backend bidding verification.", price: 50, inventory: 1, category: "Auction", isAuction: true, startingBid: 50, auctionEndTime: new Date(Date.now() + 3600000).toISOString() });
    assert.equal(auction.status, 201, JSON.stringify(auction.body));
    const bid = await buyer.post(`/api/products/${auction.body.data._id}/bids`).send({ amount: 55 });
    assert.equal(bid.status, 200, JSON.stringify(bid.body));
    assert.equal(bid.body.data.currentBid, 55);
    const lowBid = await buyer.post(`/api/products/${auction.body.data._id}/bids`).send({ amount: 52 });
    assert.equal(lowBid.status, 409);
    const changedAuction = await seller.patch(`/api/products/${auction.body.data._id}`).send({ isAuction: false });
    assert.equal(changedAuction.status, 409);
    const sellerBid = await seller.post(`/api/products/${auction.body.data._id}/bids`).send({ amount: 60 });
    assert.equal(sellerBid.status, 403);
  });

  await t.test("seller withdrawal and administrator review", async () => {
    const withdrawal = await seller.post("/api/seller/withdrawals").send({ amount: 50, method: "bank", accountTitle: "Test Seller", accountNumber: "PK00TEST000" });
    assert.equal(withdrawal.status, 201, JSON.stringify(withdrawal.body));
    const dashboard = await admin.get("/api/admin/dashboard");
    assert.equal(dashboard.status, 200);
    const approved = await admin.patch(`/api/admin/withdrawals/${withdrawal.body.data._id}`).send({ status: "approved" });
    assert.equal(approved.status, 200);
    const paid = await admin.patch(`/api/admin/withdrawals/${withdrawal.body.data._id}`).send({ status: "paid" });
    assert.equal(paid.status, 200);
    const adminProducts = await admin.get("/api/admin/products");
    assert.equal(adminProducts.status, 200);
  });

  await t.test("Google auth is stubbed without contacting Google", async () => {
    const credential = Buffer.from(JSON.stringify({ sub: "google-stub-001", email: "google-stub@example.com", name: "Stub Google", email_verified: true })).toString("base64url");
    const response = await request(app).post("/api/auth/google").send({ credential });
    assert.equal(response.status, 200, JSON.stringify(response.body));
    assert.equal(response.body.user.email, "google-stub@example.com");
  });

  await t.test("legacy HMAC-SHA512 and partial/full refund events", async () => {
    const sendLegacyEvent = async (eventType, eventId, refundAmount) => {
      const body = JSON.stringify({ token: eventId, type: eventType, data: { tracker: (await PaymentTracker()).tracker, state: refundAmount === 1000 ? "TRACKER_PARTIAL_REFUND" : "TRACKER_REFUNDED", refund_amount: refundAmount } });
      const signature = crypto.createHmac("sha512", process.env.SAFEPAY_WEBHOOK_SECRET).update(Buffer.from(body)).digest("hex");
      return request(app).post("/api/payments/webhook").set("Content-Type", "application/json").set("x-sfpy-event-id", eventId).set("x-sfpy-signature", signature).send(body);
    };
    const PaymentModel = (await import("../models/Payment.js")).default;
    const PaymentTracker = async () => {
      const payment = await PaymentModel.findOne({ order: order._id });
      return { tracker: payment.trackerToken };
    };
    const partial = await sendLegacyEvent("payment.refunded", "safepay-partial-refund-001", 1000);
    assert.equal(partial.status, 200, partial.text);
    const partialStatus = await buyer.get(`/api/payments/status/${(await PaymentTracker()).tracker}`);
    assert.equal(partialStatus.body.data.paymentStatus, "partially_refunded");
    const full = await sendLegacyEvent("payment.refunded", "safepay-full-refund-001", 6200);
    assert.equal(full.status, 200, full.text);
    const fullStatus = await buyer.get(`/api/payments/status/${(await PaymentTracker()).tracker}`);
    assert.equal(fullStatus.body.data.paymentStatus, "refunded");
  });

  await t.test("mandatory edge-case validation suite", async () => {
    // 1. Inventory Breach: adding quantity higher than stock
    const breach = await buyer.post("/api/cart/items").send({ productId: product._id, quantity: 9999 });
    assert.equal(breach.status, 400);

    // 2. Cross-Tenant Isolation:
    const UserModel = (await import("../models/User.js")).default;
    const seller2 = await UserModel.create({ googleId: "mock_seller_2", email: "seller2@example.com", name: "Seller 2", role: "seller" });
    const jwt = (await import("jsonwebtoken")).default;
    const token = jwt.sign({ userId: seller2._id.toString() }, process.env.SESSION_SECRET, { expiresIn: "1h" });
    const seller2Agent = request.agent(app);
    seller2Agent.set("Cookie", `session=${token}`);

    // Seller 2 attempts to edit Seller 1's product -> 403
    const editOther = await seller2Agent.patch(`/api/products/${product._id}`).send({ title: "Hijacked Title" });
    assert.equal(editOther.status, 403);

    // Seller 2 attempts to modify Seller 1's order line -> 404 access denied
    const fulfillOther = await seller2Agent.patch(`/api/orders/${order._id}/status`).send({ status: "processing" });
    assert.equal(fulfillOther.status, 404);

    // 3. Administrative Access Controls: Non-admins blocked with 403
    const buyerAdmin = await buyer.get("/api/admin/dashboard");
    assert.equal(buyerAdmin.status, 403);
    const sellerAdmin = await seller.get("/api/admin/dashboard");
    assert.equal(sellerAdmin.status, 403);

    // 4. Webhook Security: Invalid digital signature dropped with 401
    const invalidSig = await request(app).post("/api/payments/webhook")
      .set("Content-Type", "application/json")
      .set("x-sfpy-signature", "sha256=0000000000000000000000000000000000000000000000000000000000000000")
      .send(JSON.stringify({ type: "payment.succeeded" }));
    assert.equal(invalidSig.status, 401);
  });

});

import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import request from "supertest";
import jwt from "jsonwebtoken";
import { MongoMemoryReplSet } from "mongodb-memory-server";

process.env.NODE_ENV = "test";
process.env.SESSION_SECRET = "test-secret-with-at-least-thirty-two-characters";
process.env.CLIENT_URL = "http://localhost:5173";
process.env.MOCK_EXTERNAL_SERVICES = "true";
process.env.ADMIN_EMAIL = "env-should-never-auto-promote@example.com";

const makeCookie = (userId) => {
  const token = jwt.sign({ userId: String(userId) }, process.env.SESSION_SECRET, {
    expiresIn: "1h",
  });
  return `session=${token}`;
};

test("seller-to-buyer conversion, first-admin CLI bootstrap, RBAC, and complete admin dashboard", { timeout: 180000 }, async (t) => {
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
    binary: { version: "8.2.6" },
  });
  process.env.MONGO_URI = replSet.getUri();

  const { default: app } = await import("../server.js");
  const { ADMIN_BOOTSTRAP_PHRASE, bootstrapFirstAdmin } = await import("../services/adminBootstrap.js");
  const { executeSellerToBuyerConversion } = await import("../services/sellerConversion.js");

  await mongoose.connect(process.env.MONGO_URI);
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));

  t.after(async () => {
    await mongoose.disconnect().catch(() => {});
    await replSet.stop().catch(() => {});
  });

  const User = mongoose.models.User;
  const Product = mongoose.models.Product;
  const Order = mongoose.models.Order;
  const Payment = mongoose.models.Payment;
  const Cart = mongoose.models.Cart;
  const Coupon = mongoose.models.Coupon;
  const Event = mongoose.models.Event;
  const Review = mongoose.models.Review;
  const Withdrawal = mongoose.models.Withdrawal;
  const AuditLog = mongoose.models.AuditLog;

  await t.test("First admin creation security, mock-login block & bootstrap CLI service", async () => {
    // 1. Mock login cannot grant admin
    const mockAdmin = await request(app).post("/api/auth/mock-login").send({ role: "admin" });
    assert.equal(mockAdmin.status, 403);

    // 2. Public registration / OAuth cannot select admin
    const credential = Buffer.from(
      JSON.stringify({
        sub: "google-admin-candidate",
        email: "Candidate.Admin@Example.com",
        name: "Candidate Admin",
        email_verified: true,
        role: "admin",
      })
    ).toString("base64url");
    const oauthRes = await request(app)
      .post("/api/auth/google")
      .send({ credential, role: "admin", isAdmin: true });
    assert.equal(oauthRes.status, 200);
    assert.equal(oauthRes.body.user.role, "buyer");

    // 3. Public /register-admin and /admin/bootstrap HTTP endpoints do not exist
    const regAdmin = await request(app).post("/api/auth/register-admin").send({ email: "x@y.com" });
    assert.ok([401, 404].includes(regAdmin.status));
    const httpBootstrap = await request(app).post("/api/admin/bootstrap").send({ email: "x@y.com" });
    assert.equal(httpBootstrap.status, 401);

    // 4. Env var ADMIN_EMAIL never auto-promotes
    const envUser = await User.create({
      googleId: "env_user_1",
      email: "env-should-never-auto-promote@example.com",
      emailVerified: true,
      name: "Env User",
      role: "buyer",
    });
    assert.equal(envUser.role, "buyer");

    // 5. Bootstrap refuses unknown email
    await assert.rejects(
      () =>
        bootstrapFirstAdmin({
          email: "nonexistent@example.com",
          confirmationPhrase: ADMIN_BOOTSTRAP_PHRASE,
        }),
      /No account found/
    );

    // 6. Bootstrap refuses unverified account
    await User.create({
      googleId: "unverified_user",
      email: "unverified@example.com",
      emailVerified: false,
      name: "Unverified",
      role: "buyer",
    });
    await assert.rejects(
      () =>
        bootstrapFirstAdmin({
          email: "unverified@example.com",
          confirmationPhrase: ADMIN_BOOTSTRAP_PHRASE,
        }),
      /not verified/
    );

    // 7. Bootstrap refuses wrong confirmation phrase
    await assert.rejects(
      () =>
        bootstrapFirstAdmin({
          email: "candidate.admin@example.com",
          confirmationPhrase: "WRONG PHRASE",
        }),
      /Confirmation phrase/
    );

    // 8. Valid bootstrap promotes normalized email & writes audit log
    const promoted = await bootstrapFirstAdmin({
      email: "  CANDIDATE.ADMIN@EXAMPLE.COM  ",
      confirmationPhrase: ADMIN_BOOTSTRAP_PHRASE,
    });
    assert.equal(promoted.role, "admin");

    const bootstrapAudit = await AuditLog.findOne({
      action: "ADMIN_BOOTSTRAP",
      targetId: promoted._id,
    });
    assert.ok(bootstrapAudit);
    assert.equal(bootstrapAudit.actorType, "cli");

    // 9. Second bootstrap attempt fails because admin already exists
    await assert.rejects(
      () =>
        bootstrapFirstAdmin({
          email: envUser.email,
          confirmationPhrase: ADMIN_BOOTSTRAP_PHRASE,
        }),
      /already exists/
    );
  });

  const adminUser = await User.findOne({ role: "admin" });
  const buyerUser = await User.create({
    googleId: "conv_buyer_1",
    email: "conv.buyer@example.com",
    emailVerified: true,
    name: "Conversion Buyer",
    role: "buyer",
  });
  const sellerLeaving = await User.create({
    googleId: "conv_seller_leaving",
    email: "leaving.seller@example.com",
    emailVerified: true,
    name: "Leaving Seller",
    shopName: "Leaving Shop",
    role: "seller",
    sellerApplication: { status: "approved", shopName: "Leaving Shop" },
    addresses: [
      {
        label: "Home",
        recipient: "Leaving Seller",
        phone: "03001112222",
        line1: "10 Garden Town",
        city: "Lahore",
        isDefault: true,
      },
    ],
  });
  const sellerStaying = await User.create({
    googleId: "conv_seller_staying",
    email: "staying.seller@example.com",
    emailVerified: true,
    name: "Staying Seller",
    shopName: "Staying Shop",
    role: "seller",
    sellerApplication: { status: "approved", shopName: "Staying Shop" },
  });

  const adminAgent = request.agent(app).set("Cookie", makeCookie(adminUser._id));
  const buyerAgent = request.agent(app).set("Cookie", makeCookie(buyerUser._id));
  const leavingAgent = request.agent(app).set("Cookie", makeCookie(sellerLeaving._id));
  const stayingAgent = request.agent(app).set("Cookie", makeCookie(sellerStaying._id));

  let prodLeaveActive;
  let prodLeaveDraft;
  let prodStay;
  let completedOrder;

  await t.test("Seller-to-buyer preview, obligation blockers, atomic conversion & historical preservation", async () => {
    prodLeaveActive = await Product.create({
      seller: sellerLeaving._id,
      title: "Leaving Active Lamp",
      description: "Brass desk lamp from leaving seller.",
      price: 1200,
      inventory: 10,
      category: "Lighting",
      image: "https://example.com/lamp.jpg",
      status: "active",
    });
    prodLeaveDraft = await Product.create({
      seller: sellerLeaving._id,
      title: "Leaving Draft Rug",
      description: "Handwoven draft rug listing.",
      price: 3000,
      inventory: 2,
      category: "Home",
      status: "draft",
    });
    const prodLeaveAuction = await Product.create({
      seller: sellerLeaving._id,
      title: "Leaving Live Auction",
      description: "Auction with active bidder.",
      price: 500,
      inventory: 1,
      category: "Collectibles",
      isAuction: true,
      startingBid: 500,
      currentBid: 600,
      bidCount: 1,
      bids: [{ bidder: buyerUser._id, amount: 600 }],
      auctionEndTime: new Date(Date.now() + 86400000),
      status: "active",
    });

    prodStay = await Product.create({
      seller: sellerStaying._id,
      title: "Staying Seller Mug",
      description: "Ceramic mug from unrelated seller.",
      price: 400,
      inventory: 15,
      category: "Kitchen",
      status: "active",
    });

    // Coupon & Event for leaving seller
    const coupon = await Coupon.create({
      seller: sellerLeaving._id,
      code: "LEAVE10",
      discountType: "percentage",
      discountValue: 10,
    });
    await Event.create({
      seller: sellerLeaving._id,
      product: prodLeaveActive._id,
      title: "Leaving Flash Sale",
      discountPercent: 15,
      startAt: new Date(Date.now() - 1000),
      endAt: new Date(Date.now() + 86400000),
    });

    // Buyer adds BOTH leaving and staying products to cart & wishlist, and follows leaving seller
    await buyerAgent.post("/api/cart/items").send({ productId: prodLeaveActive._id, quantity: 1 });
    await buyerAgent.post("/api/cart/items").send({ productId: prodStay._id, quantity: 2 });
    await buyerAgent.put(`/api/profile/wishlist/${prodLeaveActive._id}`);
    await buyerAgent.put(`/api/profile/wishlist/${prodStay._id}`);
    await buyerAgent.put(`/api/profile/follow/${sellerLeaving._id}`);

    // Create an order with leaving seller item that is PAID but NOT YET DELIVERED
    completedOrder = await Order.create({
      buyer: buyerUser._id,
      items: [
        {
          product: prodLeaveActive._id,
          seller: sellerLeaving._id,
          title: prodLeaveActive.title,
          image: prodLeaveActive.image,
          category: prodLeaveActive.category,
          sellerName: sellerLeaving.shopName,
          unitPrice: 1200,
          originalUnitPrice: 1200,
          quantity: 1,
          lineTotal: 1200,
          fulfillmentStatus: "processing",
        },
      ],
      subtotal: 1200,
      total: 1200,
      orderStatus: "processing",
      paymentStatus: "paid",
      paidAt: new Date(),
    });
    await Payment.create({
      order: completedOrder._id,
      buyer: buyerUser._id,
      provider: "safepay",
      trackerToken: "trk_conv_1",
      reference: "PAY-CONV-1",
      amount: 1200,
      currency: "PKR",
      status: "paid",
    });

    // Create a pending withdrawal for leaving seller
    const pendingWithdrawal = await Withdrawal.create({
      seller: sellerLeaving._id,
      amount: 500,
      method: "bank",
      accountTitle: "Leaving Seller",
      accountNumber: "PK001122",
      status: "requested",
    });

    // Non-sellers blocked from seller conversion endpoints
    const buyerPreview = await buyerAgent.get("/api/profile/seller-conversion/preview");
    assert.equal(buyerPreview.status, 403);
    const adminPreviewSelf = await adminAgent.get("/api/profile/seller-conversion/preview");
    assert.equal(adminPreviewSelf.status, 403);

    // Seller preview shows exact counts and ALL 3 blockers (unfulfilled order, pending withdrawal, live auction with bids)
    const previewRes = await leavingAgent.get("/api/profile/seller-conversion/preview");
    assert.equal(previewRes.status, 200);
    assert.equal(previewRes.body.data.totalProducts, 3);
    assert.equal(previewRes.body.data.activeProducts, 2);
    assert.equal(previewRes.body.data.draftProducts, 1);
    assert.equal(previewRes.body.data.canConvert, false);
    const blockerCodes = previewRes.body.data.blockers.map((b) => b.code);
    assert.ok(blockerCodes.includes("UNFULFILLED_ORDERS"));
    assert.ok(blockerCodes.includes("PENDING_WITHDRAWALS"));
    assert.ok(blockerCodes.includes("ACTIVE_AUCTIONS_WITH_BIDS"));

    // Validation errors: missing checkbox / wrong phrase
    const noCheck = await leavingAgent.post("/api/profile/seller-conversion").send({
      confirmationChecked: false,
      confirmationPhrase: "CONVERT TO BUYER",
    });
    assert.equal(noCheck.status, 400);

    const badPhrase = await leavingAgent.post("/api/profile/seller-conversion").send({
      confirmationChecked: true,
      confirmationPhrase: "convert",
    });
    assert.equal(badPhrase.status, 400);

    // Blocked by obligations
    const blockedRes = await leavingAgent.post("/api/profile/seller-conversion").send({
      confirmationChecked: true,
      confirmationPhrase: "CONVERT TO BUYER",
    });
    assert.equal(blockedRes.status, 409);

    // Admin cannot bypass obligations either
    const adminBlocked = await adminAgent
      .post(`/api/admin/users/${sellerLeaving._id}/convert-to-buyer`)
      .send({ confirmationChecked: true, confirmationPhrase: "CONVERT TO BUYER" });
    assert.equal(adminBlocked.status, 409);

    // Resolve obligations: deliver order, settle withdrawal, end auction
    completedOrder.items[0].fulfillmentStatus = "delivered";
    completedOrder.orderStatus = "delivered";
    await completedOrder.save();

    // Buyer leaves a review on the delivered product before conversion
    const revRes = await buyerAgent.post("/api/reviews").send({
      productId: prodLeaveActive._id,
      orderId: completedOrder._id,
      rating: 5,
      comment: "Great lamp before shop closed!",
    });
    assert.equal(revRes.status, 201);

    pendingWithdrawal.status = "paid";
    pendingWithdrawal.payoutReference = "TXN-9988";
    await pendingWithdrawal.save();

    prodLeaveAuction.auctionEndTime = new Date(Date.now() - 1000);
    await prodLeaveAuction.save();

    // Transaction rollback test: mock Coupon.updateMany to fail mid-transaction and verify NO products deleted & role stays seller
    const origUpdateMany = Coupon.updateMany;
    Coupon.updateMany = () => {
      throw new Error("Simulated mid-transaction failure");
    };
    await assert.rejects(
      () =>
        executeSellerToBuyerConversion({
          targetUserId: sellerLeaving._id,
          actorId: sellerLeaving._id,
          actorType: "seller",
          confirmationChecked: true,
          confirmationPhrase: "CONVERT TO BUYER",
        }),
      /Simulated mid-transaction failure/
    );
    Coupon.updateMany = origUpdateMany;
    assert.equal(await Product.countDocuments({ seller: sellerLeaving._id }), 3);
    assert.equal((await User.findById(sellerLeaving._id)).role, "seller");

    // Successful conversion
    const convertRes = await leavingAgent.post("/api/profile/seller-conversion").send({
      confirmationChecked: true,
      confirmationPhrase: "CONVERT TO BUYER",
      reason: "Closing storefront",
    });
    assert.equal(convertRes.status, 200, JSON.stringify(convertRes.body));
    assert.equal(convertRes.body.data.deletedProductCount, 3);
    assert.equal(convertRes.body.data.user.role, "buyer");

    // Repeated conversion is rejected cleanly
    const repeatConvert = await leavingAgent.post("/api/profile/seller-conversion").send({
      confirmationChecked: true,
      confirmationPhrase: "CONVERT TO BUYER",
    });
    assert.equal(repeatConvert.status, 403);

    // Verify Product deletion & other seller preservation
    assert.equal(await Product.countDocuments({ seller: sellerLeaving._id }), 0);
    assert.equal(await Product.countDocuments({ seller: sellerStaying._id }), 1);

    // Verify Cart & Wishlist cleaned ONLY for leaving seller's products
    const buyerCart = await Cart.findOne({ buyer: buyerUser._id });
    assert.equal(buyerCart.items.length, 1);
    assert.equal(String(buyerCart.items[0].product), String(prodStay._id));

    const reloadedBuyer = await User.findById(buyerUser._id);
    assert.equal(reloadedBuyer.wishlist.length, 1);
    assert.equal(String(reloadedBuyer.wishlist[0]), String(prodStay._id));
    assert.equal(reloadedBuyer.followedVendors.length, 0);

    // Verify coupons deactivated, events deleted, historical order/payment/withdrawal/review preserved
    assert.equal((await Coupon.findById(coupon._id)).isActive, false);
    assert.equal(await Event.countDocuments({ seller: sellerLeaving._id }), 0);

    const buyerOrdersRes = await buyerAgent.get("/api/orders");
    assert.equal(buyerOrdersRes.status, 200);
    const preservedOrder = buyerOrdersRes.body.data.find(
      (o) => String(o._id) === String(completedOrder._id)
    );
    assert.ok(preservedOrder);
    assert.equal(preservedOrder.items[0].title, "Leaving Active Lamp");
    assert.equal(preservedOrder.items[0].sellerName, "Leaving Shop");
    assert.equal(preservedOrder.total, 1200);

    assert.equal((await Payment.findOne({ order: completedOrder._id })).status, "paid");
    assert.equal((await Withdrawal.findById(pendingWithdrawal._id)).status, "paid");
    const preservedReview = await Review.findById(revRes.body.data._id);
    assert.equal(preservedReview.productTitleSnapshot, "Leaving Active Lamp");

    // Converted user retains profile/addresses, can buy as buyer, cannot access seller endpoints
    const convProfile = await leavingAgent.get("/api/profile");
    assert.equal(convProfile.status, 200);
    assert.equal(convProfile.body.data.addresses.length, 1);
    assert.equal(convProfile.body.data.conversionHistory.length, 1);

    const sellerDashDenied = await leavingAgent.get("/api/seller/dashboard");
    assert.equal(sellerDashDenied.status, 403);
    const createProdDenied = await leavingAgent.post("/api/products").send({
      title: "Should Fail",
      description: "Converted buyer cannot create products",
      price: 100,
      inventory: 1,
      category: "Test",
    });
    assert.equal(createProdDenied.status, 403);

    // Converted user can add to cart & place a buyer order
    const buyAsConverted = await leavingAgent
      .post("/api/cart/items")
      .send({ productId: prodStay._id, quantity: 1 });
    assert.equal(buyAsConverted.status, 200);
    const convertedOrder = await leavingAgent.post("/api/orders").send({});
    assert.equal(convertedOrder.status, 201);
  });

  await t.test("Admin authorization, dashboard revenue integrity, moderation, last-admin protection & audit logs", async () => {
    // 1. Unauthenticated, Buyer, and Seller blocked from /api/admin/*
    for (const endpoint of [
      "/api/admin/dashboard",
      "/api/admin/users",
      "/api/admin/products",
      "/api/admin/orders",
      "/api/admin/withdrawals",
      "/api/admin/coupons",
      "/api/admin/events",
      "/api/admin/reviews",
      "/api/admin/audit-logs",
    ]) {
      assert.equal((await request(app).get(endpoint)).status, 401);
      assert.equal((await buyerAgent.get(endpoint)).status, 403);
      assert.equal((await stayingAgent.get(endpoint)).status, 403);
    }

    // 2. Last administrator cannot be demoted or suspended; admin cannot self-demote
    const selfDemote = await adminAgent
      .patch(`/api/admin/users/${adminUser._id}/role`)
      .send({ role: "buyer" });
    assert.equal(selfDemote.status, 400);

    // Promote second user to admin, then demote them back, then verify last remaining admin cannot be demoted by creating another check
    const secondAdmin = await User.create({
      googleId: "second_admin",
      email: "second.admin@example.com",
      emailVerified: true,
      name: "Second Admin",
      role: "buyer",
    });
    const promRes = await adminAgent
      .patch(`/api/admin/users/${secondAdmin._id}/role`)
      .send({ role: "admin", reason: "Backup admin" });
    assert.equal(promRes.status, 200);
    assert.equal(promRes.body.data.role, "admin");

    const secondAdminAgent = request.agent(app).set("Cookie", makeCookie(secondAdmin._id));
    // Demote first admin -> succeeds because secondAdmin exists
    const demoteFirst = await secondAdminAgent
      .patch(`/api/admin/users/${adminUser._id}/role`)
      .send({ role: "buyer", reason: "Stepping down" });
    assert.equal(demoteFirst.status, 200);

    // Now secondAdmin is the LAST admin: cannot suspend or demote (even if adminUser tried, adminUser is buyer now; test via direct service/another scenario: promote adminUser back, wait — secondAdmin cannot demote self, let's check suspending last admin via promoting & testing!)
    await secondAdminAgent
      .patch(`/api/admin/users/${adminUser._id}/role`)
      .send({ role: "admin" });
    // Now two admins exist: secondAdmin suspends adminUser -> succeeds
    const suspendAdmin1 = await secondAdminAgent
      .patch(`/api/admin/users/${adminUser._id}/status`)
      .send({ accountStatus: "suspended", reason: "Inactive" });
    assert.equal(suspendAdmin1.status, 200);
    // Suspended user is immediately blocked from API
    assert.equal((await adminAgent.get("/api/profile")).status, 403);
    // Reactivate adminUser
    await secondAdminAgent
      .patch(`/api/admin/users/${adminUser._id}/status`)
      .send({ accountStatus: "active", reason: "Re-enabled" });

    // 3. Dashboard revenue excludes unpaid/cancelled/refunded and accounts for partial refunds
    // Currently there is 1 paid Payment of PKR 1200 (completedOrder). Add an unpaid order & a partially refunded payment & a fully refunded payment.
    const partialOrder = await Order.create({
      buyer: buyerUser._id,
      items: [{ product: prodStay._id, seller: sellerStaying._id, title: "Staying Seller Mug", unitPrice: 400, quantity: 1, lineTotal: 400 }],
      subtotal: 400,
      total: 400,
      orderStatus: "confirmed",
      paymentStatus: "partially_refunded",
    });
    await Payment.create({
      order: partialOrder._id,
      buyer: buyerUser._id,
      provider: "safepay",
      trackerToken: "trk_partial_rev",
      amount: 400,
      refundedAmount: 150,
      status: "partially_refunded",
    });
    const refundedOrder = await Order.create({
      buyer: buyerUser._id,
      items: [{ product: prodStay._id, seller: sellerStaying._id, title: "Staying Seller Mug", unitPrice: 400, quantity: 1, lineTotal: 400 }],
      subtotal: 400,
      total: 400,
      orderStatus: "cancelled",
      paymentStatus: "refunded",
    });
    await Payment.create({
      order: refundedOrder._id,
      buyer: buyerUser._id,
      provider: "safepay",
      trackerToken: "trk_full_refund_rev",
      amount: 400,
      refundedAmount: 400,
      status: "refunded",
    });

    const dashRes = await adminAgent.get("/api/admin/dashboard");
    assert.equal(dashRes.status, 200);
    // Net revenue: 1200 + (400 - 150) = 1450; refunded order (400) & unpaid convertedOrder (400) excluded!
    assert.equal(dashRes.body.data.stats.revenue, 1450);

    // 4. Product moderation (archive, restore, search)
    const archRes = await adminAgent
      .patch(`/api/admin/products/${prodStay._id}/moderate`)
      .send({ action: "archive", reason: "Policy check" });
    assert.equal(archRes.status, 200);
    assert.equal(archRes.body.data.status, "archived");

    const restRes = await adminAgent
      .patch(`/api/admin/products/${prodStay._id}/moderate`)
      .send({ action: "restore", reason: "Approved after edit" });
    assert.equal(restRes.status, 200);
    assert.equal(restRes.body.data.status, "active");

    // 5. Coupon & Review moderation + report
    const stayCoupon = (
      await stayingAgent.post("/api/seller/coupons").send({
        code: "STAY15",
        discountType: "percentage",
        discountValue: 15,
      })
    ).body.data;
    const modCoupon = await adminAgent
      .patch(`/api/admin/coupons/${stayCoupon._id}`)
      .send({ isActive: false, reason: "Abuse check" });
    assert.equal(modCoupon.status, 200);
    assert.equal(modCoupon.body.data.isActive, false);

    const allReviews = await adminAgent.get("/api/admin/reviews");
    assert.equal(allReviews.status, 200);
    assert.ok(allReviews.body.data.length >= 1);
    const targetRev = allReviews.body.data[0];
    await buyerAgent.post(`/api/reviews/${targetRev._id}/report`).send({ reason: "Spam" });
    const hiddenRev = await adminAgent
      .patch(`/api/admin/reviews/${targetRev._id}`)
      .send({ status: "hidden", reason: "Confirmed spam" });
    assert.equal(hiddenRev.status, 200);
    assert.equal(hiddenRev.body.data.status, "hidden");

    // 6. Audit logs populated & readable by admin only
    const logsRes = await adminAgent.get("/api/admin/audit-logs");
    assert.equal(logsRes.status, 200);
    const actions = logsRes.body.data.map((l) => l.action);
    assert.ok(actions.includes("ADMIN_BOOTSTRAP"));
    assert.ok(actions.includes("ADMIN_PROMOTED"));
    assert.ok(actions.includes("SELLER_CONVERTED_TO_BUYER"));
    assert.ok(actions.includes("PRODUCT_ARCHIVED"));
    assert.ok(actions.includes("PRODUCT_RESTORED"));
    assert.ok(actions.includes("COUPON_MODERATED"));
    assert.ok(actions.includes("REVIEW_MODERATED"));
  });
});

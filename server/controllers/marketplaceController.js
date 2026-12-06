import mongoose from "mongoose";
import User from "../models/User.js";
import Product from "../models/Product.js";
import Order from "../models/Order.js";
import Coupon from "../models/Coupon.js";
import Event from "../models/Event.js";
import Review from "../models/Review.js";
import Withdrawal from "../models/Withdrawal.js";
import Conversation from "../models/Conversation.js";
import Message from "../models/Message.js";
import Cart from "../models/Cart.js";
import { emitConversationMessage } from "../services/socket.js";
import { evaluateCartCoupon, priceCartItems, roundMoney } from "../utils/coupons.js";

const fail = (res, status, message) => res.status(status).json({ success: false, message });

const calculateSellerRevenue = async (sellerId) => {
  const rows = await Order.aggregate([
    { $match: { paymentStatus: "paid" } },
    { $unwind: "$items" },
    { $match: { "items.seller": sellerId } },
    {
      $group: {
        _id: "$_id",
        sellerSubtotal: { $sum: "$items.lineTotal" },
        orderSubtotal: { $first: "$subtotal" },
        orderDiscount: { $first: "$discount" },
        couponSeller: { $first: "$couponSnapshot.seller" },
      },
    },
    {
      $project: {
        net: {
          $subtract: [
            "$sellerSubtotal",
            {
              $cond: [
                { $ne: ["$couponSeller", null] },
                {
                  $cond: [{ $eq: ["$couponSeller", sellerId] }, "$orderDiscount", 0],
                },
                {
                  $cond: [
                    { $gt: ["$orderSubtotal", 0] },
                    {
                      $multiply: [
                        "$orderDiscount",
                        { $divide: ["$sellerSubtotal", "$orderSubtotal"] },
                      ],
                    },
                    0,
                  ],
                },
              ],
            },
          ],
        },
      },
    },
    { $group: { _id: null, total: { $sum: "$net" } } },
  ]);
  return roundMoney(rows[0]?.total || 0);
};

export const becomeSeller = async (req, res) => {
  if (req.user.role === "admin") {
    return fail(res, 400, "Admin accounts cannot be converted to seller accounts");
  }
  if (req.user.role === "seller") {
    return fail(res, 400, "Your account is already an approved seller");
  }

  const shopName = String(req.body.shopName || "").trim();
  if (shopName.length < 2 || shopName.length > 120) {
    return fail(res, 400, "Shop name must be between 2 and 120 characters");
  }

  req.user.sellerApplication = {
    status: "pending",
    shopName,
    shopDescription: String(req.body.shopDescription || "").trim().slice(0, 1000),
    businessPhone: String(req.body.businessPhone || req.user.phone || "").trim().slice(0, 30),
    businessAddress: String(req.body.businessAddress || "").trim().slice(0, 250),
    rejectionReason: "",
    submittedAt: new Date(),
    reviewedAt: null,
    reviewedBy: null,
  };
  await req.user.save();

  return res.status(202).json({
    success: true,
    message: "Seller application submitted and pending administrator approval",
    data: req.user,
  });
};

export const listSellerApplications = async (req, res) => {
  const applications = await User.find({
    "sellerApplication.status": { $in: ["pending", "approved", "rejected"] },
  })
    .select("-googleId -__v")
    .sort({ "sellerApplication.submittedAt": -1, updatedAt: -1 });
  return res.json({ success: true, data: applications });
};

export const reviewSellerApplication = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return fail(res, 400, "Invalid user ID");
  }
  const { decision, reason = "" } = req.body;
  if (!["approved", "rejected"].includes(decision)) {
    return fail(res, 400, "Decision must be approved or rejected");
  }

  const user = await User.findById(req.params.id).select("-googleId -__v");
  if (!user) return fail(res, 404, "User not found");
  if (user.role === "admin") {
    return fail(res, 400, "Admin accounts cannot be modified through seller review");
  }
  if (!user.sellerApplication || user.sellerApplication.status === "none") {
    return fail(res, 400, "No seller application found for this user");
  }

  if (decision === "approved") {
    user.role = "seller";
    user.shopName = user.sellerApplication.shopName || user.shopName || user.name;
    user.shopDescription = user.sellerApplication.shopDescription || user.shopDescription || "";
    user.sellerApplication.status = "approved";
    user.sellerApplication.rejectionReason = "";
  } else {
    user.role = "buyer";
    user.sellerApplication.status = "rejected";
    user.sellerApplication.rejectionReason = String(reason || "").trim().slice(0, 500);
  }
  user.sellerApplication.reviewedBy = req.user._id;
  user.sellerApplication.reviewedAt = new Date();
  await user.save();

  return res.json({ success: true, data: user });
};

export const sellerDashboard = async (req, res) => {
  const sellerId = req.user._id;
  const [products, orders, events, coupons, withdrawals, totalRevenue] = await Promise.all([
    Product.find({ seller: sellerId }).sort({ createdAt: -1 }).lean(),
    Order.find({ "items.seller": sellerId })
      .populate("buyer", "name avatar")
      .sort({ createdAt: -1 })
      .limit(40)
      .lean(),
    Event.find({ seller: sellerId }).populate("product", "title price image").sort({ createdAt: -1 }).lean(),
    Coupon.find({ seller: sellerId }).sort({ createdAt: -1 }).lean(),
    Withdrawal.find({ seller: sellerId }).sort({ createdAt: -1 }).lean(),
    calculateSellerRevenue(sellerId),
  ]);
  const reservedWithdrawals = withdrawals
    .filter((entry) => entry.status !== "rejected")
    .reduce((sum, entry) => sum + entry.amount, 0);
  const orderList = orders.map((order) => ({
    ...order,
    items: order.items.filter((item) => item.seller.toString() === sellerId.toString()),
  }));
  return res.json({
    success: true,
    data: {
      products,
      orders: orderList,
      events,
      coupons,
      withdrawals,
      stats: {
        productCount: products.length,
        activeProducts: products.filter((p) => p.status === "active").length,
        orderCount: orderList.length,
        totalRevenue,
        availableBalance: Math.max(0, roundMoney(totalRevenue - reservedWithdrawals)),
      },
    },
  });
};

export const createCoupon = async (req, res) => {
  try {
    const {
      code,
      discountType = "percentage",
      discountValue,
      minOrderAmount = 0,
      maxDiscount = null,
      startsAt = null,
      expiresAt = null,
      usageLimit = null,
    } = req.body;
    if (
      !code ||
      !["percentage", "fixed"].includes(discountType) ||
      !Number.isFinite(Number(discountValue)) ||
      Number(discountValue) <= 0
    ) {
      return fail(res, 400, "Enter a coupon code and valid discount");
    }
    if (discountType === "percentage" && Number(discountValue) > 90) {
      return fail(res, 400, "Percentage discount cannot exceed 90%");
    }
    const parsedStartsAt = startsAt ? new Date(startsAt) : null;
    const parsedExpiresAt = expiresAt ? new Date(expiresAt) : null;
    if (parsedStartsAt && Number.isNaN(parsedStartsAt.getTime())) {
      return fail(res, 400, "Invalid coupon start date");
    }
    if (parsedExpiresAt && Number.isNaN(parsedExpiresAt.getTime())) {
      return fail(res, 400, "Invalid coupon expiry date");
    }
    if (parsedStartsAt && parsedExpiresAt && parsedExpiresAt <= parsedStartsAt) {
      return fail(res, 400, "Coupon expiry must be after start date");
    }
    let parsedLimit = null;
    if (usageLimit !== null && usageLimit !== "" && usageLimit !== undefined) {
      parsedLimit = Number(usageLimit);
      if (!Number.isInteger(parsedLimit) || parsedLimit < 1) {
        return fail(res, 400, "Usage limit must be a positive whole number");
      }
    }

    const coupon = await Coupon.create({
      seller: req.user._id,
      code: String(code).trim().toUpperCase(),
      discountType,
      discountValue: Number(discountValue),
      minOrderAmount: Number(minOrderAmount) || 0,
      maxDiscount: maxDiscount === "" || maxDiscount == null ? null : Number(maxDiscount),
      startsAt: parsedStartsAt,
      expiresAt: parsedExpiresAt,
      usageLimit: parsedLimit,
    });
    return res.status(201).json({ success: true, data: coupon });
  } catch (error) {
    return fail(
      res,
      error.code === 11000 ? 409 : 400,
      error.code === 11000 ? "You already use this coupon code" : "Could not create coupon"
    );
  }
};

export const deleteCoupon = async (req, res) => {
  const result = await Coupon.findOneAndDelete({ _id: req.params.id, seller: req.user._id });
  if (!result) return fail(res, 404, "Coupon not found");
  return res.json({ success: true, message: "Coupon deleted" });
};

export const validateCoupon = async (req, res) => {
  const now = new Date();
  const code = String(req.params.code || "").trim().toUpperCase();
  const coupon = await Coupon.findOne({ code });
  if (!coupon || !coupon.isActive) return fail(res, 404, "Coupon is invalid or expired");
  if (coupon.startsAt && new Date(coupon.startsAt) > now) {
    return fail(res, 400, "Coupon is not active yet");
  }
  if (coupon.expiresAt && new Date(coupon.expiresAt) <= now) {
    return fail(res, 400, "Coupon has expired");
  }
  if (coupon.usageLimit != null && coupon.usedCount >= coupon.usageLimit) {
    return fail(res, 400, "Coupon usage limit has been reached");
  }
  return res.json({
    success: true,
    data: {
      code: coupon.code,
      seller: coupon.seller,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      minOrderAmount: coupon.minOrderAmount,
      maxDiscount: coupon.maxDiscount,
      startsAt: coupon.startsAt,
      expiresAt: coupon.expiresAt,
    },
  });
};

export const previewCoupon = async (req, res) => {
  try {
    const cart = await Cart.findOne({ buyer: req.user._id });
    if (!cart || !cart.items.length) {
      return fail(res, 400, "Your cart is empty");
    }
    const now = new Date();
    const { orderItems, subtotal, promotionalDiscount } = await priceCartItems({
      cartItems: cart.items,
      now,
    });
    const { discount, couponSnapshot } = await evaluateCartCoupon({
      couponCode: req.body.couponCode,
      orderItems,
      now,
    });
    return res.json({
      success: true,
      data: {
        subtotal,
        promotionalDiscount,
        discount,
        total: Math.max(0, roundMoney(subtotal - discount)),
        couponSnapshot,
      },
    });
  } catch (error) {
    return fail(res, 400, error.message || "Could not validate coupon");
  }
};

export const publicEvents = async (req, res) => {
  const now = new Date();
  const events = await Event.find({ isActive: true, startAt: { $lte: now }, endAt: { $gt: now } })
    .populate("product", "title description price image category categoryKey inventory")
    .populate("seller", "name shopName avatar")
    .sort({ endAt: 1 });
  return res.json({ success: true, data: events });
};

export const createEvent = async (req, res) => {
  const { productId, title, description = "", discountPercent, startAt, endAt } = req.body;
  if (!mongoose.Types.ObjectId.isValid(productId)) return fail(res, 400, "Select a valid product");
  const product = await Product.findOne({
    _id: productId,
    seller: req.user._id,
    status: "active",
    isAuction: false,
  });
  if (!product) return fail(res, 404, "Active seller product not found");
  const start = new Date(startAt);
  const end = new Date(endAt);
  if (
    !title?.trim() ||
    !Number.isFinite(Number(discountPercent)) ||
    Number(discountPercent) < 1 ||
    Number(discountPercent) > 90 ||
    Number.isNaN(start.getTime()) ||
    Number.isNaN(end.getTime()) ||
    end <= start
  ) {
    return fail(res, 400, "Enter a title, 1–90% discount, and valid event dates");
  }
  const event = await Event.create({
    seller: req.user._id,
    product: product._id,
    title,
    description,
    discountPercent: Number(discountPercent),
    startAt: start,
    endAt: end,
  });
  return res.status(201).json({ success: true, data: event });
};

export const deleteEvent = async (req, res) => {
  const result = await Event.findOneAndDelete({ _id: req.params.id, seller: req.user._id });
  if (!result) return fail(res, 404, "Event not found");
  return res.json({ success: true, message: "Event deleted" });
};

export const createReview = async (req, res) => {
  const { productId, orderId, rating, comment } = req.body;
  if (!mongoose.Types.ObjectId.isValid(productId) || !mongoose.Types.ObjectId.isValid(orderId)) {
    return fail(res, 400, "Invalid product or order");
  }
  const numericRating = Number(rating);
  if (!Number.isInteger(numericRating) || numericRating < 1 || numericRating > 5 || !String(comment || "").trim()) {
    return fail(res, 400, "A 1–5 rating and comment are required");
  }
  const order = await Order.findOne({
    _id: orderId,
    buyer: req.user._id,
    paymentStatus: "paid",
    orderStatus: { $in: ["delivered", "partially_shipped"] },
  });
  if (
    !order ||
    !order.items.some(
      (item) => item.product?.toString() === productId && item.fulfillmentStatus === "delivered"
    )
  ) {
    return fail(res, 403, "A delivered item in a paid order is required before reviewing");
  }
  const product = await Product.findById(productId).select("seller title");
  try {
    const review = await Review.create({
      product: productId,
      productTitleSnapshot: product?.title || "",
      sellerSnapshot: product?.seller || null,
      buyer: req.user._id,
      order: orderId,
      rating: numericRating,
      comment: String(comment).trim(),
    });
    const productSummary = await Review.aggregate([
      { $match: { product: new mongoose.Types.ObjectId(productId), status: { $ne: "hidden" } } },
      { $group: { _id: "$product", average: { $avg: "$rating" }, count: { $sum: 1 } } },
    ]);
    await Product.updateOne(
      { _id: productId },
      {
        $set: {
          rating: roundMoney(productSummary[0]?.average || numericRating),
          reviewCount: productSummary[0]?.count || 1,
        },
      }
    );

    if (product?.seller) {
      const sellerProductIds = await Product.find({ seller: product.seller }).distinct("_id");
      const sellerSummary = await Review.aggregate([
        { $match: { product: { $in: sellerProductIds }, status: { $ne: "hidden" } } },
        { $group: { _id: null, average: { $avg: "$rating" }, count: { $sum: 1 } } },
      ]);
      await User.updateOne(
        { _id: product.seller },
        {
          $set: {
            rating: roundMoney(sellerSummary[0]?.average || numericRating),
            reviewCount: sellerSummary[0]?.count || 1,
          },
        }
      );
    }

    return res.status(201).json({ success: true, data: review });
  } catch (error) {
    return fail(
      res,
      error.code === 11000 ? 409 : 400,
      error.code === 11000 ? "You already reviewed this product" : "Could not create review"
    );
  }
};

export const getProductReviews = async (req, res) => {
  const reviews = await Review.find({
    product: req.params.productId,
    status: { $ne: "hidden" },
  })
    .populate("buyer", "name avatar")
    .sort({ createdAt: -1 });
  return res.json({ success: true, data: reviews });
};

export const reportReview = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) return fail(res, 400, "Invalid review ID");
  const reason = String(req.body.reason || "Inappropriate content").trim().slice(0, 500);
  const review = await Review.findByIdAndUpdate(
    req.params.id,
    { reported: true, reportReason: reason, reportedBy: req.user._id },
    { returnDocument: "after" }
  );
  if (!review) return fail(res, 404, "Review not found");
  return res.json({ success: true, data: review });
};

export const requestWithdrawal = async (req, res) => {
  const amount = Number(req.body.amount);
  if (
    !Number.isFinite(amount) ||
    amount < 1 ||
    !["bank", "easypaisa", "jazzcash"].includes(req.body.method) ||
    !req.body.accountTitle?.trim() ||
    !req.body.accountNumber?.trim()
  ) {
    return fail(res, 400, "Enter a valid amount and payout account details");
  }
  const [totalRevenue, withdrawals] = await Promise.all([
    calculateSellerRevenue(req.user._id),
    Withdrawal.find({ seller: req.user._id, status: { $ne: "rejected" } }),
  ]);
  const committed = withdrawals.reduce((sum, row) => sum + row.amount, 0);
  const available = Math.max(0, roundMoney(totalRevenue - committed));
  if (amount > available) {
    return fail(res, 400, `Requested amount exceeds your available balance of PKR ${available}`);
  }
  const request = await Withdrawal.create({
    seller: req.user._id,
    amount,
    method: req.body.method,
    accountTitle: req.body.accountTitle.trim(),
    accountNumber: req.body.accountNumber.trim(),
  });
  return res.status(201).json({ success: true, data: request });
};

export const getWithdrawals = async (req, res) => {
  const data = await Withdrawal.find({ seller: req.user._id }).sort({ createdAt: -1 });
  return res.json({ success: true, data });
};

export const getAdminDashboard = async (req, res) => {
  const [users, sellers, pendingApplications, products, orders, paid, withdrawals, latestOrders] =
    await Promise.all([
      User.countDocuments(),
      User.countDocuments({ role: "seller" }),
      User.countDocuments({ "sellerApplication.status": "pending" }),
      Product.countDocuments(),
      Order.countDocuments(),
      Order.aggregate([
        { $match: { paymentStatus: "paid" } },
        { $group: { _id: null, revenue: { $sum: "$total" } } },
      ]),
      Withdrawal.find().populate("seller", "name email shopName").sort({ createdAt: -1 }),
      Order.find().populate("buyer", "name email").sort({ createdAt: -1 }).limit(20),
    ]);
  return res.json({
    success: true,
    data: {
      stats: {
        users,
        sellers,
        pendingApplications,
        products,
        orders,
        revenue: paid[0]?.revenue || 0,
      },
      withdrawals,
      latestOrders,
    },
  });
};

export const adminUsers = async (req, res) =>
  res.json({ success: true, data: await User.find().select("-googleId -__v").sort({ createdAt: -1 }) });
export const adminProducts = async (req, res) =>
  res.json({
    success: true,
    data: await Product.find().populate("seller", "name email shopName").sort({ createdAt: -1 }),
  });
export const adminOrders = async (req, res) =>
  res.json({
    success: true,
    data: await Order.find().populate("buyer", "name email").sort({ createdAt: -1 }).limit(200),
  });
export const adminEvents = async (req, res) =>
  res.json({
    success: true,
    data: await Event.find()
      .populate("seller", "name shopName")
      .populate("product", "title")
      .sort({ createdAt: -1 }),
  });

export const setUserRole = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) return fail(res, 400, "Invalid user ID");
  if (req.params.id === req.user._id.toString()) {
    return fail(res, 400, "You cannot change your own administrator role");
  }
  if (!["buyer", "seller", "admin"].includes(req.body.role)) return fail(res, 400, "Invalid role");
  const update = { role: req.body.role };
  if (req.body.role === "seller") {
    update["sellerApplication.status"] = "approved";
    update["sellerApplication.reviewedBy"] = req.user._id;
    update["sellerApplication.reviewedAt"] = new Date();
  }
  const user = await User.findByIdAndUpdate(req.params.id, update, {
    returnDocument: "after",
  }).select("-googleId -__v");
  if (!user) return fail(res, 404, "User not found");
  return res.json({ success: true, data: user });
};

export const deleteAdminProduct = async (req, res) => {
  const product = await Product.findByIdAndUpdate(
    req.params.id,
    { status: "archived" },
    { returnDocument: "after" }
  );
  if (!product) return fail(res, 404, "Product not found");
  return res.json({ success: true, data: product });
};

export const updateWithdrawal = async (req, res) => {
  if (!["approved", "rejected", "paid"].includes(req.body.status)) {
    return fail(res, 400, "Status must be approved, rejected or paid");
  }
  const withdrawal = await Withdrawal.findById(req.params.id);
  if (!withdrawal) return fail(res, 404, "Withdrawal request not found");
  if (withdrawal.status === "paid" || withdrawal.status === "rejected") {
    return fail(res, 409, "This withdrawal request is already closed");
  }
  if (req.body.status === "paid" && withdrawal.status !== "approved") {
    return fail(res, 409, "Approve a withdrawal before marking it paid");
  }
  withdrawal.status = req.body.status;
  withdrawal.adminNote = String(req.body.adminNote || "").slice(0, 500);
  withdrawal.reviewedBy = req.user._id;
  withdrawal.reviewedAt = new Date();
  await withdrawal.save();
  return res.json({ success: true, data: withdrawal });
};

export const createConversation = async (req, res) => {
  const { sellerId, productId } = req.body;
  if (!mongoose.Types.ObjectId.isValid(sellerId) || sellerId === req.user._id.toString()) {
    return fail(res, 400, "Select a valid seller");
  }
  const seller = await User.findOne({ _id: sellerId, role: "seller" });
  if (!seller) return fail(res, 404, "Seller not found");
  let productTitleSnapshot = "";
  if (productId) {
    const product = await Product.findOne({ _id: productId, seller: sellerId, status: "active" });
    if (!product) return fail(res, 404, "Product not found for this seller");
    productTitleSnapshot = product.title || "";
  }
  const participants = [req.user._id, seller._id];
  let conversation = await Conversation.findOne({
    participants: { $all: participants, $size: 2 },
    product: productId || null,
  });
  if (!conversation) {
    conversation = await Conversation.create({
      participants,
      product: productId || null,
      productTitleSnapshot,
    });
  }
  return res.status(201).json({ success: true, data: conversation });
};

export const listConversations = async (req, res) => {
  const data = await Conversation.find({ participants: req.user._id })
    .populate("participants", "name avatar role shopName")
    .populate("product", "title image")
    .sort({ lastMessageAt: -1 });
  return res.json({ success: true, data });
};

export const listMessages = async (req, res) => {
  const conversation = await Conversation.findOne({
    _id: req.params.id,
    participants: req.user._id,
  });
  if (!conversation) return fail(res, 404, "Conversation not found");
  const data = await Message.find({ conversation: conversation._id })
    .populate("sender", "name avatar role")
    .sort({ createdAt: 1 })
    .limit(300);
  await Message.updateMany(
    { conversation: conversation._id, sender: { $ne: req.user._id }, readAt: null },
    { $set: { readAt: new Date() } }
  );
  return res.json({ success: true, data });
};

export const sendMessage = async (req, res) => {
  const text = String(req.body.text || "").trim();
  if (!text || text.length > 3000) {
    return fail(res, 400, "Message must contain 1–3000 characters");
  }
  const conversation = await Conversation.findOne({
    _id: req.params.id,
    participants: req.user._id,
  });
  if (!conversation) return fail(res, 404, "Conversation not found");

  const now = new Date();
  const [message] = await Promise.all([
    Message.create({ conversation: conversation._id, sender: req.user._id, text }),
    Conversation.updateOne(
      { _id: conversation._id },
      { $set: { lastMessage: text.slice(0, 160), lastMessageAt: now } }
    ),
  ]);

  const populated = await message.populate("sender", "name avatar role");
  emitConversationMessage({ conversation, message: populated });

  return res.status(201).json({ success: true, data: populated });
};

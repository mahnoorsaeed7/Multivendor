import mongoose from "mongoose";
import User from "../models/User.js";
import Product from "../models/Product.js";
import Order from "../models/Order.js";
import Payment from "../models/Payment.js";
import Coupon from "../models/Coupon.js";
import Event from "../models/Event.js";
import Review from "../models/Review.js";
import Withdrawal from "../models/Withdrawal.js";
import Cart from "../models/Cart.js";
import Conversation from "../models/Conversation.js";
import AuditLog from "../models/AuditLog.js";
import { recordAuditLog } from "../utils/audit.js";
import {
  executeSellerToBuyerConversion,
  getSellerConversionPreview,
} from "../services/sellerConversion.js";

const fail = (res, status, message) => res.status(status).json({ success: false, message });
const roundMoney = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

export const getAdminDashboard = async (req, res) => {
  const [
    users,
    buyers,
    sellers,
    pendingApplications,
    activeProducts,
    totalProducts,
    orders,
    paidOrders,
    pendingWithdrawals,
    reportedReviews,
    revenueAgg,
    withdrawals,
    latestOrders,
  ] = await Promise.all([
    User.countDocuments(),
    User.countDocuments({ role: "buyer" }),
    User.countDocuments({ role: "seller" }),
    User.countDocuments({ "sellerApplication.status": "pending" }),
    Product.countDocuments({ status: "active" }),
    Product.countDocuments(),
    Order.countDocuments(),
    Order.countDocuments({ paymentStatus: { $in: ["paid", "partially_refunded"] } }),
    Withdrawal.countDocuments({ status: "requested" }),
    Review.countDocuments({ reported: true }),
    Payment.aggregate([
      { $match: { status: { $in: ["paid", "partially_refunded"] } } },
      {
        $group: {
          _id: null,
          grossRevenue: { $sum: "$amount" },
          refundedTotal: { $sum: "$refundedAmount" },
          netRevenue: {
            $sum: {
              $max: [0, { $subtract: ["$amount", { $ifNull: ["$refundedAmount", 0] }] }],
            },
          },
        },
      },
    ]),
    Withdrawal.find().populate("seller", "name email shopName").sort({ createdAt: -1 }),
    Order.find().populate("buyer", "name email").sort({ createdAt: -1 }).limit(20),
  ]);

  const rev = revenueAgg[0] || { grossRevenue: 0, refundedTotal: 0, netRevenue: 0 };

  return res.json({
    success: true,
    data: {
      stats: {
        users,
        buyers,
        sellers,
        pendingApplications,
        activeProducts,
        products: totalProducts,
        orders,
        paidOrders,
        pendingWithdrawals,
        reportedReviews,
        grossRevenue: roundMoney(rev.grossRevenue || 0),
        refundedTotal: roundMoney(rev.refundedTotal || 0),
        revenue: roundMoney(rev.netRevenue || 0),
      },
      withdrawals,
      latestOrders,
    },
  });
};

export const adminUsers = async (req, res) => {
  const filter = {};
  if (req.query.role && ["buyer", "seller", "admin"].includes(req.query.role)) {
    filter.role = req.query.role;
  }
  if (req.query.status && ["active", "suspended"].includes(req.query.status)) {
    filter.accountStatus = req.query.status;
  }
  if (req.query.search?.trim()) {
    const regex = new RegExp(req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ name: regex }, { email: regex }, { shopName: regex }];
  }
  const data = await User.find(filter).select("-googleId -__v").sort({ createdAt: -1 });
  return res.json({ success: true, data });
};

export const setUserRole = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) return fail(res, 400, "Invalid user ID");
  if (req.params.id === req.user._id.toString()) {
    return fail(res, 400, "You cannot change your own administrator role");
  }
  const nextRole = req.body.role;
  if (!["buyer", "seller", "admin"].includes(nextRole)) return fail(res, 400, "Invalid role");

  const target = await User.findById(req.params.id).select("-googleId -__v");
  if (!target) return fail(res, 404, "User not found");

  if (target.role === "admin" && nextRole !== "admin") {
    const activeAdmins = await User.countDocuments({
      role: "admin",
      accountStatus: { $ne: "suspended" },
    });
    if (activeAdmins <= 1) {
      return fail(res, 409, "Cannot demote the last remaining administrator");
    }
  }

  if (nextRole === "admin") {
    if (target.accountStatus === "suspended") {
      return fail(res, 400, "Suspended accounts cannot be promoted to administrator");
    }
    if (target.emailVerified === false) {
      return fail(res, 400, "Unverified accounts cannot be promoted to administrator");
    }
  }

  const previousRole = target.role;
  target.role = nextRole;
  if (nextRole === "seller") {
    target.sellerApplication = {
      ...(target.sellerApplication?.toObject?.() || target.sellerApplication || {}),
      status: "approved",
      shopName: target.shopName || target.name,
      reviewedBy: req.user._id,
      reviewedAt: new Date(),
    };
  }
  await target.save();

  await recordAuditLog({
    actorId: req.user._id,
    actorType: "admin",
    action: nextRole === "admin" ? "ADMIN_PROMOTED" : "USER_ROLE_CHANGED",
    targetType: "User",
    targetId: target._id,
    reason: req.body.reason || "",
    metadata: { email: target.email, previousRole, newRole: nextRole },
  });

  return res.json({ success: true, data: target });
};

export const setUserStatus = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) return fail(res, 400, "Invalid user ID");
  if (req.params.id === req.user._id.toString()) {
    return fail(res, 400, "You cannot suspend your own administrator account");
  }
  const { accountStatus, reason = "" } = req.body;
  if (!["active", "suspended"].includes(accountStatus)) {
    return fail(res, 400, "Status must be active or suspended");
  }

  const target = await User.findById(req.params.id).select("-googleId -__v");
  if (!target) return fail(res, 404, "User not found");

  if (target.role === "admin" && accountStatus === "suspended") {
    const activeAdmins = await User.countDocuments({
      role: "admin",
      accountStatus: { $ne: "suspended" },
    });
    if (activeAdmins <= 1) {
      return fail(res, 409, "Cannot suspend the last remaining administrator");
    }
  }

  target.accountStatus = accountStatus;
  if (accountStatus === "suspended") {
    target.suspendedAt = new Date();
    target.suspendedReason = String(reason || "").trim().slice(0, 500);
    target.suspendedBy = req.user._id;
  } else {
    target.suspendedAt = null;
    target.suspendedReason = "";
    target.suspendedBy = null;
  }
  await target.save();

  await recordAuditLog({
    actorId: req.user._id,
    actorType: "admin",
    action: accountStatus === "suspended" ? "USER_SUSPENDED" : "USER_REACTIVATED",
    targetType: "User",
    targetId: target._id,
    reason,
    metadata: { email: target.email, accountStatus },
  });

  return res.json({ success: true, data: target });
};

export const previewSellerConversionAdmin = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return fail(res, 400, "Invalid user ID");
    const preview = await getSellerConversionPreview(req.params.id);
    return res.json({ success: true, data: preview });
  } catch (error) {
    return next(error);
  }
};

export const convertSellerToBuyerAdmin = async (req, res, next) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) return fail(res, 400, "Invalid user ID");
    const result = await executeSellerToBuyerConversion({
      targetUserId: req.params.id,
      actorId: req.user._id,
      actorType: "admin",
      confirmationChecked: req.body.confirmationChecked,
      confirmationPhrase: req.body.confirmationPhrase,
      reason: req.body.reason || "Admin-initiated seller-to-buyer conversion",
    });
    return res.json({
      success: true,
      message: "Seller account converted to buyer account.",
      data: result,
    });
  } catch (error) {
    return next(error);
  }
};

export const listSellerApplications = async (req, res) => {
  const applications = await User.find({
    "sellerApplication.status": { $in: ["pending", "approved", "rejected"] },
  })
    .select("-googleId -__v")
    .populate("sellerApplication.reviewedBy", "name email")
    .sort({ "sellerApplication.submittedAt": -1, updatedAt: -1 });
  return res.json({ success: true, data: applications });
};

export const reviewSellerApplication = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) return fail(res, 400, "Invalid user ID");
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

  await recordAuditLog({
    actorId: req.user._id,
    actorType: "admin",
    action: decision === "approved" ? "SELLER_APP_APPROVED" : "SELLER_APP_REJECTED",
    targetType: "User",
    targetId: user._id,
    reason,
    metadata: { email: user.email, shopName: user.sellerApplication.shopName },
  });

  return res.json({ success: true, data: user });
};

export const adminProducts = async (req, res) => {
  const filter = {};
  if (req.query.status && ["active", "draft", "inactive", "archived"].includes(req.query.status)) {
    filter.status = req.query.status;
  }
  if (req.query.category?.trim()) {
    filter.categoryKey = req.query.category.trim().toLowerCase();
  }
  if (req.query.search?.trim()) {
    const regex = new RegExp(req.query.search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ title: regex }, { category: regex }];
  }
  const data = await Product.find(filter)
    .populate("seller", "name email shopName")
    .populate("moderatedBy", "name email")
    .sort({ createdAt: -1 });
  return res.json({ success: true, data });
};

export const deleteAdminProduct = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) return fail(res, 400, "Invalid product ID");
  const product = await Product.findByIdAndUpdate(
    req.params.id,
    {
      status: "archived",
      moderationReason: String(req.body?.reason || "Archived by administrator").slice(0, 500),
      moderatedBy: req.user._id,
      moderatedAt: new Date(),
    },
    { returnDocument: "after" }
  );
  if (!product) return fail(res, 404, "Product not found");

  await recordAuditLog({
    actorId: req.user._id,
    actorType: "admin",
    action: "PRODUCT_ARCHIVED",
    targetType: "Product",
    targetId: product._id,
    reason: product.moderationReason,
    metadata: { title: product.title, seller: product.seller },
  });

  return res.json({ success: true, data: product });
};

export const moderateAdminProduct = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) return fail(res, 400, "Invalid product ID");
  const { action, reason = "" } = req.body;
  if (!["archive", "restore", "delete"].includes(action)) {
    return fail(res, 400, "Action must be archive, restore, or delete");
  }

  const product = await Product.findById(req.params.id).populate("seller", "name shopName");
  if (!product) return fail(res, 404, "Product not found");

  if (action === "archive" || action === "restore") {
    product.status = action === "archive" ? "archived" : "active";
    product.moderationReason = String(reason || "").trim().slice(0, 500);
    product.moderatedBy = req.user._id;
    product.moderatedAt = new Date();
    await product.save();

    await recordAuditLog({
      actorId: req.user._id,
      actorType: "admin",
      action: action === "archive" ? "PRODUCT_ARCHIVED" : "PRODUCT_RESTORED",
      targetType: "Product",
      targetId: product._id,
      reason,
      metadata: { title: product.title },
    });

    return res.json({ success: true, data: product });
  }

  // Permanent deletion with historical order/review/conversation snapshot preservation
  const sellerDisplayName = product.seller?.shopName || product.seller?.name || "Seller";
  const sellerId = product.seller?._id || product.seller;

  const orders = await Order.find({ "items.product": product._id });
  for (const order of orders) {
    let dirty = false;
    for (const item of order.items) {
      if (String(item.product) === String(product._id)) {
        if (!item.image && product.image) {
          item.image = product.image;
          dirty = true;
        }
        if (!item.category && product.category) {
          item.category = product.category;
          dirty = true;
        }
        if (!item.sellerName) {
          item.sellerName = sellerDisplayName;
          dirty = true;
        }
      }
    }
    if (dirty) await order.save();
  }

  await Review.updateMany(
    { product: product._id },
    { $set: { productTitleSnapshot: product.title, sellerSnapshot: sellerId } }
  );
  await Conversation.updateMany(
    { product: product._id },
    { $set: { productTitleSnapshot: product.title, product: null } }
  );

  await Promise.all([
    Cart.updateMany({ "items.product": product._id }, { $pull: { items: { product: product._id } } }),
    User.updateMany({ wishlist: product._id }, { $pull: { wishlist: product._id } }),
    Event.deleteMany({ product: product._id }),
    Product.deleteOne({ _id: product._id }),
  ]);

  await recordAuditLog({
    actorId: req.user._id,
    actorType: "admin",
    action: "PRODUCT_DELETED",
    targetType: "Product",
    targetId: product._id,
    reason: reason || "Prohibited or invalid listing removed",
    metadata: { title: product.title, sellerId },
  });

  return res.json({ success: true, message: "Product permanently removed", data: { _id: product._id, deleted: true } });
};

export const adminOrders = async (req, res) => {
  const filter = {};
  if (req.query.orderStatus) filter.orderStatus = req.query.orderStatus;
  if (req.query.paymentStatus) filter.paymentStatus = req.query.paymentStatus;

  const orders = await Order.find(filter)
    .populate("buyer", "name email")
    .populate("items.seller", "name email shopName")
    .sort({ createdAt: -1 })
    .limit(200)
    .lean();

  const orderIds = orders.map((o) => o._id);
  const payments = await Payment.find({ order: { $in: orderIds } })
    .sort({ createdAt: -1 })
    .lean();
  const paymentByOrder = new Map();
  for (const p of payments) {
    const key = String(p.order);
    if (!paymentByOrder.has(key)) paymentByOrder.set(key, p);
  }

  let data = orders.map((order) => ({
    ...order,
    payment: paymentByOrder.get(String(order._id)) || null,
  }));

  if (req.query.search?.trim()) {
    const q = req.query.search.trim().toLowerCase();
    data = data.filter((order) => {
      const idMatch = String(order._id).toLowerCase().includes(q);
      const buyerMatch =
        order.buyer?.name?.toLowerCase().includes(q) ||
        order.buyer?.email?.toLowerCase().includes(q);
      const sellerMatch = order.items?.some(
        (i) =>
          i.sellerName?.toLowerCase().includes(q) ||
          i.seller?.shopName?.toLowerCase().includes(q) ||
          i.seller?.name?.toLowerCase().includes(q)
      );
      return idMatch || buyerMatch || sellerMatch;
    });
  }

  return res.json({ success: true, data });
};

export const adminWithdrawals = async (req, res) => {
  const filter = {};
  if (req.query.status && ["requested", "approved", "rejected", "paid"].includes(req.query.status)) {
    filter.status = req.query.status;
  }
  const data = await Withdrawal.find(filter)
    .populate("seller", "name email shopName")
    .populate("reviewedBy", "name email")
    .sort({ createdAt: -1 });
  return res.json({ success: true, data });
};

export const updateWithdrawal = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) return fail(res, 400, "Invalid withdrawal ID");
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

  const previousStatus = withdrawal.status;
  withdrawal.status = req.body.status;
  withdrawal.adminNote = String(req.body.adminNote || "").slice(0, 500);
  if (req.body.payoutReference !== undefined) {
    withdrawal.payoutReference = String(req.body.payoutReference || "").trim().slice(0, 120);
  }
  withdrawal.reviewedBy = req.user._id;
  withdrawal.reviewedAt = new Date();
  await withdrawal.save();

  await recordAuditLog({
    actorId: req.user._id,
    actorType: "admin",
    action: "WITHDRAWAL_UPDATED",
    targetType: "Withdrawal",
    targetId: withdrawal._id,
    reason: withdrawal.adminNote,
    metadata: {
      seller: withdrawal.seller,
      amount: withdrawal.amount,
      previousStatus,
      newStatus: withdrawal.status,
      payoutReference: withdrawal.payoutReference || "",
    },
  });

  return res.json({ success: true, data: withdrawal });
};

export const adminCoupons = async (req, res) => {
  const data = await Coupon.find()
    .populate("seller", "name email shopName")
    .sort({ createdAt: -1 });
  return res.json({ success: true, data });
};

export const moderateAdminCoupon = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) return fail(res, 400, "Invalid coupon ID");
  const isActive = Boolean(req.body.isActive);
  const coupon = await Coupon.findByIdAndUpdate(
    req.params.id,
    { isActive },
    { returnDocument: "after" }
  ).populate("seller", "name email shopName");
  if (!coupon) return fail(res, 404, "Coupon not found");

  await recordAuditLog({
    actorId: req.user._id,
    actorType: "admin",
    action: "COUPON_MODERATED",
    targetType: "Coupon",
    targetId: coupon._id,
    reason: req.body.reason || (isActive ? "Coupon re-enabled" : "Coupon disabled by admin"),
    metadata: { code: coupon.code, isActive },
  });

  return res.json({ success: true, data: coupon });
};

export const adminEvents = async (req, res) => {
  const data = await Event.find()
    .populate("seller", "name shopName")
    .populate("product", "title")
    .sort({ createdAt: -1 });
  return res.json({ success: true, data });
};

export const moderateAdminEvent = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) return fail(res, 400, "Invalid event ID");
  const isActive = Boolean(req.body.isActive);
  const event = await Event.findByIdAndUpdate(
    req.params.id,
    { isActive },
    { returnDocument: "after" }
  )
    .populate("seller", "name shopName")
    .populate("product", "title");
  if (!event) return fail(res, 404, "Event not found");

  await recordAuditLog({
    actorId: req.user._id,
    actorType: "admin",
    action: "EVENT_MODERATED",
    targetType: "Event",
    targetId: event._id,
    reason: req.body.reason || (isActive ? "Event re-enabled" : "Event disabled by admin"),
    metadata: { title: event.title, isActive },
  });

  return res.json({ success: true, data: event });
};

export const adminReviews = async (req, res) => {
  const filter = {};
  if (req.query.reported === "true") filter.reported = true;
  if (req.query.status && ["visible", "hidden"].includes(req.query.status)) {
    filter.status = req.query.status;
  }
  const data = await Review.find(filter)
    .populate("product", "title")
    .populate("buyer", "name email")
    .populate("moderatedBy", "name email")
    .sort({ reported: -1, createdAt: -1 });
  return res.json({ success: true, data });
};

export const moderateAdminReview = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) return fail(res, 400, "Invalid review ID");
  const { status, reason = "" } = req.body;
  if (!["visible", "hidden"].includes(status)) {
    return fail(res, 400, "Status must be visible or hidden");
  }

  const review = await Review.findById(req.params.id);
  if (!review) return fail(res, 404, "Review not found");

  review.status = status;
  review.moderationReason = String(reason || "").trim().slice(0, 500);
  review.moderatedBy = req.user._id;
  review.moderatedAt = new Date();
  if (status === "visible") {
    review.reported = false;
  }
  await review.save();

  // Recompute visible review rating on product & seller if product still exists
  const product = await Product.findById(review.product);
  if (product) {
    const productSummary = await Review.aggregate([
      { $match: { product: product._id, status: { $ne: "hidden" } } },
      { $group: { _id: "$product", average: { $avg: "$rating" }, count: { $sum: 1 } } },
    ]);
    product.rating = productSummary[0]?.count ? roundMoney(productSummary[0].average) : 0;
    product.reviewCount = productSummary[0]?.count || 0;
    await product.save();

    const sellerProductIds = await Product.find({ seller: product.seller }).distinct("_id");
    const sellerSummary = await Review.aggregate([
      { $match: { product: { $in: sellerProductIds }, status: { $ne: "hidden" } } },
      { $group: { _id: null, average: { $avg: "$rating" }, count: { $sum: 1 } } },
    ]);
    await User.updateOne(
      { _id: product.seller },
      {
        $set: {
          rating: sellerSummary[0]?.count ? roundMoney(sellerSummary[0].average) : 0,
          reviewCount: sellerSummary[0]?.count || 0,
        },
      }
    );
  }

  await recordAuditLog({
    actorId: req.user._id,
    actorType: "admin",
    action: "REVIEW_MODERATED",
    targetType: "Review",
    targetId: review._id,
    reason,
    metadata: { status, productId: review.product },
  });

  return res.json({ success: true, data: review });
};

export const adminAuditLogs = async (req, res) => {
  const filter = {};
  if (req.query.action?.trim()) filter.action = req.query.action.trim();
  if (req.query.targetType?.trim()) filter.targetType = req.query.targetType.trim();

  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
  const data = await AuditLog.find(filter)
    .populate("actorId", "name email role")
    .sort({ createdAt: -1 })
    .limit(limit);
  return res.json({ success: true, data });
};

import mongoose from "mongoose";
import Cart from "../models/Cart.js";
import Product from "../models/Product.js";
import Order from "../models/Order.js";
import Coupon from "../models/Coupon.js";
import { evaluateCartCoupon, priceCartItems, roundMoney } from "../utils/coupons.js";

export const createOrder = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();
    const cart = await Cart.findOne({ buyer: req.user._id }).session(session);
    if (!cart || !cart.items.length) {
      await session.abortTransaction();
      return res.status(400).json({ success: false, message: "Cart is empty" });
    }

    const now = new Date();
    const { orderItems, subtotal, promotionalDiscount } = await priceCartItems({
      cartItems: cart.items,
      now,
      session,
    });

    const { validCoupon, couponCode, discount, couponSnapshot } = await evaluateCartCoupon({
      couponCode: req.body.couponCode,
      orderItems,
      now,
      session,
    });

    if (validCoupon) {
      const claimed = await Coupon.findOneAndUpdate(
        {
          _id: validCoupon._id,
          isActive: true,
          $or: [
            { usageLimit: null },
            { $expr: { $lt: ["$usedCount", "$usageLimit"] } },
          ],
        },
        { $inc: { usedCount: 1 } },
        { session, returnDocument: "after" }
      );
      if (!claimed) {
        throw new Error("Coupon usage limit has been reached");
      }
    }

    for (const item of orderItems) {
      const result = await Product.updateOne(
        { _id: item.product, status: "active", inventory: { $gte: item.quantity } },
        { $inc: { inventory: -item.quantity } },
        { session }
      );
      if (result.modifiedCount !== 1) {
        throw new Error(`Inventory changed for ${item.title}. Please retry.`);
      }
    }

    const finalTotal = Math.max(0, roundMoney(subtotal - discount));
    const [order] = await Order.create(
      [
        {
          buyer: req.user._id,
          items: orderItems,
          subtotal,
          discount,
          promotionalDiscount,
          couponCode,
          couponSnapshot: couponSnapshot || undefined,
          total: finalTotal,
          currency: "PKR",
          shippingAddress: req.body.shippingAddress || null,
          orderStatus: "pending_payment",
          paymentStatus: "unpaid",
        },
      ],
      { session }
    );

    cart.items = [];
    await cart.save({ session });
    await session.commitTransaction();
    return res.status(201).json({
      success: true,
      message: "Order created successfully",
      data: order,
    });
  } catch (error) {
    if (session.inTransaction()) await session.abortTransaction();
    return res.status(400).json({
      success: false,
      message: error.message || "Failed to create order",
    });
  } finally {
    await session.endSession();
  }
};

export const getBuyerOrders = async (req, res) => {
  try {
    const orders = await Order.find({ buyer: req.user._id }).sort({ createdAt: -1 }).select("-__v");
    return res.status(200).json({ success: true, count: orders.length, data: orders });
  } catch {
    return res.status(500).json({ success: false, message: "Failed to fetch orders" });
  }
};

export const getBuyerOrderById = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return res.status(400).json({ success: false, message: "Invalid order ID" });
  }
  const order = await Order.findOne({ _id: req.params.id, buyer: req.user._id });
  if (!order) return res.status(404).json({ success: false, message: "Order not found" });
  return res.status(200).json({ success: true, data: order });
};

export const getSellerOrders = async (req, res) => {
  const orders = await Order.find({ "items.seller": req.user._id })
    .populate("buyer", "name avatar")
    .sort({ createdAt: -1 })
    .lean();
  const data = orders.map((order) => {
    const items = order.items.filter(
      (item) => item.seller.toString() === req.user._id.toString()
    );
    return {
      ...order,
      items,
      sellerSubtotal: roundMoney(items.reduce((sum, item) => sum + item.lineTotal, 0)),
    };
  });
  return res.status(200).json({ success: true, count: data.length, data });
};

export const updateOrderStatus = async (req, res) => {
  const { status } = req.body;
  const transitions = { pending: "processing", processing: "shipped", shipped: "delivered" };
  if (!Object.values(transitions).includes(status)) {
    return res.status(400).json({ success: false, message: "Invalid fulfillment status" });
  }
  const order = await Order.findOne({ _id: req.params.id, "items.seller": req.user._id });
  if (!order) return res.status(404).json({ success: false, message: "Order not found or access denied" });
  if (order.paymentStatus !== "paid") {
    return res.status(400).json({ success: false, message: "Only paid orders can be fulfilled" });
  }
  const sellerItems = order.items.filter(
    (item) => item.seller.toString() === req.user._id.toString()
  );
  if (!sellerItems.length || sellerItems.some((item) => transitions[item.fulfillmentStatus] !== status)) {
    return res.status(409).json({
      success: false,
      message: "Invalid status transition for one or more seller items",
    });
  }
  sellerItems.forEach((item) => {
    item.fulfillmentStatus = status;
  });
  const statuses = order.items.map((item) => item.fulfillmentStatus);
  if (statuses.every((value) => value === "delivered")) order.orderStatus = "delivered";
  else if (statuses.every((value) => value === "shipped" || value === "delivered"))
    order.orderStatus = "shipped";
  else if (statuses.some((value) => value === "shipped" || value === "delivered"))
    order.orderStatus = "partially_shipped";
  else if (statuses.every((value) => value === "processing")) order.orderStatus = "processing";
  else order.orderStatus = "confirmed";
  await order.save();
  return res.status(200).json({ success: true, data: order });
};

import mongoose from "mongoose";

const orderItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Product",
      required: false,
    },

    seller: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
    },

    image: {
      type: String,
      default: "",
    },

    category: {
      type: String,
      default: "",
    },

    sellerName: {
      type: String,
      default: "",
    },

    unitPrice: {
      type: Number,
      required: true,
      min: 0.01,
    },
    originalUnitPrice: { type: Number, default: null, min: 0.01 },

    quantity: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "Quantity must be a whole number",
      },
    },

    lineTotal: { type: Number, required: true, min: 0 },
    fulfillmentStatus: {
      type: String,
      enum: ["pending", "processing", "shipped", "delivered"],
      default: "pending",
    },
  },
  {
    _id: false,
  }
);

const orderSchema = new mongoose.Schema(
  {
    buyer: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },

    items: {
      type: [orderItemSchema],
      required: true,
      validate: {
        validator: (items) => items.length > 0,
        message: "Order must contain at least one item",
      },
    },

    subtotal: {
      type: Number,
      required: true,
      min: 0,
    },

    total: { type: Number, required: true, min: 0 },
    discount: { type: Number, default: 0, min: 0 },
    promotionalDiscount: { type: Number, default: 0, min: 0 },
    couponCode: { type: String, default: "" },
    couponSnapshot: {
      couponId: { type: mongoose.Schema.Types.ObjectId, ref: "Coupon", default: null },
      seller: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
      code: { type: String, default: "" },
      discountType: { type: String, enum: ["percentage", "fixed", ""], default: "" },
      discountValue: { type: Number, default: 0 },
      eligibleSubtotal: { type: Number, default: 0 },
      discountAmount: { type: Number, default: 0 },
    },
    shippingAddress: { type: mongoose.Schema.Types.Mixed, default: null },

    currency: {
      type: String,
      enum: ["PKR"],
      default: "PKR",
    },

    orderStatus: {
      type: String,
      enum: [
        "pending_payment",
        "confirmed",
        "processing",
        "shipped",
        "partially_shipped",
        "delivered",
        "cancelled",
      ],
      default: "pending_payment",
      index: true,
    },

    paymentStatus: {
      type: String,
      enum: [
        "unpaid",
        "pending",
        "processing",
        "paid",
        "failed",
        "cancelled",
        "partially_refunded",
        "refunded",
      ],
      default: "unpaid",
      index: true,
    },

    inventoryReleased: {
      type: Boolean,
      default: false,
    },

    cancelledAt: {
      type: Date,
      default: null,
    },

    paidAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

const Order = mongoose.model("Order", orderSchema);

export default Order;

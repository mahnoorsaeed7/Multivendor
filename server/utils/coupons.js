import Coupon from "../models/Coupon.js";
import Event from "../models/Event.js";
import Product from "../models/Product.js";

export const roundMoney = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

export const priceCartItems = async ({ cartItems, now = new Date(), session = null }) => {
  const orderItems = [];
  let subtotal = 0;
  let promotionalDiscount = 0;

  for (const cartItem of cartItems) {
    const productQuery = Product.findById(cartItem.product).populate("seller", "name shopName");
    if (session) productQuery.session(session);
    const product = await productQuery;

    if (!product || product.status !== "active") {
      throw new Error("A cart product is no longer available");
    }
    if (product.isAuction) {
      throw new Error("Auction items cannot be checked out through the standard cart");
    }
    if (product.inventory < cartItem.quantity) {
      throw new Error(`Insufficient inventory for ${product.title}`);
    }

    const sellerId = product.seller?._id || product.seller;
    const sellerName =
      typeof product.seller === "object"
        ? product.seller.shopName || product.seller.name || ""
        : "";

    const eventQuery = Event.findOne({
      product: product._id,
      seller: sellerId,
      isActive: true,
      startAt: { $lte: now },
      endAt: { $gt: now },
    }).sort({ discountPercent: -1 });
    if (session) eventQuery.session(session);
    const liveEvent = await eventQuery;

    const originalUnitPrice = Number(product.price);
    const unitPrice = liveEvent
      ? roundMoney(originalUnitPrice * (1 - liveEvent.discountPercent / 100))
      : originalUnitPrice;
    const lineTotal = roundMoney(unitPrice * cartItem.quantity);
    promotionalDiscount = roundMoney(
      promotionalDiscount + (originalUnitPrice - unitPrice) * cartItem.quantity
    );

    orderItems.push({
      product: product._id,
      seller: sellerId,
      title: product.title,
      image: product.image || "",
      category: product.category || "",
      sellerName,
      originalUnitPrice,
      unitPrice,
      quantity: cartItem.quantity,
      lineTotal,
      fulfillmentStatus: "pending",
    });

    subtotal = roundMoney(subtotal + lineTotal);
  }

  return { orderItems, subtotal, promotionalDiscount };
};

export const evaluateCartCoupon = async ({
  couponCode,
  orderItems,
  now = new Date(),
  session = null,
}) => {
  const normalizedCode = String(couponCode || "").trim().toUpperCase();
  if (!normalizedCode) {
    return {
      validCoupon: null,
      couponCode: "",
      discount: 0,
      eligibleSubtotal: 0,
      couponSnapshot: null,
    };
  }

  const couponQuery = Coupon.findOne({ code: normalizedCode });
  if (session) couponQuery.session(session);
  const validCoupon = await couponQuery;

  if (!validCoupon) {
    throw new Error("Coupon is invalid or expired");
  }
  if (!validCoupon.isActive) {
    throw new Error("Coupon is inactive");
  }
  if (validCoupon.startsAt && new Date(validCoupon.startsAt) > now) {
    throw new Error("Coupon is not active yet");
  }
  if (validCoupon.expiresAt && new Date(validCoupon.expiresAt) <= now) {
    throw new Error("Coupon has expired");
  }
  if (validCoupon.usageLimit != null && validCoupon.usedCount >= validCoupon.usageLimit) {
    throw new Error("Coupon usage limit has been reached");
  }

  const couponItems = orderItems.filter(
    (item) => item.seller.toString() === validCoupon.seller.toString()
  );
  if (!couponItems.length) {
    throw new Error("Coupon does not apply to any item in this cart");
  }

  const eligibleSubtotal = roundMoney(
    couponItems.reduce((sum, item) => sum + item.lineTotal, 0)
  );
  if (eligibleSubtotal < validCoupon.minOrderAmount) {
    throw new Error(
      `Coupon requires a minimum seller subtotal of PKR ${validCoupon.minOrderAmount}`
    );
  }

  let rawDiscount =
    validCoupon.discountType === "percentage"
      ? (eligibleSubtotal * validCoupon.discountValue) / 100
      : validCoupon.discountValue;

  if (validCoupon.maxDiscount != null && validCoupon.maxDiscount > 0) {
    rawDiscount = Math.min(rawDiscount, validCoupon.maxDiscount);
  }

  const discount = roundMoney(Math.max(0, Math.min(rawDiscount, eligibleSubtotal)));

  return {
    validCoupon,
    couponCode: validCoupon.code,
    discount,
    eligibleSubtotal,
    couponSnapshot: {
      couponId: validCoupon._id,
      seller: validCoupon.seller,
      code: validCoupon.code,
      discountType: validCoupon.discountType,
      discountValue: validCoupon.discountValue,
      eligibleSubtotal,
      discountAmount: discount,
    },
  };
};

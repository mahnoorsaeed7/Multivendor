import mongoose from "mongoose";
import User from "../models/User.js";
import Product from "../models/Product.js";
import Order from "../models/Order.js";
import Withdrawal from "../models/Withdrawal.js";
import Coupon from "../models/Coupon.js";
import Event from "../models/Event.js";
import Cart from "../models/Cart.js";
import Review from "../models/Review.js";
import Conversation from "../models/Conversation.js";
import { recordAuditLog } from "../utils/audit.js";

export const CONVERSION_CONFIRMATION_PHRASE = "CONVERT TO BUYER";
export const CONVERSION_WARNING_TEXT =
  "IMPORTANT: Converting your Seller account into a Buyer account will permanently delete ALL product listings belonging to your shop, including active, inactive, draft, and auction listings. Your public shop will be closed and all seller-only management privileges will be removed. This action cannot automatically be undone. Your completed order history, payment records, refunds, reviews/history where applicable, and personal buyer account information will be preserved. You must complete outstanding seller obligations before converting your account.";

const createHttpError = (statusCode, message, extra = {}) => {
  const error = new Error(message);
  error.statusCode = statusCode;
  Object.assign(error, extra);
  return error;
};

const evaluateConversionState = async ({ sellerId, session = null }) => {
  const now = new Date();
  const sellerQuery = Product.find({ seller: sellerId }).select(
    "_id title image category status isAuction bidCount auctionEndTime"
  );
  if (session) sellerQuery.session(session);
  const products = await sellerQuery.lean();

  const activeProducts = products.filter((p) => p.status === "active").length;
  const draftProducts = products.filter((p) => p.status === "draft").length;
  const inactiveProducts = products.filter(
    (p) => p.status === "inactive" || p.status === "archived"
  ).length;
  const auctionProducts = products.filter((p) => p.isAuction).length;
  const activeAuctionsWithBidsCount = products.filter(
    (p) =>
      p.isAuction &&
      p.status === "active" &&
      Number(p.bidCount || 0) > 0 &&
      p.auctionEndTime &&
      new Date(p.auctionEndTime) > now
  ).length;

  const eventsQuery = Event.countDocuments({ seller: sellerId, isActive: true, endAt: { $gt: now } });
  const couponsQuery = Coupon.countDocuments({ seller: sellerId, isActive: true });
  const unfulfilledOrdersQuery = Order.countDocuments({
    orderStatus: { $ne: "cancelled" },
    paymentStatus: { $in: ["paid", "partially_refunded", "processing"] },
    items: {
      $elemMatch: {
        seller: sellerId,
        fulfillmentStatus: { $ne: "delivered" },
      },
    },
  });
  const pendingPaymentOrdersQuery = Order.countDocuments({
    orderStatus: "pending_payment",
    paymentStatus: { $in: ["pending", "processing"] },
    "items.seller": sellerId,
  });
  const pendingWithdrawalsQuery = Withdrawal.countDocuments({
    seller: sellerId,
    status: { $in: ["requested", "approved"] },
  });

  if (session) {
    eventsQuery.session(session);
    couponsQuery.session(session);
    unfulfilledOrdersQuery.session(session);
    pendingPaymentOrdersQuery.session(session);
    pendingWithdrawalsQuery.session(session);
  }

  const [
    activeEventsCount,
    activeCouponsCount,
    unfulfilledOrdersCount,
    pendingPaymentOrdersCount,
    pendingWithdrawalsCount,
  ] = await Promise.all([
    eventsQuery,
    couponsQuery,
    unfulfilledOrdersQuery,
    pendingPaymentOrdersQuery,
    pendingWithdrawalsQuery,
  ]);

  const blockers = [];
  if (unfulfilledOrdersCount > 0) {
    blockers.push({
      code: "UNFULFILLED_ORDERS",
      count: unfulfilledOrdersCount,
      message: `${unfulfilledOrdersCount} paid order(s) still require fulfillment and delivery before conversion.`,
    });
  }
  if (pendingPaymentOrdersCount > 0) {
    blockers.push({
      code: "IN_FLIGHT_PAYMENTS",
      count: pendingPaymentOrdersCount,
      message: `${pendingPaymentOrdersCount} order(s) have active pending/processing payments.`,
    });
  }
  if (pendingWithdrawalsCount > 0) {
    blockers.push({
      code: "PENDING_WITHDRAWALS",
      count: pendingWithdrawalsCount,
      message: `${pendingWithdrawalsCount} withdrawal request(s) are still pending or awaiting payout completion.`,
    });
  }
  if (activeAuctionsWithBidsCount > 0) {
    blockers.push({
      code: "ACTIVE_AUCTIONS_WITH_BIDS",
      count: activeAuctionsWithBidsCount,
      message: `${activeAuctionsWithBidsCount} active auction listing(s) already have placed bids and cannot be cancelled mid-bidding.`,
    });
  }

  return {
    products,
    counts: {
      totalProducts: products.length,
      activeProducts,
      draftProducts,
      inactiveProducts,
      auctionProducts,
      activeEventsCount,
      activeCouponsCount,
      unfulfilledOrdersCount,
      pendingPaymentOrdersCount,
      pendingWithdrawalsCount,
      activeAuctionsWithBidsCount,
    },
    blockers,
    canConvert: blockers.length === 0,
  };
};

export const getSellerConversionPreview = async (userId) => {
  const user = await User.findById(userId).select(
    "name email role shopName shopDescription sellerApplication accountStatus"
  );
  if (!user) throw createHttpError(404, "User not found");
  if (user.role === "admin") {
    throw createHttpError(403, "Administrator accounts cannot be converted to buyer accounts");
  }
  if (user.role !== "seller") {
    throw createHttpError(400, "Only approved seller accounts can be converted to buyer");
  }

  const state = await evaluateConversionState({ sellerId: user._id });

  return {
    user: {
      id: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
      shopName: user.shopName || user.name,
      shopStatus: user.accountStatus === "suspended" ? "suspended" : "active",
    },
    warningText: CONVERSION_WARNING_TEXT,
    requiredPhrase: CONVERSION_CONFIRMATION_PHRASE,
    ...state.counts,
    blockers: state.blockers,
    canConvert: state.canConvert,
  };
};

export const executeSellerToBuyerConversion = async ({
  targetUserId,
  actorId,
  actorType = "seller",
  confirmationChecked,
  confirmationPhrase,
  reason = "",
}) => {
  if (confirmationChecked !== true) {
    throw createHttpError(
      400,
      "You must check the confirmation box acknowledging permanent product deletion."
    );
  }
  if (String(confirmationPhrase || "").trim() !== CONVERSION_CONFIRMATION_PHRASE) {
    throw createHttpError(
      400,
      `Confirmation phrase must match "${CONVERSION_CONFIRMATION_PHRASE}" exactly.`
    );
  }

  const session = await mongoose.startSession();
  try {
    session.startTransaction();

    const user = await User.findById(targetUserId).session(session);
    if (!user) {
      throw createHttpError(404, "User not found");
    }
    if (user.role === "admin") {
      throw createHttpError(403, "Administrator accounts cannot be converted to buyer accounts");
    }
    if (user.role !== "seller") {
      throw createHttpError(409, "This account is already a buyer or not an approved seller");
    }

    const state = await evaluateConversionState({ sellerId: user._id, session });
    if (!state.canConvert) {
      throw createHttpError(
        409,
        `Conversion blocked: ${state.blockers.map((b) => b.message).join(" ")}`,
        { blockers: state.blockers }
      );
    }

    const sellerDisplayName = user.shopName || user.name || "Former Seller";
    const deletedProductIds = state.products.map((p) => p._id);
    const productSnapshotMap = new Map(
      state.products.map((p) => [String(p._id), p])
    );

    if (deletedProductIds.length > 0) {
      // Preserve immutable product snapshots on any historical orders lacking image/category/sellerName
      const historicalOrders = await Order.find({
        "items.seller": user._id,
      }).session(session);

      for (const order of historicalOrders) {
        let dirty = false;
        for (const item of order.items) {
          if (String(item.seller) !== String(user._id)) continue;
          const prod = item.product ? productSnapshotMap.get(String(item.product)) : null;
          if (!item.sellerName) {
            item.sellerName = sellerDisplayName;
            dirty = true;
          }
          if (prod) {
            if (!item.image && prod.image) {
              item.image = prod.image;
              dirty = true;
            }
            if (!item.category && prod.category) {
              item.category = prod.category;
              dirty = true;
            }
          }
        }
        if (dirty) {
          await order.save({ session });
        }
      }

      // Preserve review product title & seller snapshots before deleting Product docs
      const existingReviews = await Review.find({
        product: { $in: deletedProductIds },
      }).session(session);
      for (const review of existingReviews) {
        const prod = productSnapshotMap.get(String(review.product));
        if (!review.productTitleSnapshot && prod?.title) {
          review.productTitleSnapshot = prod.title;
        }
        if (!review.sellerSnapshot) {
          review.sellerSnapshot = user._id;
        }
        await review.save({ session });
      }

      // Preserve conversation product title snapshot before deleting Product docs
      const conversations = await Conversation.find({
        product: { $in: deletedProductIds },
      }).session(session);
      for (const conv of conversations) {
        const prod = productSnapshotMap.get(String(conv.product));
        if (!conv.productTitleSnapshot && prod?.title) {
          conv.productTitleSnapshot = prod.title;
        }
        conv.product = null;
        await conv.save({ session });
      }

      // Permanently delete all Product documents owned by this seller
      await Product.deleteMany({ seller: user._id }, { session });

      // Remove deleted product references from all buyers' carts and wishlists without dropping other items
      await Cart.updateMany(
        { "items.product": { $in: deletedProductIds } },
        { $pull: { items: { product: { $in: deletedProductIds } } } },
        { session }
      );
      await User.updateMany(
        { wishlist: { $in: deletedProductIds } },
        { $pull: { wishlist: { $in: deletedProductIds } } },
        { session }
      );
    }

    // Close public shop references, deactivate coupons, remove seller promotional events
    await Promise.all([
      User.updateMany(
        { followedVendors: user._id },
        { $pull: { followedVendors: user._id } },
        { session }
      ),
      Coupon.updateMany(
        { seller: user._id },
        { $set: { isActive: false } },
        { session }
      ),
      Event.deleteMany({ seller: user._id }, { session }),
    ]);

    const convertedAt = new Date();
    user.role = "buyer";
    user.shopName = "";
    user.shopDescription = "";
    user.rating = 0;
    user.reviewCount = 0;
    user.sellerApplication = {
      status: "none",
      shopName: "",
      shopDescription: "",
      businessPhone: "",
      businessAddress: "",
      rejectionReason: "",
      submittedAt: null,
      reviewedAt: null,
      reviewedBy: null,
    };
    user.conversionHistory.push({
      convertedAt,
      convertedBy: actorId || user._id,
      actorType,
      deletedProductCount: deletedProductIds.length,
      reason: String(reason || "").trim().slice(0, 500),
    });

    await user.save({ session });

    await recordAuditLog({
      actorId: actorId || user._id,
      actorType,
      action: "SELLER_CONVERTED_TO_BUYER",
      targetType: "User",
      targetId: user._id,
      reason: reason || "Seller account converted to buyer",
      metadata: {
        previousShopName: sellerDisplayName,
        deletedProductCount: deletedProductIds.length,
        deactivatedCouponsCount: state.counts.activeCouponsCount,
        removedEventsCount: state.counts.activeEventsCount,
      },
      session,
    });

    await session.commitTransaction();

    return {
      user,
      deletedProductCount: deletedProductIds.length,
      counts: state.counts,
    };
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    throw error;
  } finally {
    await session.endSession();
  }
};

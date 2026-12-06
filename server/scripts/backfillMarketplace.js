import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import Product, { normalizeCategory } from "../models/Product.js";
import Review from "../models/Review.js";
import User from "../models/User.js";

/**
 * Idempotent, non-destructive backfill for legacy products and seller profiles:
 * 1. Populates `categoryKey` and collapses surrounding/repeated whitespace on `category`.
 * 2. Recomputes `rating` and `reviewCount` on products from actual `Review` documents
 *    so unreviewed products do not retain a fake 5.0 default.
 * 3. Preserves existing approved sellers (`sellerApplication.status = "approved"` when `role === "seller"`).
 */
export const runBackfill = async () => {
  const products = await Product.find({});
  let updatedProducts = 0;
  let categoryCollisions = 0;
  const seenKeys = new Map();

  for (const product of products) {
    const { label, key } = normalizeCategory(product.category || "Uncategorized");
    if (seenKeys.has(key) && seenKeys.get(key) !== label) {
      categoryCollisions += 1;
    } else if (!seenKeys.has(key)) {
      seenKeys.set(key, label);
    }

    const reviewAgg = await Review.aggregate([
      { $match: { product: product._id } },
      { $group: { _id: "$product", avg: { $avg: "$rating" }, count: { $sum: 1 } } },
    ]);
    const count = reviewAgg[0]?.count || 0;
    const avg = count > 0 ? Math.round((reviewAgg[0].avg + Number.EPSILON) * 100) / 100 : 0;

    let dirty = false;
    if (product.category !== label) {
      product.category = label;
      dirty = true;
    }
    if (product.categoryKey !== key) {
      product.categoryKey = key;
      dirty = true;
    }
    if (product.reviewCount !== count || product.rating !== avg) {
      product.reviewCount = count;
      product.rating = avg;
      dirty = true;
    }
    if (dirty) {
      await product.save();
      updatedProducts += 1;
    }
  }

  const sellers = await User.find({ role: "seller", "sellerApplication.status": "none" });
  let updatedSellers = 0;
  for (const seller of sellers) {
    seller.sellerApplication = {
      ...(seller.sellerApplication?.toObject?.() || {}),
      status: "approved",
      shopName: seller.shopName || seller.name,
    };
    await seller.save();
    updatedSellers += 1;
  }

  return {
    totalProducts: products.length,
    updatedProducts,
    categoryCollisions,
    updatedSellers,
  };
};

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, "/"))) {
  connectDB()
    .then(runBackfill)
    .then((summary) => {
      console.log("Backfill complete:", summary);
    })
    .catch((error) => {
      console.error("Backfill failed:", error);
      process.exitCode = 1;
    })
    .finally(async () => {
      await mongoose.disconnect().catch(() => {});
    });
}

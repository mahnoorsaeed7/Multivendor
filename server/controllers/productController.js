import mongoose from "mongoose";
import Product from "../models/Product.js";

// ======================================================
// CREATE PRODUCT
// POST /api/products | SELLER ONLY
// ======================================================
export const createProduct = async (req, res) => {
  try {
    const { title, description, price, inventory, category, image = "", isAuction = false, auctionEndTime = null, startingBid = null } = req.body;
    const seller = req.user._id;
    if (isAuction && (!auctionEndTime || new Date(auctionEndTime) <= new Date())) {
      return res.status(400).json({ success: false, message: "Auction end time must be in the future" });
    }
    if (isAuction && (!Number.isFinite(Number(startingBid ?? price)) || Number(startingBid ?? price) <= 0)) {
      return res.status(400).json({ success: false, message: "Starting bid must be greater than zero" });
    }

    const product = await Product.create({
      seller,
      title,
      description,
      price,
      inventory,
      category,
      image,
      isAuction: Boolean(isAuction),
      auctionEndTime: isAuction ? auctionEndTime : null,
      startingBid: isAuction ? Number(startingBid ?? price) : null,
      currentBid: isAuction ? Number(startingBid ?? price) : null,
      status: "active"
    });

    return res.status(201).json({
      success: true,
      message: "Product created successfully",
      data: product,
    });
  } catch (error) {
    console.error("createProduct error:", error);
    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: "Invalid product data",
        errors: Object.values(error.errors).map((item) => item.message),
      });
    }
    return res.status(500).json({ success: false, message: "Failed to create product" });
  }
};

// ======================================================
// GET ALL ACTIVE PRODUCTS
// GET /api/products | PUBLIC
// ======================================================
export const getProducts = async (req, res) => {
  try {
    const products = await Product.find({ status: "active" })
      .populate("seller", "name avatar role rating reviewCount origin biography shopName")
      .select("-__v")
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: products.length,
      data: products,
    });
  } catch (error) {
    console.error("getProducts error:", error);
    return res.status(500).json({ success: false, message: "Failed to fetch products" });
  }
};

// ======================================================
// GET ONE PRODUCT
// GET /api/products/:id | PUBLIC
// ======================================================
export const getProductById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid product ID" });
    }

    const product = await Product.findOne({ _id: id, status: "active" })
      .populate("seller", "name avatar role rating reviewCount origin biography shopName")
      .select("-__v");

    if (!product) {
      return res.status(404).json({ success: false, message: "Product not found" });
    }

    return res.status(200).json({ success: true, data: product });
  } catch (error) {
    console.error("getProductById error:", error);
    return res.status(500).json({ success: false, message: "Failed to fetch product" });
  }
};

export const getMyCategories = async (req, res) => {
  try {
    const products = await Product.find({ seller: req.user._id })
      .select("category categoryKey")
      .lean();
    const map = new Map();
    for (const item of products) {
      const label = String(item.category || "").trim().replace(/\s+/g, " ");
      if (!label) continue;
      const key = (item.categoryKey || label.toLowerCase()).trim();
      if (!map.has(key)) {
        map.set(key, { key, label });
      }
    }
    const categories = Array.from(map.values()).sort((a, b) =>
      a.label.localeCompare(b.label)
    );
    return res.status(200).json({ success: true, data: categories });
  } catch (error) {
    console.error("getMyCategories error:", error);
    return res.status(500).json({ success: false, message: "Failed to fetch seller categories" });
  }
};

// ======================================================
// GET SELLER'S OWN PRODUCTS
// GET /api/products/my | SELLER ONLY
// ======================================================
export const getMyProducts = async (req, res) => {
  try {
    const sellerId = req.user._id;

    const products = await Product.find({ seller: sellerId }).sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      count: products.length,
      data: products,
    });
  } catch (error) {
    console.error("getMyProducts error:", error);
    return res.status(500).json({ success: false, message: "Failed to fetch seller products" });
  }
};

// ======================================================
// UPDATE PRODUCT
// PATCH /api/products/:id | SELLER ONLY + OWNERSHIP
// ======================================================
export const updateProduct = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid product ID" });
    }

    const product = await Product.findById(id);

    if (!product) {
      return res.status(404).json({ success: false, message: "Product not found" });
    }

    if (!product.seller.equals(req.user._id)) {
      return res.status(403).json({ success: false, message: "You do not own this product" });
    }

    if (product.status === "archived") {
      return res.status(400).json({ 
        success: false, 
        message: "Archived products cannot be updated. Please recreate the product instead." 
      });
    }

    if (product.isAuction && product.bidCount > 0 && (
      req.body.isAuction === false ||
      req.body.startingBid !== undefined ||
      req.body.auctionEndTime !== undefined ||
      req.body.price !== undefined
    )) {
      return res.status(409).json({ success: false, message: "Auction terms cannot be changed after bids have been placed" });
    }

    const nextIsAuction =
      req.body.isAuction !== undefined ? Boolean(req.body.isAuction) : product.isAuction;
    if (nextIsAuction) {
      const end = new Date(req.body.auctionEndTime || product.auctionEndTime);
      const startingBid = Number(req.body.startingBid ?? product.startingBid ?? req.body.price ?? product.price);
      if (!Number.isFinite(end.getTime()) || end <= new Date()) {
        return res.status(400).json({ success: false, message: "Auction end time must be in the future" });
      }
      if (!Number.isFinite(startingBid) || startingBid <= 0) {
        return res.status(400).json({ success: false, message: "Starting bid must be greater than zero" });
      }
    }

    const allowedFields = ["title", "description", "price", "inventory", "category", "image", "isAuction", "auctionEndTime", "startingBid"];

    for (const field of allowedFields) {
      if (req.body[field] !== undefined) {
        product[field] = req.body[field];
        if (field === "isAuction" && !req.body[field]) { product.auctionEndTime = null; product.currentBid = null; product.startingBid = null; }
        if (field === "startingBid" && product.isAuction && product.bidCount === 0) product.currentBid = Number(req.body[field]);
      }
    }

    await product.save();

    return res.status(200).json({
      success: true,
      message: "Product updated successfully",
      data: product,
    });
  } catch (error) {
    console.error("updateProduct error:", error);
    if (error.name === "ValidationError") {
      return res.status(400).json({
        success: false,
        message: "Invalid product data",
        errors: Object.values(error.errors).map((item) => item.message),
      });
    }
    return res.status(500).json({ success: false, message: "Failed to update product" });
  }
};

// ======================================================
// ARCHIVE PRODUCT
// DELETE /api/products/:id | SELLER ONLY + OWNERSHIP
// ======================================================
export const archiveProduct = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ success: false, message: "Invalid product ID" });
    }

    const product = await Product.findOneAndUpdate(
      { _id: id, seller: req.user._id },
      { status: "archived" },
      { new: true, runValidators: true }
    );

    if (!product) {
      return res.status(404).json({
        success: false,
        message: "Product not found or access denied",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Product archived successfully",
      data: product,
    });
  } catch (error) {
    console.error("archiveProduct error:", error);
    return res.status(500).json({ success: false, message: "Failed to archive product" });
  }
};

export const placeBid = async (req, res) => {
  try {
    const amount = Number(req.body.amount);
    if (!Number.isFinite(amount) || amount <= 0) return res.status(400).json({ success: false, message: "Enter a valid bid amount" });
    const product = await Product.findById(req.params.id);
    if (!product || product.status !== "active" || !product.isAuction) return res.status(404).json({ success: false, message: "Auction not found" });
    if (product.seller.equals(req.user._id)) return res.status(403).json({ success: false, message: "Sellers cannot bid on their own products" });
    if (!product.auctionEndTime || product.auctionEndTime <= new Date()) return res.status(400).json({ success: false, message: "Auction has ended" });
    const minimum = Number(product.currentBid ?? product.startingBid ?? product.price) + 1;
    if (amount < minimum) return res.status(409).json({ success: false, message: `Bid must be at least PKR ${minimum}; refresh and try again` });
    const updated = await Product.findOneAndUpdate(
      { _id: product._id, isAuction: true, status: "active", auctionEndTime: { $gt: new Date() }, currentBid: product.currentBid },
      { $set: { currentBid: amount }, $inc: { bidCount: 1 }, $push: { bids: { bidder: req.user._id, amount, placedAt: new Date() } } },
      { new: true, runValidators: true }
    );
    if (!updated) return res.status(409).json({ success: false, message: "A higher bid was placed. Refresh and try again." });
    return res.status(200).json({ success: true, data: { currentBid: updated.currentBid, bidCount: updated.bidCount, auctionEndTime: updated.auctionEndTime } });
  } catch (error) { return res.status(500).json({ success: false, message: "Could not place bid" }); }
};

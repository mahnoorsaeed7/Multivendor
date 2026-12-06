import mongoose from "mongoose";
import User from "../models/User.js";
import Product from "../models/Product.js";
import {
  executeSellerToBuyerConversion,
  getSellerConversionPreview,
} from "../services/sellerConversion.js";

export const getProfile = async (req, res) => res.json({ success: true, data: req.user });

export const updateProfile = async (req, res) => {
  const allowed = ["name", "phone", "origin", "biography", "shopName", "shopDescription"];
  for (const field of allowed) {
    if (req.body[field] !== undefined) req.user[field] = String(req.body[field]).trim();
  }
  await req.user.save();
  return res.json({ success: true, data: req.user });
};

export const addAddress = async (req, res) => {
  const { recipient, phone, line1, city } = req.body;
  if (![recipient, phone, line1, city].every((value) => typeof value === "string" && value.trim())) {
    return res.status(400).json({
      success: false,
      message: "Recipient, phone, street address and city are required",
    });
  }
  const address = {
    label: req.body.label || "Home",
    recipient,
    phone,
    line1,
    line2: req.body.line2 || "",
    city,
    province: req.body.province || "",
    postalCode: req.body.postalCode || "",
    isDefault: Boolean(req.body.isDefault),
  };
  if (address.isDefault) req.user.addresses.forEach((item) => { item.isDefault = false; });
  req.user.addresses.push(address);
  if (req.user.addresses.length === 1) req.user.addresses[0].isDefault = true;
  await req.user.save();
  return res.status(201).json({ success: true, data: req.user.addresses });
};

export const deleteAddress = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.addressId)) {
    return res.status(400).json({ success: false, message: "Invalid address ID" });
  }
  req.user.addresses = req.user.addresses.filter(
    (address) => address._id.toString() !== req.params.addressId
  );
  if (req.user.addresses.length && !req.user.addresses.some((address) => address.isDefault)) {
    req.user.addresses[0].isDefault = true;
  }
  await req.user.save();
  return res.json({ success: true, data: req.user.addresses });
};

export const getWishlist = async (req, res) => {
  const user = await User.findById(req.user._id).populate({
    path: "wishlist",
    match: { status: "active" },
    populate: { path: "seller", select: "name avatar shopName rating reviewCount" },
  });
  return res.json({ success: true, data: user.wishlist });
};

export const toggleWishlist = async (req, res) => {
  const { productId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(productId)) {
    return res.status(400).json({ success: false, message: "Invalid product ID" });
  }
  const product = await Product.findOne({ _id: productId, status: "active" });
  if (!product) return res.status(404).json({ success: false, message: "Product not found" });
  const exists = req.user.wishlist.some((id) => id.toString() === productId);
  if (exists) {
    req.user.wishlist = req.user.wishlist.filter((id) => id.toString() !== productId);
  } else {
    req.user.wishlist.push(product._id);
  }
  await req.user.save();
  return res.json({
    success: true,
    data: { wishlisted: !exists, wishlist: req.user.wishlist },
  });
};

export const toggleFollowVendor = async (req, res) => {
  const { sellerId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(sellerId)) {
    return res.status(400).json({ success: false, message: "Invalid seller ID" });
  }
  if (sellerId === req.user._id.toString()) {
    return res.status(400).json({
      success: false,
      message: "You cannot follow your own store",
    });
  }
  const seller = await User.findOne({ _id: sellerId, role: "seller" }).select("_id");
  if (!seller) {
    return res.status(404).json({ success: false, message: "Seller not found" });
  }

  const currentList = Array.isArray(req.user.followedVendors) ? req.user.followedVendors : [];
  const exists = currentList.some((id) => id.toString() === sellerId);
  if (exists) {
    req.user.followedVendors = currentList.filter((id) => id.toString() !== sellerId);
  } else {
    req.user.followedVendors = [...currentList, seller._id];
  }
  await req.user.save();

  return res.json({
    success: true,
    data: {
      following: !exists,
      followedVendors: req.user.followedVendors,
    },
  });
};

export const previewSellerConversion = async (req, res, next) => {
  try {
    const preview = await getSellerConversionPreview(req.user._id);
    return res.json({ success: true, data: preview });
  } catch (error) {
    return next(error);
  }
};

export const convertSellerToBuyer = async (req, res, next) => {
  try {
    const result = await executeSellerToBuyerConversion({
      targetUserId: req.user._id,
      actorId: req.user._id,
      actorType: "seller",
      confirmationChecked: req.body.confirmationChecked,
      confirmationPhrase: req.body.confirmationPhrase,
      reason: req.body.reason || "Self-initiated seller-to-buyer conversion",
    });

    return res.json({
      success: true,
      message: "Your seller account has been converted to a buyer account.",
      data: {
        user: result.user,
        deletedProductCount: result.deletedProductCount,
      },
    });
  } catch (error) {
    return next(error);
  }
};

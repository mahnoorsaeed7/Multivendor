import mongoose from "mongoose";

const sellerApplicationSchema = new mongoose.Schema(
  {
    status: {
      type: String,
      enum: ["none", "pending", "approved", "rejected"],
      default: "none",
    },
    shopName: { type: String, default: "", trim: true, maxlength: 120 },
    shopDescription: { type: String, default: "", maxlength: 1000 },
    businessPhone: { type: String, default: "", trim: true, maxlength: 30 },
    businessAddress: { type: String, default: "", trim: true, maxlength: 250 },
    rejectionReason: { type: String, default: "", maxlength: 500 },
    submittedAt: { type: Date, default: null },
    reviewedAt: { type: Date, default: null },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { _id: false }
);

const conversionHistorySchema = new mongoose.Schema(
  {
    convertedAt: { type: Date, default: Date.now },
    convertedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    actorType: { type: String, enum: ["seller", "admin"], default: "seller" },
    deletedProductCount: { type: Number, default: 0, min: 0 },
    reason: { type: String, default: "", maxlength: 500 },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    googleId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },

    emailVerified: {
      type: Boolean,
      default: true,
    },

    name: {
      type: String,
      required: true,
      trim: true,
    },

    avatar: {
      type: String,
      default: "",
    },

    role: {
      type: String,
      enum: ["buyer", "seller", "admin"],
      default: "buyer",
    },

    accountStatus: {
      type: String,
      enum: ["active", "suspended"],
      default: "active",
      index: true,
    },
    suspendedAt: { type: Date, default: null },
    suspendedReason: { type: String, default: "", maxlength: 500 },
    suspendedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },

    rating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5,
    },
    reviewCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    origin: {
      type: String,
      default: "",
    },
    biography: { type: String, default: "" },
    phone: { type: String, default: "", trim: true, maxlength: 30 },
    shopName: { type: String, default: "", trim: true, maxlength: 120 },
    shopDescription: { type: String, default: "", maxlength: 1000 },
    sellerApplication: {
      type: sellerApplicationSchema,
      default: () => ({ status: "none" }),
    },
    conversionHistory: {
      type: [conversionHistorySchema],
      default: [],
    },
    addresses: [
      {
        label: { type: String, default: "Home", maxlength: 40 },
        recipient: { type: String, required: true, maxlength: 120 },
        phone: { type: String, required: true, maxlength: 30 },
        line1: { type: String, required: true, maxlength: 200 },
        line2: { type: String, default: "", maxlength: 200 },
        city: { type: String, required: true, maxlength: 80 },
        province: { type: String, default: "", maxlength: 80 },
        postalCode: { type: String, default: "", maxlength: 20 },
        isDefault: { type: Boolean, default: false },
      },
    ],
    wishlist: [{ type: mongoose.Schema.Types.ObjectId, ref: "Product" }],
    followedVendors: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  },
  {
    timestamps: true,
  }
);

const User = mongoose.model("User", userSchema);

export default User;

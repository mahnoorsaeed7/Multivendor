import mongoose from "mongoose";

export const normalizeCategory = (raw) => {
  const label = String(raw || "").trim().replace(/\s+/g, " ");
  return {
    label,
    key: label.toLowerCase(),
  };
};

const productSchema = new mongoose.Schema(
  {
    seller: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 150,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      minlength: 10,
      maxlength: 5000,
    },
    price: {
      type: Number,
      required: true,
      min: 0.01,
    },
    inventory: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
      validate: {
        validator: Number.isInteger,
        message: "Inventory must be a whole number",
      },
    },
    category: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    categoryKey: {
      type: String,
      trim: true,
      lowercase: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["active", "draft", "inactive", "archived"],
      default: "active",
    },
    moderationReason: {
      type: String,
      default: "",
      maxlength: 500,
    },
    moderatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    moderatedAt: {
      type: Date,
      default: null,
    },
    image: {
      type: String,
      default: "",
    },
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
    isAuction: {
      type: Boolean,
      default: false,
    },
    auctionEndTime: { type: Date, default: null },
    startingBid: { type: Number, default: null, min: 0 },
    currentBid: { type: Number, default: null, min: 0 },
    bidCount: { type: Number, default: 0, min: 0 },
    bids: [
      {
        bidder: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
        amount: { type: Number, required: true, min: 0 },
        placedAt: { type: Date, default: Date.now },
      },
    ],
  },
  {
    timestamps: true,
  }
);

productSchema.pre("validate", function normalizeCategoryHook() {
  const { label, key } = normalizeCategory(this.category);
  if (!label) {
    this.invalidate("category", "Category is required");
    return;
  }
  this.category = label;
  this.categoryKey = key;
});

export default mongoose.model("Product", productSchema);

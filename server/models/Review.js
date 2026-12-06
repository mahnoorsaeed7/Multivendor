import mongoose from "mongoose";

const reviewSchema = new mongoose.Schema(
  {
    product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true, index: true },
    productTitleSnapshot: { type: String, default: "" },
    sellerSnapshot: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    buyer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    order: { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, required: true, trim: true, maxlength: 1500 },
    status: { type: String, enum: ["visible", "hidden"], default: "visible", index: true },
    reported: { type: Boolean, default: false, index: true },
    reportReason: { type: String, default: "", maxlength: 500 },
    reportedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    moderationReason: { type: String, default: "", maxlength: 500 },
    moderatedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    moderatedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

reviewSchema.index({ product: 1, buyer: 1 }, { unique: true });

export default mongoose.model("Review", reviewSchema);

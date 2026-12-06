import mongoose from "mongoose";
const eventSchema = new mongoose.Schema({
  seller: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
  title: { type: String, required: true, trim: true, maxlength: 120 },
  description: { type: String, default: "", maxlength: 1000 },
  discountPercent: { type: Number, required: true, min: 1, max: 90 },
  startAt: { type: Date, required: true },
  endAt: { type: Date, required: true },
  isActive: { type: Boolean, default: true },
}, { timestamps: true });
eventSchema.index({ startAt: 1, endAt: 1, isActive: 1 });
export default mongoose.model("Event", eventSchema);

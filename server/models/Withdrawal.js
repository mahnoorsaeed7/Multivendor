import mongoose from "mongoose";
const withdrawalSchema = new mongoose.Schema({
  seller: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
  amount: { type: Number, required: true, min: 1 },
  method: { type: String, enum: ["bank", "easypaisa", "jazzcash"], required: true },
  accountTitle: { type: String, required: true, trim: true },
  accountNumber: { type: String, required: true, trim: true },
  status: { type: String, enum: ["requested", "approved", "rejected", "paid"], default: "requested", index: true },
  adminNote: { type: String, default: "" },
  payoutReference: { type: String, default: "", trim: true, maxlength: 120 },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  reviewedAt: { type: Date, default: null },
}, { timestamps: true });
export default mongoose.model("Withdrawal", withdrawalSchema);

import express from "express";
import { authenticate } from "../middleware/authenticate.js";
import { authorize } from "../middleware/authorize.js";
import {
  becomeSeller,
  sellerDashboard,
  createCoupon,
  deleteCoupon,
  validateCoupon,
  previewCoupon,
  publicEvents,
  createEvent,
  deleteEvent,
  createReview,
  getProductReviews,
  reportReview,
  requestWithdrawal,
  getWithdrawals,
  createConversation,
  listConversations,
  listMessages,
  sendMessage,
} from "../controllers/marketplaceController.js";

const router = express.Router();
router.get("/events", publicEvents);
router.get("/products/:productId/reviews", getProductReviews);
router.use(authenticate);
router.post("/become-seller", becomeSeller);
router.get("/seller/dashboard", authorize("seller"), sellerDashboard);
router.post("/seller/coupons", authorize("seller"), createCoupon);
router.delete("/seller/coupons/:id", authorize("seller"), deleteCoupon);
router.get("/coupons/:code", validateCoupon);
router.post("/coupons/preview", authorize("buyer"), previewCoupon);
router.post("/seller/events", authorize("seller"), createEvent);
router.delete("/seller/events/:id", authorize("seller"), deleteEvent);
router.post("/reviews", authorize("buyer"), createReview);
router.post("/reviews/:id/report", reportReview);
router.post("/seller/withdrawals", authorize("seller"), requestWithdrawal);
router.get("/seller/withdrawals", authorize("seller"), getWithdrawals);
router.post("/conversations", createConversation);
router.get("/conversations", listConversations);
router.get("/conversations/:id/messages", listMessages);
router.post("/conversations/:id/messages", sendMessage);

export default router;

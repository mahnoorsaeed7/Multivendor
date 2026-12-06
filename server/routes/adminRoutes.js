import express from "express";
import { authenticate } from "../middleware/authenticate.js";
import { authorize } from "../middleware/authorize.js";
import {
  adminAuditLogs,
  adminCoupons,
  adminEvents,
  adminOrders,
  adminProducts,
  adminReviews,
  adminUsers,
  adminWithdrawals,
  convertSellerToBuyerAdmin,
  deleteAdminProduct,
  getAdminDashboard,
  listSellerApplications,
  moderateAdminCoupon,
  moderateAdminEvent,
  moderateAdminProduct,
  moderateAdminReview,
  previewSellerConversionAdmin,
  reviewSellerApplication,
  setUserRole,
  setUserStatus,
  updateWithdrawal,
} from "../controllers/adminController.js";

const router = express.Router();

// Deny-by-default: every /api/admin/* route requires valid session + ADMIN role
router.use(authenticate, authorize("admin"));

router.get("/dashboard", getAdminDashboard);
router.get("/users", adminUsers);
router.patch("/users/:id/role", setUserRole);
router.patch("/users/:id/status", setUserStatus);
router.get("/users/:id/conversion-preview", previewSellerConversionAdmin);
router.post("/users/:id/convert-to-buyer", convertSellerToBuyerAdmin);

router.get("/seller-applications", listSellerApplications);
router.patch("/seller-applications/:id", reviewSellerApplication);

router.get("/products", adminProducts);
router.delete("/products/:id", deleteAdminProduct);
router.patch("/products/:id/moderate", moderateAdminProduct);

router.get("/orders", adminOrders);

router.get("/withdrawals", adminWithdrawals);
router.patch("/withdrawals/:id", updateWithdrawal);

router.get("/coupons", adminCoupons);
router.patch("/coupons/:id", moderateAdminCoupon);

router.get("/events", adminEvents);
router.patch("/events/:id", moderateAdminEvent);

router.get("/reviews", adminReviews);
router.patch("/reviews/:id", moderateAdminReview);

router.get("/audit-logs", adminAuditLogs);

export default router;

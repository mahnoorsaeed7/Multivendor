import express from "express";
import {
  createPaymentSession,
  getPaymentStatus,
  handleSafepayWebhook,
} from "../controllers/paymentController.js";
import { authenticate } from "../middleware/authenticate.js";
import { authorize } from "../middleware/authorize.js";

const router = express.Router();

router.post(
  "/webhook",
  handleSafepayWebhook
);

router.post(
  "/:orderId",
  authenticate,
  authorize("BUYER"),
  createPaymentSession
);

router.get(
  "/status/:tracker",
  authenticate,
  authorize("BUYER"),
  getPaymentStatus
);

export default router;
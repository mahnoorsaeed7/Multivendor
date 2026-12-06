import crypto from "node:crypto";
import mongoose from "mongoose";
import Order from "../models/Order.js";
import Payment from "../models/Payment.js";
import WebhookEvent from "../models/WebhookEvent.js";
import Product from "../models/Product.js";
import Coupon from "../models/Coupon.js";
import safepay from "../services/safepay.js";

const clientUrl = () => (process.env.CLIENT_URL || "http://localhost:5173").replace(/\/$/, "");
const toMinorUnits = (amount) => Math.round(Number(amount) * 100);
const createInternalReference = (orderId) =>
  `PAY-${String(orderId).slice(-8)}-${Date.now()}-${crypto.randomBytes(2).toString("hex")}`;

const safeEqual = (leftValue, rightValue) => {
  const left = Buffer.from(String(leftValue));
  const right = Buffer.from(String(rightValue));
  return left.length === right.length && left.length > 0 && crypto.timingSafeEqual(left, right);
};

export const signatureMatches = (rawBody, supplied, secret, timestamp) => {
  if (!Buffer.isBuffer(rawBody) || !supplied || !secret) return false;

  if (timestamp) {
    const parsedTimestamp = Date.parse(timestamp);
    if (!Number.isFinite(parsedTimestamp) || Math.abs(Date.now() - parsedTimestamp) > 5 * 60 * 1000) {
      return false;
    }

    const decodedSecret = Buffer.from(secret, "base64");
    if (!decodedSecret.length) return false;
    const expected = `sha256=${crypto
      .createHmac("sha256", decodedSecret)
      .update(timestamp)
      .update(".")
      .update(rawBody)
      .digest("hex")}`;
    return safeEqual(expected, String(supplied).trim());
  }

  // Legacy Safepay endpoints sign the exact raw JSON request body with HMAC-SHA512.
  const expected = crypto.createHmac("sha512", secret).update(rawBody).digest("hex");
  const normalized = String(supplied).trim().replace(/^sha512=/i, "").toLowerCase();
  return safeEqual(expected, normalized);
};

const releaseOrderResources = async (order, session) => {
  if (order.inventoryReleased) return;
  for (const item of order.items) {
    if (item.product) {
      await Product.updateOne(
        { _id: item.product },
        { $inc: { inventory: item.quantity } },
        { session }
      );
    }
  }
  if (order.couponSnapshot?.couponId) {
    await Coupon.updateOne(
      { _id: order.couponSnapshot.couponId, usedCount: { $gt: 0 } },
      { $inc: { usedCount: -1 } },
      { session }
    );
  }
  order.inventoryReleased = true;
};

const applyEventToPaymentAndOrder = async ({
  payment,
  order,
  eventType,
  payload = {},
  providerState = "",
  session,
}) => {
  if (providerState) {
    payment.providerState = providerState;
  }

  if (eventType === "payment.processing") {
    if (["created", "pending"].includes(payment.status)) {
      payment.status = "processing";
      order.paymentStatus = "processing";
    }
  } else if (eventType === "payment.succeeded" || eventType === "payment.completed") {
    // Do not resurrect an order after a terminal failure/cancellation/refund.
    if (["created", "pending", "processing"].includes(payment.status)) {
      payment.status = "paid";
      order.paymentStatus = "paid";
      if (order.orderStatus === "pending_payment") {
        order.orderStatus = "confirmed";
      }
      order.paidAt = order.paidAt || new Date();
    }
  } else if (eventType === "payment.refunded" || eventType === "payment.refund_partial") {
    if (["paid", "partially_refunded"].includes(payment.status)) {
      const refundMinor = Number(
        payload?.data?.refund_amount ??
          payload?.data?.refundAmount ??
          payload?.refund_amount
      );
      const hasRefundAmount = Number.isFinite(refundMinor) && refundMinor > 0;
      const partialSignal =
        eventType === "payment.refund_partial" ||
        payload?.data?.state === "TRACKER_PARTIAL_REFUND";

      if (hasRefundAmount) {
        const cumulativeRefund = Math.min(
          payment.amount,
          Number(payment.refundedAmount || 0) + refundMinor / 100
        );
        payment.refundedAmount = Math.round(cumulativeRefund * 100) / 100;
      } else if (!partialSignal) {
        payment.refundedAmount = payment.amount;
      }

      const isFullyRefunded = !partialSignal || payment.refundedAmount >= payment.amount;
      payment.status = isFullyRefunded ? "refunded" : "partially_refunded";
      order.paymentStatus = payment.status;
    }
  } else if (!["paid", "partially_refunded", "refunded"].includes(payment.status)) {
    const nextStatus = eventType === "payment.cancelled" ? "cancelled" : "failed";
    payment.status = nextStatus;
    payment.failureReason = `Safepay reported ${eventType}`;
    order.paymentStatus = nextStatus;
    order.orderStatus = "cancelled";
    order.cancelledAt = order.cancelledAt || new Date();
    await releaseOrderResources(order, session);
  }

  await payment.save({ session });
  await order.save({ session });
};

export const handleSafepayWebhook = async (req, res) => {
  if (!Buffer.isBuffer(req.body)) return res.status(400).send("Expected raw webhook body");

  const signature = req.headers["x-sfpy-signature"] || req.headers["x-safepay-signature"];
  const timestamp = req.headers["x-sfpy-timestamp"];
  if (!signatureMatches(req.body, signature, process.env.SAFEPAY_WEBHOOK_SECRET, timestamp)) {
    return res.status(401).send("Invalid webhook signature");
  }

  let payload;
  try {
    payload = JSON.parse(req.body.toString("utf8"));
  } catch {
    return res.status(400).send("Invalid JSON payload");
  }

  const eventType = String(
    req.headers["x-sfpy-event-type"] ||
      payload?.type ||
      payload?.webhook_event_type ||
      payload?.event ||
      ""
  );
  const eventId = String(
    req.headers["x-sfpy-event-id"] ||
      payload?.id ||
      payload?.identifier ||
      payload?.token ||
      crypto.createHash("sha256").update(req.body).digest("hex")
  );
  const trackerValue =
    payload?.data?.tracker ||
    payload?.data?.notification?.tracker ||
    payload?.notification?.tracker ||
    payload?.tracker ||
    payload?.data?.payment?.tracker;
  const tracker = typeof trackerValue === "string" ? trackerValue : trackerValue?.token;
  const session = await mongoose.startSession();

  try {
    session.startTransaction();
    await WebhookEvent.create(
      [{ eventId, eventType: eventType || "unknown", payload, receivedAt: new Date() }],
      { session }
    );

    const supportedEvents = new Set([
      "payment.processing",
      "payment.succeeded",
      "payment.completed",
      "payment.failed",
      "payment.cancelled",
      "payment.refunded",
      "payment.refund_partial",
    ]);

    if (!supportedEvents.has(eventType)) {
      await WebhookEvent.updateOne({ eventId }, { $set: { processedAt: new Date() } }, { session });
      await session.commitTransaction();
      return res.status(200).send("Ignored");
    }
    if (!tracker) {
      await session.abortTransaction();
      return res.status(400).send("Missing payment tracker");
    }

    const payment = await Payment.findOne({ trackerToken: tracker }).session(session);
    if (!payment) {
      await session.abortTransaction();
      return res.status(404).send("Payment not found");
    }
    const order = await Order.findById(payment.order).session(session);
    if (!order) {
      await session.abortTransaction();
      return res.status(404).send("Order not found");
    }

    await applyEventToPaymentAndOrder({
      payment,
      order,
      eventType,
      payload,
      providerState: String(payload?.data?.state || ""),
      session,
    });

    await WebhookEvent.updateOne({ eventId }, { $set: { processedAt: new Date() } }, { session });
    await session.commitTransaction();
    return res.status(200).send("OK");
  } catch (error) {
    if (session.inTransaction()) await session.abortTransaction();
    if (error?.code === 11000 || error?.code === 112 || error?.hasErrorLabel?.("TransientTransactionError")) {
      return res.status(200).send("Duplicate event");
    }
    console.error("Safepay webhook failed:", error.message);
    return res.status(500).send("Webhook processing failed");
  } finally {
    await session.endSession();
  }
};

export const createPaymentSession = async (req, res) => {
  try {
    const { orderId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(orderId)) {
      return res.status(400).json({ success: false, message: "Invalid order ID" });
    }

    const order = await Order.findOne({ _id: orderId, buyer: req.user._id });
    if (!order) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }
    if (order.orderStatus === "cancelled" || ["paid", "refunded", "partially_refunded"].includes(order.paymentStatus)) {
      return res.status(400).json({ success: false, message: "This order cannot be paid" });
    }

    const reference = createInternalReference(order._id);

    if (process.env.MOCK_EXTERNAL_SERVICES === "true") {
      await Payment.updateMany(
        { order: order._id, status: { $in: ["created", "pending", "processing"] } },
        { $set: { status: "cancelled", failureReason: "Superseded by a newer checkout session" } }
      );
      const trackerToken = `test_${order._id}_${Date.now()}`;
      await Payment.create({
        order: order._id,
        buyer: req.user._id,
        provider: "safepay",
        trackerToken,
        reference,
        amount: order.total,
        currency: order.currency,
        status: "pending",
      });
      order.paymentStatus = "pending";
      await order.save();
      return res.status(200).json({
        success: true,
        data: {
          checkoutURL: `${clientUrl()}/payments/success?tracker=${trackerToken}`,
          trackerToken,
          reference,
        },
      });
    }

    if (!process.env.SAFEPAY_API_KEY?.trim()) {
      return res.status(503).json({ success: false, message: "Safepay API key is not configured" });
    }
    if (!process.env.SAFEPAY_SECRET_KEY?.trim()) {
      return res.status(503).json({ success: false, message: "Safepay secret is not configured" });
    }

    const gateway = safepay.getSafepay();
    const env = safepay.getSafepayEnv();

    const setup = await gateway.payments.session.setup({
      merchant_api_key: process.env.SAFEPAY_API_KEY.trim(),
      intent: "CYBERSOURCE",
      mode: "payment",
      entry_mode: "raw",
      currency: order.currency,
      amount: toMinorUnits(order.total),
      metadata: { order_id: order._id.toString() },
      include_fees: false,
    });

    const trackerToken = setup?.data?.tracker?.token || setup?.tracker?.token;
    if (!trackerToken) {
      throw new Error("Safepay did not return a tracker token");
    }

    const passport = await gateway.client.passport.create();
    const authToken = passport?.data?.token || passport?.data || passport?.token;
    if (!authToken || typeof authToken !== "string") {
      throw new Error("Safepay did not return an authentication token");
    }

    const successUrl = `${clientUrl()}/payments/success?tracker=${encodeURIComponent(trackerToken)}`;
    const cancelUrl = `${clientUrl()}/payments/cancel?tracker=${encodeURIComponent(trackerToken)}`;

    const checkoutURL = gateway.checkout.createCheckoutUrl({
      env,
      tbt: authToken,
      tracker: trackerToken,
      source: "hosted",
      order_id: order._id.toString(),
      redirect_url: successUrl,
      cancel_url: cancelUrl,
    });
    if (!checkoutURL) {
      throw new Error("Safepay did not return a checkout URL");
    }

    await Payment.updateMany(
      { order: order._id, status: { $in: ["created", "pending", "processing"] } },
      { $set: { status: "cancelled", failureReason: "Superseded by a newer checkout session" } }
    );

    await Payment.create({
      order: order._id,
      buyer: req.user._id,
      provider: "safepay",
      trackerToken,
      reference,
      amount: order.total,
      currency: order.currency,
      status: "pending",
      providerState: setup?.data?.tracker?.state || "TRACKER_STARTED",
    });
    order.paymentStatus = "pending";
    await order.save();

    return res.status(200).json({
      success: true,
      data: { checkoutURL, trackerToken, reference },
    });
  } catch (error) {
    console.error("createPaymentSession error:", error?.message || "Unknown Safepay error");
    return res.status(502).json({
      success: false,
      message: error?.message || "Failed to initialize payment session",
    });
  }
};

export const getPaymentStatus = async (req, res) => {
  try {
    const payment = await Payment.findOne({
      trackerToken: req.params.tracker,
      buyer: req.user._id,
    }).populate("order");
    if (!payment) {
      return res.status(404).json({ success: false, message: "Payment not found" });
    }

    let safepayState = payment.providerState || null;
    const isPending = ["created", "pending", "processing"].includes(payment.status);

    if (
      isPending &&
      process.env.MOCK_EXTERNAL_SERVICES !== "true" &&
      process.env.SAFEPAY_SECRET_KEY?.trim()
    ) {
      try {
        const response = await safepay.getSafepay().reporter.payments.fetch(req.params.tracker);
        safepayState = response?.data?.tracker?.state || null;

        if (safepayState === "TRACKER_ENDED" || safepayState === "TRACKER_CANCELLED") {
          const session = await mongoose.startSession();
          try {
            session.startTransaction();
            const freshPayment = await Payment.findById(payment._id).session(session);
            const freshOrder = await Order.findById(payment.order?._id || payment.order).session(session);
            if (freshPayment && freshOrder) {
              await applyEventToPaymentAndOrder({
                payment: freshPayment,
                order: freshOrder,
                eventType:
                  safepayState === "TRACKER_ENDED" ? "payment.succeeded" : "payment.cancelled",
                providerState: safepayState,
                session,
              });
              payment.status = freshPayment.status;
              if (payment.order) payment.order.orderStatus = freshOrder.orderStatus;
            }
            await session.commitTransaction();
          } catch (txError) {
            if (session.inTransaction()) await session.abortTransaction();
            console.warn("Safepay reporter reconciliation failed:", txError.message);
          } finally {
            await session.endSession();
          }
        }
      } catch (error) {
        console.warn("Safepay status lookup unavailable:", error.message);
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        paymentStatus: payment.status,
        orderStatus: payment.order?.orderStatus,
        orderId: payment.order?._id,
        reference: payment.reference,
        safepayState,
      },
    });
  } catch {
    return res.status(500).json({ success: false, message: "Failed to fetch payment status" });
  }
};

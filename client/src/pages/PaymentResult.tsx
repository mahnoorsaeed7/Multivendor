import { useEffect, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { createPaymentSession, getPaymentStatus } from "../api.js";

type ResultStatus =
  | "checking"
  | "paid"
  | "processing"
  | "partially_refunded"
  | "refunded"
  | "pending"
  | "cancelled"
  | "failed"
  | "unknown";

const PaymentResult = () => {
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const tracker = searchParams.get("tracker");
  const isCancelRoute = location.pathname.includes("/payments/cancel");

  const [status, setStatus] = useState<ResultStatus>("checking");
  const [orderId, setOrderId] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [message, setMessage] = useState("Confirming your payment…");

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    if (!tracker) {
      setStatus("unknown");
      setMessage("Payment tracker is missing.");
      return undefined;
    }

    let attempts = 0;

    const checkStatus = async () => {
      try {
        const data = await getPaymentStatus(tracker);
        if (cancelled) return;
        if (data.orderId) setOrderId(data.orderId);

        if (data.paymentStatus === "paid") {
          setStatus("paid");
          setMessage("Your payment has been confirmed.");
          return;
        }

        if (data.paymentStatus === "refunded" || data.paymentStatus === "partially_refunded") {
          setStatus(data.paymentStatus);
          setMessage(
            data.paymentStatus === "refunded"
              ? "This payment has been refunded."
              : "A partial refund has been recorded for this payment."
          );
          return;
        }

        if (data.paymentStatus === "cancelled") {
          setStatus("cancelled");
          setMessage("The payment session was cancelled.");
          return;
        }

        if (data.paymentStatus === "failed" || data.orderStatus === "cancelled") {
          setStatus("failed");
          setMessage("The payment was not completed.");
          return;
        }

        if (isCancelRoute) {
          setStatus("cancelled");
          setMessage("Payment was cancelled before completion. You can retry payment from your orders.");
          return;
        }

        if (data.paymentStatus === "processing") {
          setStatus("processing");
          setMessage("Payment is being processed by Safepay…");
        }

        attempts += 1;

        if (attempts >= 15) {
          setStatus("pending");
          setMessage(
            "Payment is still awaiting confirmation from Safepay. Please check your order history shortly."
          );
          return;
        }

        timer = setTimeout(checkStatus, 2000);
      } catch (error) {
        if (cancelled) return;
        setStatus("unknown");
        setMessage(error instanceof Error ? error.message : "Could not confirm payment.");
      }
    };

    checkStatus();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [tracker, isCancelRoute]);

  const handleRetryPayment = async () => {
    if (!orderId) return;
    try {
      setRetrying(true);
      const session = await createPaymentSession(orderId);
      window.location.href = session.checkoutURL;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not start a new payment session.");
      setRetrying(false);
    }
  };

  const heading =
    status === "paid"
      ? "Payment confirmed"
      : status === "refunded"
      ? "Payment refunded"
      : status === "partially_refunded"
      ? "Partial refund recorded"
      : status === "cancelled"
      ? "Payment cancelled"
      : status === "failed"
      ? "Payment not completed"
      : status === "processing"
      ? "Processing payment"
      : "Confirming payment";

  return (
    <main className="mx-auto max-w-5xl px-6 py-16 md:px-12">
      <div className="max-w-2xl border-y border-neutral-200 py-12 dark:border-neutral-800">
        <p className="font-sans text-xs uppercase tracking-[0.2em] text-neutral-500 dark:text-neutral-400">
          Payment
        </p>

        <h1 className="mt-3 font-serif text-5xl tracking-tight text-neutral-900 dark:text-neutral-100">
          {heading}
        </h1>

        <p className="mt-5 font-sans leading-relaxed text-neutral-600 dark:text-neutral-300">
          {message}
        </p>

        {status !== "checking" && (
          <div className="mt-8 flex flex-wrap gap-3">
            {(status === "cancelled" || status === "pending") && orderId && (
              <button
                type="button"
                onClick={handleRetryPayment}
                disabled={retrying}
                className="bg-black px-5 py-3 font-sans text-sm font-medium text-white transition-transform duration-150 hover:-translate-y-0.5 disabled:opacity-50 active:scale-[0.98] dark:bg-white dark:text-neutral-950"
              >
                {retrying ? "Redirecting…" : "Retry payment"}
              </button>
            )}

            <Link
              to="/orders"
              className="bg-black px-5 py-3 font-sans text-sm font-medium text-white transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.98] dark:bg-white dark:text-neutral-950"
            >
              View orders
            </Link>

            <Link
              to="/products"
              className="border border-neutral-300 bg-transparent px-5 py-3 font-sans text-sm font-medium text-neutral-900 transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.98] dark:border-neutral-700 dark:text-neutral-100"
            >
              Continue shopping
            </Link>
          </div>
        )}
      </div>
    </main>
  );
};

export default PaymentResult;

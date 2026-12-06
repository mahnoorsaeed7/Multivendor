import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { createPaymentSession, getMyOrders } from "../api.js";
import type { Order } from "../types";

const statusLabel = (status: string) => status.replace(/_/g, " ");

const Orders = () => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [payingOrderId, setPayingOrderId] = useState<string | null>(null);

  useEffect(() => {
    const loadOrders = async () => {
      try {
        setLoading(true);
        setError(null);
        const data = await getMyOrders();
        setOrders(data);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Failed to load orders");
      } finally {
        setLoading(false);
      }
    };

    loadOrders();
  }, []);

  const handlePayNow = async (orderId: string) => {
    try {
      setPayingOrderId(orderId);
      setError(null);
      const session = await createPaymentSession(orderId);
      window.location.href = session.checkoutURL;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not initialize payment session");
      setPayingOrderId(null);
    }
  };

  if (loading) {
    return (
      <main className="mx-auto max-w-6xl px-4 py-10">
        <div className="glass-surface inline-block rounded-2xl px-6 py-4">
          <p className="font-sans text-sm text-[#5B626E] animate-pulse dark:text-[#A4AAB5]">Loading orders…</p>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-2 py-6 sm:px-4">
      <div className="max-w-3xl">
        <p className="ui-eyebrow">
          Account
        </p>
        <h1 className="ui-page-title mt-1.5">
          Your orders
        </h1>
      </div>

      {error && (
        <div className="mt-6 rounded-xl border border-rose-300/80 bg-rose-50/80 p-4 font-sans text-sm text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200">
          {error}
        </div>
      )}

      {orders.length === 0 ? (
        <div className="glass-surface mt-8 rounded-2xl p-8 py-12 text-center">
          <p className="ui-section-title">
            No orders yet.
          </p>
          <Link
            to="/products"
            className="ui-btn-primary mt-5"
          >
            Start shopping
          </Link>
        </div>
      ) : (
        <div className="mt-8 space-y-4">
          {orders.map((order: any) => {
            const canPay =
              order.orderStatus === "pending_payment" &&
              ["unpaid", "pending"].includes(order.paymentStatus);

            return (
              <article
                key={order._id}
                className="glass-surface rounded-2xl p-6"
              >
                <div className="flex flex-col gap-5 md:flex-row md:items-start md:justify-between">
                  <div>
                    <p className="ui-eyebrow">
                      Order
                    </p>
                    <h2 className="mt-1.5 font-serif text-xl font-semibold text-[#1F242D] dark:text-[#ECEAE3]">
                      #{order._id.slice(-8)}
                    </h2>
                    <p className="mt-1.5 font-sans text-sm text-[#5B626E] dark:text-[#A4AAB5]">
                      {new Date(order.createdAt).toLocaleDateString()}
                    </p>
                  </div>

                  <div className="text-left md:text-right">
                    <p className="ui-eyebrow">
                      Status
                    </p>
                    <p className="mt-1.5 inline-block rounded-full bg-emerald-50/85 px-3 py-0.5 font-sans text-xs font-semibold capitalize text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300">
                      {statusLabel(order.orderStatus)}
                    </p>
                    <p className="mt-1.5 font-sans text-xs capitalize text-[#5B626E] dark:text-[#A4AAB5]">
                      Payment: {statusLabel(order.paymentStatus)}
                    </p>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-4 border-t border-stone-900/8 pt-4 font-sans text-sm dark:border-white/8">
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="text-[#4F5663] dark:text-[#B8BDC7]">
                      {order.items.length} item{order.items.length !== 1 ? "s" : ""}
                    </span>
                    {canPay && (
                      <button
                        type="button"
                        onClick={() => handlePayNow(order._id)}
                        disabled={payingOrderId === order._id}
                        className="ui-btn-primary"
                      >
                        {payingOrderId === order._id ? "Redirecting…" : "Complete payment"}
                      </button>
                    )}
                  </div>

                  <div className="text-right">
                    {Number(order.promotionalDiscount || 0) > 0 && (
                      <p className="text-xs text-emerald-700 dark:text-emerald-400">
                        Event savings: PKR {Number(order.promotionalDiscount).toLocaleString()}
                      </p>
                    )}
                    {Number(order.discount || 0) > 0 && (
                      <p className="text-xs text-emerald-700 dark:text-emerald-400">
                        Coupon savings: PKR {Number(order.discount).toLocaleString()}
                      </p>
                    )}
                    <span className="text-base font-semibold text-[#1F242D] dark:text-[#ECEAE3]">
                      PKR {Number(order.total).toLocaleString()}
                    </span>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </main>
  );
};

export default Orders;

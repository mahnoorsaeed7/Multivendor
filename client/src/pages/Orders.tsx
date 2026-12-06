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
      <main className="mx-auto max-w-6xl px-6 py-12 md:px-12">
        <p className="font-sans text-sm text-neutral-600 dark:text-neutral-400">Loading orders…</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-12 md:px-12">
      <div className="max-w-3xl">
        <p className="font-sans text-xs uppercase tracking-[0.2em] text-neutral-500 dark:text-neutral-400">
          Account
        </p>
        <h1 className="mt-3 font-serif text-5xl tracking-tight text-neutral-900 dark:text-neutral-100">
          Your orders
        </h1>
      </div>

      {error && (
        <div className="mt-6 border border-red-200 bg-red-50 p-4 font-sans text-sm text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200">
          {error}
        </div>
      )}

      {orders.length === 0 ? (
        <div className="mt-12 border-y border-neutral-200 py-12 dark:border-neutral-800">
          <p className="font-serif text-2xl text-neutral-900 dark:text-neutral-100">
            No orders yet.
          </p>
          <Link
            to="/products"
            className="mt-4 inline-block font-sans text-sm text-neutral-700 underline hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white"
          >
            Start shopping
          </Link>
        </div>
      ) : (
        <div className="mt-12 space-y-4">
          {orders.map((order: any) => {
            const canPay =
              order.orderStatus === "pending_payment" &&
              ["unpaid", "pending"].includes(order.paymentStatus);

            return (
              <article
                key={order._id}
                className="border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900"
              >
                <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
                  <div>
                    <p className="font-sans text-xs uppercase tracking-[0.16em] text-neutral-500 dark:text-neutral-400">
                      Order
                    </p>
                    <h2 className="mt-2 font-serif text-2xl text-neutral-900 dark:text-neutral-100">
                      #{order._id.slice(-8)}
                    </h2>
                    <p className="mt-2 font-sans text-sm text-neutral-500 dark:text-neutral-400">
                      {new Date(order.createdAt).toLocaleDateString()}
                    </p>
                  </div>

                  <div className="text-left md:text-right">
                    <p className="font-sans text-xs uppercase tracking-[0.16em] text-neutral-500 dark:text-neutral-400">
                      Status
                    </p>
                    <p className="mt-2 font-sans text-sm font-medium capitalize text-emerald-800 dark:text-emerald-400">
                      {statusLabel(order.orderStatus)}
                    </p>
                    <p className="mt-1 font-sans text-sm capitalize text-neutral-600 dark:text-neutral-300">
                      Payment: {statusLabel(order.paymentStatus)}
                    </p>
                  </div>
                </div>

                <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-neutral-200 pt-5 font-sans text-sm dark:border-neutral-800">
                  <div className="flex flex-wrap items-center gap-4">
                    <span className="text-neutral-700 dark:text-neutral-300">
                      {order.items.length} item{order.items.length !== 1 ? "s" : ""}
                    </span>
                    {canPay && (
                      <button
                        type="button"
                        onClick={() => handlePayNow(order._id)}
                        disabled={payingOrderId === order._id}
                        className="bg-black px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-neutral-800 disabled:opacity-50 dark:bg-white dark:text-neutral-950"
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
                    <span className="font-medium text-neutral-900 dark:text-neutral-100">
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

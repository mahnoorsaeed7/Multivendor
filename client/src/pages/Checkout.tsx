import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { createOrder, createPaymentSession, getProfile, previewCoupon } from "../api.js";
import { useCart } from "../context/CartContext.jsx";

const Checkout = () => {
  const navigate = useNavigate();
  const { cart, loading: cartLoading, loadCart } = useCart() as {
    cart: { items: Array<any> };
    loading: boolean;
    loadCart: () => Promise<void>;
  };

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [couponCode, setCouponCode] = useState("");
  const [couponPreview, setCouponPreview] = useState<any>(null);
  const [couponMessage, setCouponMessage] = useState<string | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);
  const [shippingAddress, setShippingAddress] = useState<any>(null);

  const items = useMemo(() => (Array.isArray(cart?.items) ? cart.items : []), [cart]);

  useEffect(() => {
    getProfile()
      .then((profile) => {
        const preferred =
          profile.addresses?.find((address: any) => address.isDefault) || profile.addresses?.[0];
        setShippingAddress(preferred || null);
      })
      .catch(() => {});
  }, []);

  const subtotal = useMemo(() => {
    return items.reduce((total: number, item: any) => {
      const price = item?.product?.price || 0;
      const qty = item?.quantity || 0;
      return total + price * qty;
    }, 0);
  }, [items]);

  const handleApplyCoupon = async () => {
    const trimmed = couponCode.trim().toUpperCase();
    setCouponError(null);
    setCouponMessage(null);
    if (!trimmed) {
      setCouponPreview(null);
      return;
    }
    try {
      setCheckingCoupon(true);
      const result = await previewCoupon(trimmed);
      setCouponPreview(result);
      setCouponMessage(
        result.discount > 0
          ? `Coupon ${trimmed} applied: -PKR ${Number(result.discount).toLocaleString()}`
          : "No discount applicable."
      );
    } catch (err) {
      setCouponPreview(null);
      setCouponError(err instanceof Error ? err.message : "Invalid coupon code");
    } finally {
      setCheckingCoupon(false);
    }
  };

  const handleCheckout = async () => {
    try {
      setSubmitting(true);
      setError(null);

      const order = await createOrder({
        couponCode: couponCode.trim() || undefined,
        shippingAddress,
      });
      if (!order?._id) {
        throw new Error("Order was created without an order ID. Please check your order history.");
      }
      await loadCart().catch(() => {});
      const payment = await createPaymentSession(order._id);
      window.location.href = payment.checkoutURL;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Checkout failed");
    } finally {
      setSubmitting(false);
    }
  };

  if (cartLoading) {
    return (
      <main className="mx-auto max-w-5xl px-6 py-12 md:px-12">
        <p className="font-sans text-sm text-neutral-600 dark:text-neutral-400">
          Loading checkout…
        </p>
      </main>
    );
  }

  if (items.length === 0) {
    return (
      <main className="mx-auto max-w-5xl px-6 py-12 md:px-12">
        <h1 className="font-serif text-4xl tracking-tight text-neutral-900 dark:text-neutral-100">
          Your cart is empty
        </h1>
        <button
          type="button"
          onClick={() => navigate("/products")}
          className="mt-8 bg-black px-5 py-3 text-sm font-medium text-white transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.98] dark:bg-white dark:text-neutral-950"
        >
          Return to marketplace
        </button>
      </main>
    );
  }

  const displaySubtotal = couponPreview?.subtotal ?? subtotal;
  const displayDiscount = couponPreview?.discount ?? 0;
  const displayPromo = couponPreview?.promotionalDiscount ?? 0;
  const displayTotal = couponPreview?.total ?? subtotal;

  return (
    <main className="mx-auto max-w-6xl px-6 py-12 md:px-12">
      <div className="grid gap-12 lg:grid-cols-[1fr_380px]">
        <section>
          <p className="font-sans text-xs uppercase tracking-[0.2em] text-neutral-500 dark:text-neutral-400">
            Checkout
          </p>
          <h1 className="mt-3 max-w-2xl font-serif text-5xl tracking-tight text-neutral-900 dark:text-neutral-100">
            Review your order
          </h1>

          <div className="mt-10 divide-y divide-neutral-200 border-y border-neutral-200 dark:divide-neutral-800 dark:border-neutral-800">
            {items.map((item: any, index: number) => {
              const product = item?.product || {};
              const title = product.title || "Item";
              const price = product.price || 0;
              const quantity = item?.quantity || 1;
              const key = product._id || index;

              return (
                <article key={key} className="grid gap-4 py-6 sm:grid-cols-[1fr_auto]">
                  <div>
                    <h2 className="line-clamp-2 font-serif text-xl text-neutral-900 dark:text-neutral-100">
                      {title}
                    </h2>
                    <p className="mt-1 font-sans text-sm text-neutral-500 dark:text-neutral-400">
                      Qty {quantity}
                    </p>
                  </div>
                  <p className="font-sans text-sm font-medium text-neutral-900 dark:text-neutral-100">
                    PKR {(price * quantity).toLocaleString()}
                  </p>
                </article>
              );
            })}
          </div>
        </section>

        <aside className="h-fit border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900">
          <p className="font-sans text-xs uppercase tracking-[0.18em] text-neutral-500 dark:text-neutral-400">
            Order summary
          </p>

          <div className="mt-6 space-y-3 font-sans text-sm">
            <div className="flex justify-between">
              <span className="text-neutral-500 dark:text-neutral-400">
                {couponPreview ? "Subtotal (after active events)" : "Cart preview"}
              </span>
              <span className="font-medium text-neutral-900 dark:text-neutral-100">
                PKR {Number(displaySubtotal).toLocaleString()}
              </span>
            </div>
            {displayPromo > 0 && (
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                <span>Event savings</span>
                <span>-PKR {Number(displayPromo).toLocaleString()}</span>
              </div>
            )}
            {displayDiscount > 0 && (
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400">
                <span>Coupon discount ({couponPreview?.couponSnapshot?.code})</span>
                <span>-PKR {Number(displayDiscount).toLocaleString()}</span>
              </div>
            )}
            <div className="flex justify-between border-t border-neutral-200 pt-4 dark:border-neutral-800">
              <span className="font-medium text-neutral-900 dark:text-neutral-100">Total</span>
              <span className="font-semibold text-neutral-900 dark:text-neutral-100">
                PKR {Number(displayTotal).toLocaleString()}
              </span>
            </div>
          </div>

          {shippingAddress ? (
            <div className="mt-5 border-t border-neutral-200 pt-4 text-xs text-neutral-600 dark:border-neutral-800 dark:text-neutral-300">
              <b className="text-neutral-900 dark:text-neutral-100">Shipping to</b>
              <p>
                {shippingAddress.recipient} · {shippingAddress.phone}
              </p>
              <p>
                {shippingAddress.line1} {shippingAddress.line2} · {shippingAddress.city}{" "}
                {shippingAddress.province}
              </p>
              <button
                type="button"
                onClick={() => navigate("/profile")}
                className="mt-1 inline-block underline hover:text-black dark:hover:text-white"
              >
                Change saved addresses in profile
              </button>
            </div>
          ) : (
            <p className="mt-4 text-xs text-neutral-500 dark:text-neutral-400">
              No saved delivery address.{" "}
              <button
                type="button"
                onClick={() => navigate("/profile")}
                className="underline text-neutral-800 dark:text-neutral-200"
              >
                Add one in your profile
              </button>{" "}
              before completing checkout.
            </p>
          )}

          <div className="mt-5">
            <label
              htmlFor="coupon-code"
              className="mb-2 block text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400"
            >
              Seller coupon code (optional)
            </label>
            <div className="flex gap-2">
              <input
                id="coupon-code"
                value={couponCode}
                onChange={(event) => {
                  setCouponCode(event.target.value.toUpperCase());
                  setCouponPreview(null);
                  setCouponMessage(null);
                  setCouponError(null);
                }}
                className="min-w-0 flex-1 border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 placeholder:text-neutral-400 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100 dark:placeholder:text-neutral-500"
                placeholder="Optional coupon code"
              />
              <button
                type="button"
                onClick={handleApplyCoupon}
                disabled={checkingCoupon || !couponCode.trim()}
                className="border border-neutral-300 px-3 py-2 text-xs font-bold uppercase tracking-wider text-neutral-800 hover:border-black disabled:opacity-40 dark:border-neutral-700 dark:text-neutral-200 dark:hover:border-white"
              >
                {checkingCoupon ? "..." : "Apply"}
              </button>
            </div>
            {couponMessage && (
              <p className="mt-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                {couponMessage}
              </p>
            )}
            {couponError && (
              <p className="mt-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                {couponError}
              </p>
            )}
            <p className="mt-1.5 text-xs text-neutral-500 dark:text-neutral-400">
              Coupons are optional and apply only to the issuing seller’s products. Final totals are
              calculated authoritatively on the server.
            </p>
          </div>

          {error && (
            <div className="mt-6 border border-red-300 bg-red-50 p-4 font-sans text-sm text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleCheckout}
            disabled={submitting || !shippingAddress}
            className="mt-8 w-full bg-black px-5 py-3.5 font-sans text-sm font-medium text-white transition-transform duration-150 hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-50 active:scale-[0.98] dark:bg-white dark:text-neutral-950"
          >
            {submitting ? "Preparing payment…" : "Continue to payment"}
          </button>
        </aside>
      </div>
    </main>
  );
};

export default Checkout;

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
      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <div className="glass-surface inline-block rounded-2xl px-6 py-4">
          <p className="font-sans text-sm text-[#5B626E] animate-pulse dark:text-[#A4AAB5]">
            Loading checkout…
          </p>
        </div>
      </main>
    );
  }

  if (items.length === 0) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <div className="glass-surface rounded-2xl p-8 py-14 text-center">
          <h1 className="ui-page-title">
            Your cart is empty
          </h1>
          <button
            type="button"
            onClick={() => navigate("/products")}
            className="ui-btn-primary mt-6 px-6 py-3"
          >
            Return to marketplace
          </button>
        </div>
      </main>
    );
  }

  const displaySubtotal = couponPreview?.subtotal ?? subtotal;
  const displayDiscount = couponPreview?.discount ?? 0;
  const displayPromo = couponPreview?.promotionalDiscount ?? 0;
  const displayTotal = couponPreview?.total ?? subtotal;

  return (
    <main className="mx-auto max-w-6xl px-2 py-6 sm:px-4">
      <div className="grid gap-8 lg:grid-cols-[1fr_390px]">
        <section className="glass-surface rounded-2xl p-6 sm:p-8">
          <p className="ui-eyebrow">
            Checkout
          </p>
          <h1 className="ui-page-title mt-2 max-w-2xl">
            Review your order
          </h1>

          <div className="mt-7 divide-y divide-stone-900/8 border-y border-stone-900/8 dark:divide-white/8 dark:border-white/8">
            {items.map((item: any, index: number) => {
              const product = item?.product || {};
              const title = product.title || "Item";
              const price = product.price || 0;
              const quantity = item?.quantity || 1;
              const key = product._id || index;

              return (
                <article key={key} className="grid gap-4 py-5 sm:grid-cols-[1fr_auto]">
                  <div>
                    <h2 className="line-clamp-2 font-serif text-lg font-semibold text-[#1F242D] dark:text-[#ECEAE3]">
                      {title}
                    </h2>
                    <p className="mt-1 font-sans text-sm text-[#5B626E] dark:text-[#A4AAB5]">
                      Qty {quantity}
                    </p>
                  </div>
                  <p className="font-sans text-sm font-semibold text-[#1F242D] dark:text-[#ECEAE3]">
                    PKR {(price * quantity).toLocaleString()}
                  </p>
                </article>
              );
            })}
          </div>
        </section>

        <aside className="glass-surface h-fit rounded-2xl p-6">
          <p className="ui-eyebrow">
            Order summary
          </p>

          <div className="mt-5 space-y-3 font-sans text-sm">
            <div className="flex justify-between">
              <span className="text-[#5B626E] dark:text-[#A4AAB5]">
                {couponPreview ? "Subtotal (after active events)" : "Cart preview"}
              </span>
              <span className="font-medium text-[#1F242D] dark:text-[#ECEAE3]">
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
            <div className="flex justify-between border-t border-stone-900/8 pt-4 dark:border-white/8">
              <span className="font-semibold text-[#1F242D] dark:text-[#ECEAE3]">Total</span>
              <span className="text-base font-semibold text-[#1F242D] dark:text-[#ECEAE3]">
                PKR {Number(displayTotal).toLocaleString()}
              </span>
            </div>
          </div>

          {shippingAddress ? (
            <div className="glass-subtle mt-5 rounded-xl p-3.5 text-xs text-[#4F5663] dark:text-[#B8BDC7]">
              <b className="font-semibold text-[#1F242D] dark:text-[#ECEAE3]">Shipping to</b>
              <p className="mt-1">
                {shippingAddress.recipient} · {shippingAddress.phone}
              </p>
              <p>
                {shippingAddress.line1} {shippingAddress.line2} · {shippingAddress.city}{" "}
                {shippingAddress.province}
              </p>
              <button
                type="button"
                onClick={() => navigate("/profile")}
                className="mt-1.5 inline-block font-medium underline hover:text-[#1F242D] dark:hover:text-[#ECEAE3]"
              >
                Change saved addresses in profile
              </button>
            </div>
          ) : (
            <p className="mt-4 text-xs text-[#5B626E] dark:text-[#A4AAB5]">
              No saved delivery address.{" "}
              <button
                type="button"
                onClick={() => navigate("/profile")}
                className="underline font-medium text-[#1F242D] dark:text-[#ECEAE3]"
              >
                Add one in your profile
              </button>{" "}
              before completing checkout.
            </p>
          )}

          <div className="mt-5">
            <label
              htmlFor="coupon-code"
              className="ui-eyebrow mb-2 block"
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
                className="ui-input min-w-0 flex-1"
                placeholder="Optional coupon code"
              />
              <button
                type="button"
                onClick={handleApplyCoupon}
                disabled={checkingCoupon || !couponCode.trim()}
                className="ui-btn-secondary px-3.5"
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
              <p className="mt-1.5 text-xs font-medium text-rose-700 dark:text-rose-400">
                {couponError}
              </p>
            )}
            <p className="mt-2 text-xs leading-relaxed text-[#7C828D] dark:text-[#8B92A0]">
              Coupons are optional and apply only to the issuing seller’s products. Final totals are
              calculated authoritatively on the server.
            </p>
          </div>

          {error && (
            <div className="mt-5 rounded-xl border border-rose-300/80 bg-rose-50/80 p-3.5 font-sans text-sm text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200">
              {error}
            </div>
          )}

          <button
            type="button"
            onClick={handleCheckout}
            disabled={submitting || !shippingAddress}
            className="ui-btn-primary mt-6 w-full py-3"
          >
            {submitting ? "Preparing payment…" : "Continue to payment"}
          </button>
        </aside>
      </div>
    </main>
  );
};

export default Checkout;

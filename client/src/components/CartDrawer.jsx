import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../context/AppContext.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useCart } from "../context/CartContext.jsx";

const fallbackImage = "https://images.unsplash.com/photo-1595187365443-f1b37c7a408a?w=500";

const CartDrawer = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { cartOpen, setCartOpen } = useApp();
  const { cart, loading: cartLoading, updateItem, removeItem } = useCart();

  const cartSubtotal = useMemo(() => {
    if (!cart?.items) return 0;
    return cart.items.reduce((sum, item) => {
      const price = item?.product?.price || 0;
      return sum + price * item.quantity;
    }, 0);
  }, [cart]);

  if (!cartOpen) return null;

  return (
    <div className="fixed inset-0 z-[70] overflow-hidden" role="dialog" aria-modal="true" aria-label="Shopping cart">
      <div
        className="absolute inset-0 bg-slate-950/35 backdrop-blur-xs transition-opacity"
        onClick={() => setCartOpen(false)}
      />

      <div className="fixed inset-y-0 right-0 z-10 flex max-w-full pl-8 sm:pl-10">
        <div className="glass-modal w-screen max-w-md transform rounded-l-2xl border-y-0 border-r-0 transition-all duration-300 ease-in-out">
          <div className="flex h-full flex-col justify-between p-6">
            <div className="flex items-center justify-between border-b border-stone-900/8 pb-4 dark:border-white/8">
              <h2 className="ui-section-title">Your Cart</h2>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label="Close cart drawer"
                className="flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold text-[#6B7280] transition-colors hover:bg-stone-900/6 hover:text-[#1F242D] dark:text-[#9CA3AF] dark:hover:bg-white/10 dark:hover:text-[#ECEAE3]"
              >
                ✕
              </button>
            </div>

            <div className="mt-5 flex-1 overflow-y-auto pr-1">
              {cartLoading ? (
                <p className="py-10 text-center text-sm text-[#5B626E] animate-pulse dark:text-[#A4AAB5]">
                  Loading Cart items...
                </p>
              ) : !cart?.items || cart.items.length === 0 ? (
                <div className="glass-subtle my-8 rounded-2xl px-6 py-14 text-center">
                  <p className="text-sm text-[#5B626E] dark:text-[#A4AAB5]">
                    Your cart is currently empty.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCartOpen(false);
                      navigate("/products");
                    }}
                    className="ui-btn-secondary mt-4"
                  >
                    Explore Products
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {cart.items.map((item) => {
                    const product = item?.product;
                    if (!product) return null;
                    return (
                      <article
                        key={product._id}
                        className="glass-subtle flex gap-3.5 rounded-xl p-3"
                      >
                        <div className="h-16 w-16 shrink-0 overflow-hidden rounded-lg border border-stone-900/8 bg-white/85 p-1.5 dark:border-white/8 dark:bg-[#12151B]/80">
                          <img
                            src={product.image || fallbackImage}
                            alt={product.title}
                            onError={(e) => {
                              e.currentTarget.src = fallbackImage;
                            }}
                            className="h-full w-full object-contain"
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="truncate font-serif text-sm font-semibold text-[#1F242D] dark:text-[#ECEAE3]">
                            {product.title}
                          </h3>
                          <p className="mt-0.5 text-xs text-[#5B626E] dark:text-[#A4AAB5]">
                            PKR {Number(product.price || 0).toLocaleString()}
                          </p>

                          <div className="mt-3 flex items-center justify-between">
                            <div className="flex items-center overflow-hidden rounded-lg border border-stone-900/12 bg-white/85 dark:border-white/12 dark:bg-[#12151B]/80">
                              <button
                                type="button"
                                onClick={() =>
                                  item.quantity > 1 && updateItem(product._id, item.quantity - 1)
                                }
                                disabled={item.quantity <= 1}
                                aria-label={`Decrease quantity for ${product.title}`}
                                className="px-2.5 py-1 text-xs font-bold text-[#1F242D] transition-colors hover:bg-stone-900/5 disabled:opacity-30 dark:text-[#ECEAE3] dark:hover:bg-white/10"
                              >
                                -
                              </button>
                              <span className="px-2.5 text-xs font-semibold text-[#1F242D] dark:text-[#ECEAE3]">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateItem(product._id, item.quantity + 1)}
                                aria-label={`Increase quantity for ${product.title}`}
                                className="px-2.5 py-1 text-xs font-bold text-[#1F242D] transition-colors hover:bg-stone-900/5 dark:text-[#ECEAE3] dark:hover:bg-white/10"
                              >
                                +
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeItem(product._id)}
                              className="rounded-lg px-2 py-1 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-950/50"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>

            {cart?.items && cart.items.length > 0 && (
              <div className="mt-5 border-t border-stone-900/8 pt-4 dark:border-white/8">
                <div className="mb-4 flex items-baseline justify-between text-[#1F242D] dark:text-[#ECEAE3]">
                  <span className="text-sm font-medium text-[#5B626E] dark:text-[#A4AAB5]">Subtotal</span>
                  <span className="text-lg font-semibold">PKR {cartSubtotal.toLocaleString()}</span>
                </div>

                <div className="flex flex-col gap-2.5">
                  {user?.role !== "buyer" && (
                    <p className="rounded-xl border border-amber-300/80 bg-amber-50/80 p-2.5 text-xs text-amber-900 dark:border-amber-800/70 dark:bg-amber-950/50 dark:text-amber-200">
                      Sign in with a buyer account to place orders at checkout.
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={user?.role !== "buyer"}
                    onClick={() => {
                      setCartOpen(false);
                      navigate("/checkout");
                    }}
                    className="ui-btn-primary w-full py-3"
                  >
                    Proceed to Checkout
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCartOpen(false);
                      navigate("/cart");
                    }}
                    className="ui-btn-secondary w-full py-2.5"
                  >
                    View Full Cart
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default CartDrawer;

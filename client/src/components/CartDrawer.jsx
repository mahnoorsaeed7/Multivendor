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
        className="absolute inset-0 bg-black/45 transition-opacity"
        onClick={() => setCartOpen(false)}
      />

      <div className="fixed inset-y-0 right-0 z-10 flex max-w-full pl-10">
        <div className="w-screen max-w-md transform border-l border-neutral-200 bg-white shadow-xl transition-all duration-300 ease-in-out dark:border-neutral-800 dark:bg-neutral-900">
          <div className="flex h-full flex-col justify-between p-6">
            <div className="flex items-center justify-between border-b border-neutral-100 pb-4 dark:border-neutral-800">
              <h2 className="font-serif text-2xl text-neutral-900 dark:text-neutral-100">Your Cart</h2>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label="Close cart drawer"
                className="p-1 font-bold text-neutral-400 hover:text-neutral-800 dark:text-neutral-400 dark:hover:text-neutral-100"
              >
                ✕
              </button>
            </div>

            <div className="mt-6 flex-1 overflow-y-auto">
              {cartLoading ? (
                <p className="py-10 text-center text-sm text-neutral-500 animate-pulse dark:text-neutral-400">
                  Loading Cart items...
                </p>
              ) : !cart?.items || cart.items.length === 0 ? (
                <div className="py-20 text-center">
                  <p className="text-sm text-neutral-500 dark:text-neutral-400">
                    Your cart is currently empty.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCartOpen(false);
                      navigate("/products");
                    }}
                    className="mt-4 border border-neutral-300 px-4 py-2 text-xs font-bold uppercase tracking-wider text-neutral-700 transition-colors hover:border-black hover:text-black dark:border-neutral-700 dark:text-neutral-200 dark:hover:border-white dark:hover:text-white"
                  >
                    Explore Products
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  {cart.items.map((item) => {
                    const product = item?.product;
                    if (!product) return null;
                    return (
                      <article
                        key={product._id}
                        className="flex gap-4 border border-neutral-100 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-950/60"
                      >
                        <div className="h-16 w-16 shrink-0 border border-neutral-200 bg-white p-1 dark:border-neutral-700 dark:bg-neutral-900">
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
                          <h3 className="truncate font-serif text-sm text-neutral-900 dark:text-neutral-100">
                            {product.title}
                          </h3>
                          <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                            PKR {Number(product.price || 0).toLocaleString()}
                          </p>

                          <div className="mt-3 flex items-center justify-between">
                            <div className="flex items-center border border-neutral-300 bg-white dark:border-neutral-700 dark:bg-neutral-900">
                              <button
                                type="button"
                                onClick={() =>
                                  item.quantity > 1 && updateItem(product._id, item.quantity - 1)
                                }
                                disabled={item.quantity <= 1}
                                aria-label={`Decrease quantity for ${product.title}`}
                                className="px-2 py-0.5 text-xs font-bold text-neutral-800 disabled:opacity-30 dark:text-neutral-200"
                              >
                                -
                              </button>
                              <span className="px-3 text-xs font-semibold text-neutral-800 dark:text-neutral-100">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => updateItem(product._id, item.quantity + 1)}
                                aria-label={`Increase quantity for ${product.title}`}
                                className="px-2 py-0.5 text-xs font-bold text-neutral-800 dark:text-neutral-200"
                              >
                                +
                              </button>
                            </div>
                            <button
                              type="button"
                              onClick={() => removeItem(product._id)}
                              className="text-xs font-semibold text-red-600 hover:text-red-700 dark:text-red-400 dark:hover:text-red-300"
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
              <div className="mt-6 border-t border-neutral-100 pt-4 dark:border-neutral-800">
                <div className="mb-4 flex items-baseline justify-between text-neutral-900 dark:text-neutral-100">
                  <span className="text-sm font-medium">Subtotal</span>
                  <span className="text-lg font-bold">PKR {cartSubtotal.toLocaleString()}</span>
                </div>

                <div className="flex flex-col gap-2">
                  {user?.role !== "buyer" && (
                    <p className="border border-amber-300 bg-amber-50 p-2 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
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
                    className="block w-full bg-black py-3 text-center text-xs font-bold uppercase tracking-widest text-white transition-colors hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
                  >
                    Proceed to Checkout
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCartOpen(false);
                      navigate("/cart");
                    }}
                    className="block w-full border border-neutral-300 py-2.5 text-center text-xs font-semibold uppercase tracking-widest text-neutral-700 transition-colors hover:border-black hover:text-black dark:border-neutral-700 dark:text-neutral-300 dark:hover:border-white dark:hover:text-white"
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

import { Link } from "react-router-dom";
import { useCart } from "../context/CartContext.jsx";

import CartItem from "../components/CartItem.jsx";
import CartSummary from "../components/CartSummary.jsx";

const Cart = () => {
  const { cart, loading, error } = useCart();

  if (loading) {
    return (
      <main className="mx-auto max-w-4xl py-12">
        <div className="glass-surface inline-block rounded-2xl px-6 py-4">
          <p className="text-sm text-[#5B626E] animate-pulse dark:text-[#A4AAB5]">
            Loading cart...
          </p>
        </div>
      </main>
    );
  }

  if (!cart.items || cart.items.length === 0) {
    return (
      <main className="glass-surface mx-auto max-w-4xl rounded-2xl p-8 py-14 text-center">
        <h1 className="ui-page-title">Your Cart</h1>
        {error && (
          <p className="mt-3 text-sm text-rose-700 dark:text-rose-400">{error}</p>
        )}
        <p className="mt-3 text-sm text-[#5B626E] dark:text-[#A4AAB5]">Your cart is empty.</p>
        <Link
          to="/products"
          className="ui-btn-primary mt-6 px-6"
        >
          Explore Products
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl space-y-6 py-6">
      <header>
        <p className="ui-eyebrow">
          Shopping bag
        </p>
        <h1 className="ui-page-title mt-1.5">
          Your Cart
        </h1>
      </header>

      {error && (
        <p className="rounded-xl border border-rose-300/80 bg-rose-50/80 p-3.5 text-sm text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200">
          {error}
        </p>
      )}

      <section className="space-y-4">
        {cart.items
          .filter((item) => item?.product?._id)
          .map((item) => (
            <CartItem key={item.product._id} item={item} />
          ))}
      </section>

      <CartSummary items={cart.items} />

      <div className="flex justify-end">
        <Link
          to="/checkout"
          className="ui-btn-primary px-6 py-3 tracking-widest"
        >
          Proceed to checkout
        </Link>
      </div>
    </main>
  );
};

export default Cart;

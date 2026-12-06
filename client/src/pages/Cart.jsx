import { Link } from "react-router-dom";
import { useCart } from "../context/CartContext.jsx";

import CartItem from "../components/CartItem.jsx";
import CartSummary from "../components/CartSummary.jsx";

const Cart = () => {
  const { cart, loading, error } = useCart();

  if (loading) {
    return (
      <main className="mx-auto max-w-4xl py-12">
        <p className="text-sm text-neutral-500 animate-pulse dark:text-neutral-400">
          Loading cart...
        </p>
      </main>
    );
  }

  if (!cart.items || cart.items.length === 0) {
    return (
      <main className="mx-auto max-w-4xl border border-neutral-200 bg-white p-8 py-12 text-center dark:border-neutral-800 dark:bg-neutral-900">
        <h1 className="font-serif text-3xl text-neutral-900 dark:text-neutral-100">Your Cart</h1>
        {error && (
          <p className="mt-3 text-sm text-red-600 dark:text-red-400">{error}</p>
        )}
        <p className="mt-3 text-sm text-neutral-500 dark:text-neutral-400">Your cart is empty.</p>
        <Link
          to="/products"
          className="mt-6 inline-block bg-black px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
        >
          Explore Products
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl space-y-6 py-8">
      <header>
        <p className="text-xs uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
          Shopping bag
        </p>
        <h1 className="mt-2 font-serif text-4xl text-neutral-900 dark:text-neutral-100">
          Your Cart
        </h1>
      </header>

      {error && (
        <p className="border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200">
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
          className="inline-block bg-black px-6 py-3 text-xs font-bold uppercase tracking-widest text-white transition-colors hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
        >
          Proceed to checkout
        </Link>
      </div>
    </main>
  );
};

export default Cart;

import { useEffect, useState } from "react";
import { getWishlist } from "../api.js";
import ProductCard from "../components/ProductCard.jsx";
import { useApp } from "../context/AppContext.jsx";

export default function Wishlist() {
  const { wishlist } = useApp();
  const [products, setProducts] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getWishlist()
      .then((data) => {
        if (active) setProducts(data);
      })
      .catch((e) => {
        if (active) setError(e.message);
      });
    return () => {
      active = false;
    };
  }, [wishlist.length]);

  return (
    <main className="py-6">
      <div className="mb-6">
        <p className="ui-eyebrow">Saved items</p>
        <h1 className="ui-page-title mt-1.5">
          Your wishlist
        </h1>
      </div>
      {error && (
        <p className="mb-4 rounded-xl border border-rose-300/80 bg-rose-50/80 p-3.5 text-sm text-rose-700 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200">
          {error}
        </p>
      )}
      {!products.length ? (
        <div className="glass-surface rounded-2xl py-16 text-center">
          <p className="text-sm text-[#5B626E] dark:text-[#A4AAB5]">Your wishlist is empty.</p>
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((product) => (
            <ProductCard key={product._id} product={product} />
          ))}
        </div>
      )}
    </main>
  );
}

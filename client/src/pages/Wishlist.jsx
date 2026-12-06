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
    <main className="py-8">
      <h1 className="mb-6 font-serif text-4xl text-neutral-900 dark:text-neutral-100">
        Your wishlist
      </h1>
      {error && <p className="mb-3 text-sm text-red-700 dark:text-red-400">{error}</p>}
      {!products.length ? (
        <p className="text-sm text-neutral-500 dark:text-neutral-400">Your wishlist is empty.</p>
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

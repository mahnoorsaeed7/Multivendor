import React, { useState } from "react";
import { Link } from "react-router-dom";
import { useCart } from "../context/CartContext.jsx";
import { useApp } from "../context/AppContext.jsx";

const fallbackImage = "https://images.unsplash.com/photo-1595187365443-f1b37c7a408a?w=500";

const ProductCard = ({ product, onViewStorefront }) => {
  const { addItem } = useCart();
  const { isWishlisted, toggleWishlist } = useApp();
  const [adding, setAdding] = useState(false);

  if (!product) return null;

  const {
    _id,
    title = "Unnamed Product",
    price = 0,
    inventory = 0,
    category = "Uncategorized",
    image = fallbackImage,
    rating = 0,
    reviewCount = 0,
    seller,
    isAuction = false,
    currentBid = null,
    startingBid = null,
  } = product;

  const sellerId = typeof seller === "object" ? seller?._id : seller;
  const sellerName =
    typeof seller === "object" ? seller?.shopName || seller?.name : "Unknown Vendor";
  const sellerRating = typeof seller === "object" ? Number(seller?.rating || 0) : 0;
  const sellerReviewCount = typeof seller === "object" ? Number(seller?.reviewCount || 0) : 0;

  const outOfStock = inventory <= 0;
  const wishlisted = isWishlisted(_id);

  const handleWishlistClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleWishlist(_id).catch(() => {});
  };

  const handleStorefrontClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (onViewStorefront && sellerId) {
      onViewStorefront(seller);
    }
  };

  const handleAddToCart = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (outOfStock || adding) return;
    try {
      setAdding(true);
      await addItem(_id, 1);
    } catch {
      // Error toast is already surfaced by CartContext
    } finally {
      setAdding(false);
    }
  };

  return (
    <article className="group relative flex flex-col justify-between border border-neutral-200 bg-white p-4 transition-all duration-200 hover:-translate-y-1 hover:border-neutral-400 hover:shadow-sm dark:border-neutral-800 dark:bg-neutral-900 dark:hover:border-neutral-600">
      <div className="relative aspect-square w-full overflow-hidden border border-neutral-100 bg-neutral-50 p-2 dark:border-neutral-800 dark:bg-neutral-950">
        <Link to={`/products/${_id}`} className="flex h-full w-full items-center justify-center">
          <img
            src={image || fallbackImage}
            alt={title}
            loading="lazy"
            onError={(e) => {
              e.currentTarget.src = fallbackImage;
            }}
            className="h-full w-full object-contain transition-transform duration-300 ease-out group-hover:scale-[1.03]"
          />
        </Link>
        <button
          type="button"
          onClick={handleWishlistClick}
          aria-label={wishlisted ? "Remove from wishlist" : "Add to wishlist"}
          className="absolute top-2 right-2 flex h-8 w-8 items-center justify-center rounded-full border border-neutral-200 bg-white/90 text-neutral-800 transition-colors duration-150 hover:bg-neutral-900 hover:text-white dark:border-neutral-700 dark:bg-neutral-900/90 dark:text-neutral-200 dark:hover:bg-white dark:hover:text-neutral-950"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill={wishlisted ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth="2"
            className={`h-4 w-4 ${wishlisted ? "fill-red-500 text-red-500" : ""}`}
          >
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
          </svg>
        </button>
        {outOfStock && (
          <span className="absolute bottom-2 left-2 bg-neutral-900/90 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-white dark:bg-neutral-100/90 dark:text-neutral-950">
            Out of Stock
          </span>
        )}
      </div>

      <div className="mt-4 flex flex-1 flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[10px] font-bold uppercase tracking-widest text-neutral-400 dark:text-neutral-500">
              {category}
            </span>
            {reviewCount > 0 ? (
              <span className="shrink-0 flex items-center gap-0.5 text-[11px] font-semibold text-amber-500">
                ★ {Number(rating).toFixed(1)} ({reviewCount})
              </span>
            ) : (
              <span className="shrink-0 text-[10px] font-medium text-neutral-400 dark:text-neutral-500">
                No reviews yet
              </span>
            )}
          </div>

          <Link to={`/products/${_id}`} className="mt-1 block">
            <h2 className="line-clamp-2 font-serif text-base text-neutral-900 transition-colors group-hover:text-neutral-700 dark:text-neutral-100 dark:group-hover:text-neutral-300">
              {title}
            </h2>
          </Link>

          <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-neutral-500 dark:text-neutral-400">
            <button
              type="button"
              onClick={handleStorefrontClick}
              className="truncate text-left font-medium text-neutral-600 hover:text-neutral-900 hover:underline dark:text-neutral-400 dark:hover:text-neutral-100"
            >
              Sold by <span className="font-semibold">{sellerName}</span>
            </button>
            {sellerReviewCount > 0 && (
              <span className="shrink-0 flex items-center gap-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                ★ {sellerRating.toFixed(1)}
              </span>
            )}
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-neutral-100 pt-3 dark:border-neutral-800">
          <div className="flex flex-col">
            <span className="text-[10px] font-medium uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
              {isAuction ? "Current bid" : "Price"}
            </span>
            <span className="font-sans text-sm font-semibold text-neutral-900 dark:text-neutral-100">
              PKR {Number(isAuction ? (currentBid ?? startingBid ?? price) : price).toLocaleString()}
            </span>
          </div>

          {isAuction ? (
            <Link
              to={`/products/${_id}`}
              className="bg-black px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
            >
              View auction
            </Link>
          ) : (
            <button
              type="button"
              onClick={handleAddToCart}
              disabled={outOfStock || adding}
              className="bg-black px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white transition-all duration-150 hover:bg-neutral-800 disabled:cursor-not-allowed disabled:bg-neutral-200 disabled:text-neutral-500 active:scale-95 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200 dark:disabled:bg-neutral-800 dark:disabled:text-neutral-500"
            >
              {adding ? "Adding..." : "Add to Cart"}
            </button>
          )}
        </div>
      </div>
    </article>
  );
};

export default ProductCard;

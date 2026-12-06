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
    <article className="glass-surface group relative flex flex-col justify-between rounded-2xl p-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-stone-400/40 hover:shadow-md dark:hover:border-white/20">
      <div className="relative aspect-square w-full overflow-hidden rounded-xl border border-stone-900/6 bg-[#F2EFE8]/85 p-3 dark:border-white/8 dark:bg-[#13161C]/80">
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
          className="absolute top-2.5 right-2.5 flex h-8 w-8 items-center justify-center rounded-full border border-stone-900/10 bg-white/80 text-[#3B4250] backdrop-blur-md shadow-xs transition-all duration-150 hover:bg-[#273647] hover:text-white dark:border-white/12 dark:bg-[#1C2029]/85 dark:text-[#D5D2CA] dark:hover:bg-[#E7E4DC] dark:hover:text-[#15181E]"
        >
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill={wishlisted ? "currentColor" : "none"}
            stroke="currentColor"
            strokeWidth="2"
            className={`h-4 w-4 ${wishlisted ? "fill-rose-500 text-rose-500" : ""}`}
          >
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
          </svg>
        </button>
        {outOfStock && (
          <span className="absolute bottom-2.5 left-2.5 rounded-full bg-[#273647]/88 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#F8F7F4] backdrop-blur-sm dark:bg-[#E7E4DC]/90 dark:text-[#15181E]">
            Out of Stock
          </span>
        )}
      </div>

      <div className="mt-4 flex flex-1 flex-col justify-between">
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-[#7C828D] dark:text-[#8B92A0]">
              {category}
            </span>
            {reviewCount > 0 ? (
              <span className="shrink-0 flex items-center gap-0.5 text-[11px] font-semibold text-amber-600 dark:text-amber-400">
                ★ {Number(rating).toFixed(1)} ({reviewCount})
              </span>
            ) : (
              <span className="shrink-0 text-[11px] font-medium text-[#7C828D] dark:text-[#8B92A0]">
                No reviews
              </span>
            )}
          </div>

          <Link to={`/products/${_id}`} className="mt-1.5 block">
            <h2 className="line-clamp-2 font-serif text-base font-semibold leading-snug text-[#1F242D] transition-colors group-hover:text-[#3B5978] dark:text-[#ECEAE3] dark:group-hover:text-[#A6C0D8]">
              {title}
            </h2>
          </Link>

          <div className="mt-1.5 flex items-center justify-between gap-2 text-xs text-[#5B626E] dark:text-[#A4AAB5]">
            <button
              type="button"
              onClick={handleStorefrontClick}
              className="truncate text-left font-medium text-[#4F5663] transition-colors hover:text-[#1F242D] hover:underline dark:text-[#A4AAB5] dark:hover:text-[#ECEAE3]"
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

        <div className="mt-4 flex items-center justify-between gap-2 border-t border-stone-900/8 pt-3.5 dark:border-white/8">
          <div className="flex flex-col">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#7C828D] dark:text-[#8B92A0]">
              {isAuction ? "Current bid" : "Price"}
            </span>
            <span className="font-sans text-sm font-semibold text-[#1F242D] dark:text-[#ECEAE3]">
              PKR {Number(isAuction ? (currentBid ?? startingBid ?? price) : price).toLocaleString()}
            </span>
          </div>

          {isAuction ? (
            <Link
              to={`/products/${_id}`}
              className="ui-btn-primary px-3.5 py-2"
            >
              View auction
            </Link>
          ) : (
            <button
              type="button"
              onClick={handleAddToCart}
              disabled={outOfStock || adding}
              className="ui-btn-primary px-3.5 py-2"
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

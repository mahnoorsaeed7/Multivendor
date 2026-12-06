import React, { useEffect, useState, useCallback } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import {
  getProductById,
  getProductReviews,
  getMyOrders,
  createReview,
  reportReviewApi,
  startConversation,
} from "../api.js";
import { useCart } from "../context/CartContext.jsx";
import { useApp } from "../context/AppContext.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { submitProductBid } from "../store/productsSlice.js";

const fallbackImage = "https://images.unsplash.com/photo-1595187365443-f1b37c7a408a?w=800";

const ProductDetails = () => {
  const { id } = useParams();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { user } = useAuth();
  const { addItem } = useCart();
  const { isFollowing, toggleFollow } = useApp();
  const { showToast } = useToast();

  const [product, setProduct] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [adding, setAdding] = useState(false);
  const [reviews, setReviews] = useState([]);
  const [eligibleOrders, setEligibleOrders] = useState([]);
  const [reviewForm, setReviewForm] = useState({ orderId: "", rating: "5", comment: "" });
  const [reviewMessage, setReviewMessage] = useState("");
  const [bidAmount, setBidAmount] = useState("");
  const [bidMessage, setBidMessage] = useState("");

  useEffect(() => {
    let active = true;
    const loadProduct = async () => {
      try {
        setLoading(true);
        setError(null);
        const [data, reviewData] = await Promise.all([getProductById(id), getProductReviews(id)]);
        if (!active) return;
        setProduct(data);
        setReviews(reviewData);
        const orders = await getMyOrders().catch(() => []);
        if (!active) return;
        setEligibleOrders(
          orders.filter(
            (order) =>
              order.paymentStatus === "paid" &&
              ["delivered", "partially_shipped"].includes(order.orderStatus) &&
              order.items.some(
                (item) => item.product?.toString() === id && item.fulfillmentStatus === "delivered"
              )
          )
        );
      } catch (err) {
        if (active) setError(err.message || "Failed to load product details");
      } finally {
        if (active) setLoading(false);
      }
    };
    loadProduct();
    return () => {
      active = false;
    };
  }, [id]);

  const handleAddToCart = async () => {
    if (!product || adding) return;
    try {
      setAdding(true);
      setError(null);
      await addItem(product._id, quantity);
    } catch (err) {
      setError(err.message || "Failed to add item to cart");
    } finally {
      setAdding(false);
    }
  };

  const handleBidSubmit = async (event) => {
    event.preventDefault();
    try {
      const result = await dispatch(
        submitProductBid({ productId: product._id, amount: Number(bidAmount) })
      ).unwrap();
      setProduct((current) => ({
        ...current,
        currentBid: result.currentBid,
        bidCount: result.bidCount,
      }));
      setBidAmount("");
      setBidMessage("Your bid has been recorded.");
      showToast("Your bid has been recorded.", "success");
    } catch (bidError) {
      const msg =
        typeof bidError === "string"
          ? bidError
          : bidError?.message || "Your bid could not be placed.";
      setBidMessage(msg);
      showToast(msg, "error");
    }
  };

  const handleFollowClick = useCallback(() => {
    if (product?.seller?._id) {
      toggleFollow(product.seller._id);
    }
  }, [product, toggleFollow]);

  const sellerId = typeof product?.seller === "object" ? product.seller?._id : product?.seller;

  const handleMessageSeller = async () => {
    try {
      await startConversation(sellerId, product._id);
      navigate("/messages");
    } catch (err) {
      setError(err.message || "Could not open the seller conversation");
    }
  };

  const handleReviewSubmit = async (event) => {
    event.preventDefault();
    try {
      await createReview({
        productId: product._id,
        ...reviewForm,
        rating: Number(reviewForm.rating),
      });
      setReviewMessage("Review submitted.");
      const [updatedProduct, updatedReviews] = await Promise.all([
        getProductById(product._id),
        getProductReviews(product._id),
      ]);
      setProduct(updatedProduct);
      setReviews(updatedReviews);
      setReviewForm({ orderId: "", rating: "5", comment: "" });
    } catch (err) {
      setReviewMessage(err.message || "Could not submit review");
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="glass-surface rounded-2xl px-8 py-5">
          <p className="font-serif text-base tracking-wide text-[#5B626E] animate-pulse dark:text-[#A4AAB5]">
            Loading Details...
          </p>
        </div>
      </div>
    );
  }

  if (error && !product) {
    return (
      <div className="my-6 rounded-2xl border border-rose-300/80 bg-rose-50/80 p-6 text-center backdrop-blur-md dark:border-rose-800/60 dark:bg-rose-950/50">
        <h3 className="font-serif text-lg font-semibold text-rose-900 dark:text-rose-100">
          Error Loading Product
        </h3>
        <p className="mt-2 text-sm text-rose-700 dark:text-rose-300">{error}</p>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="glass-surface rounded-2xl py-16 text-center">
        <h3 className="ui-section-title">
          Product Not Found
        </h3>
        <Link
          to="/products"
          className="ui-btn-secondary mt-5"
        >
          Back to Marketplace
        </Link>
      </div>
    );
  }

  const {
    title = "Unnamed Product",
    description = "No description available.",
    price = 0,
    inventory = 0,
    category = "Uncategorized",
    image = fallbackImage,
    rating = 0,
    reviewCount = 0,
    seller,
  } = product;

  const outOfStock = inventory <= 0;
  const sellerName =
    typeof seller === "object" ? seller?.shopName || seller?.name : "Unknown Vendor";
  const sellerRating = typeof seller === "object" ? Number(seller?.rating || 0) : 0;
  const sellerReviewCount = typeof seller === "object" ? Number(seller?.reviewCount || 0) : 0;
  const sellerBio = typeof seller === "object" ? seller?.biography : "";
  const sellerOrigin = typeof seller === "object" ? seller?.origin : "";

  const currentUserId = user?._id || user?.id || null;
  const isOwnListing = Boolean(currentUserId && sellerId && String(currentUserId) === String(sellerId));
  const following = sellerId ? isFollowing(sellerId) : false;

  return (
    <main className="mx-auto max-w-6xl px-2 py-4 font-sans sm:px-4 sm:py-6">
      <Link
        to="/products"
        className="ui-btn-secondary mb-7 px-3.5 py-1.5 text-[11px]"
      >
        ← Back to Marketplace
      </Link>

      <div className="grid gap-10 md:grid-cols-2">
        <div className="glass-surface relative flex aspect-square items-center justify-center overflow-hidden rounded-2xl bg-[#F2EFE8]/85 p-6 dark:bg-[#13161C]/80">
          <img
            src={image || fallbackImage}
            alt={title}
            onError={(e) => {
              e.currentTarget.src = fallbackImage;
            }}
            className="h-full w-full object-contain transition-transform duration-300 hover:scale-[1.02]"
          />
          {outOfStock && (
            <span className="absolute bottom-4 left-4 rounded-full bg-[#273647]/90 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-[#F8F7F4] backdrop-blur-sm dark:bg-[#E7E4DC]/90 dark:text-[#15181E]">
              Out of Stock
            </span>
          )}
        </div>

        <div className="flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="ui-eyebrow rounded-full bg-stone-900/5 px-3 py-1 dark:bg-white/8">
                {category}
              </span>
              {reviewCount > 0 ? (
                <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                  ★ {Number(rating).toFixed(1)} ({reviewCount} review{reviewCount !== 1 ? "s" : ""})
                </span>
              ) : (
                <span className="text-xs text-[#7C828D] dark:text-[#8B92A0]">
                  No reviews yet
                </span>
              )}
            </div>

            <h1 className="ui-page-title mt-3">
              {title}
            </h1>

            <div className="mt-5 flex items-baseline justify-between border-y border-stone-900/8 py-4 dark:border-white/8">
              <div>
                <span className="ui-eyebrow">
                  Price
                </span>
                <p className="mt-1 font-sans text-2xl font-semibold text-[#1F242D] dark:text-[#ECEAE3]">
                  PKR {price.toLocaleString()}
                </p>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  outOfStock
                    ? "bg-rose-50/85 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300"
                    : "bg-emerald-50/85 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                }`}
              >
                {outOfStock ? "Out of stock" : `${inventory} items available`}
              </span>
            </div>

            <p className="mt-5 font-sans text-sm leading-relaxed text-[#4F5663] dark:text-[#B8BDC7]">
              {description}
            </p>
          </div>

          {product.isAuction ? (
            <form
              onSubmit={handleBidSubmit}
              className="mt-7 border-b border-stone-900/8 pb-7 dark:border-white/8"
            >
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <span className="text-xs text-[#5B626E] dark:text-[#A4AAB5]">
                    Current bid · {product.bidCount || 0} bids
                  </span>
                  <p className="font-serif text-xl font-semibold text-[#1F242D] dark:text-[#ECEAE3]">
                    PKR {Number(product.currentBid ?? product.startingBid ?? price).toLocaleString()}
                  </p>
                </div>
                <span className="text-xs text-[#5B626E] dark:text-[#A4AAB5]">
                  Auction ends{" "}
                  {product.auctionEndTime
                    ? new Date(product.auctionEndTime).toLocaleString()
                    : "—"}
                </span>
              </div>
              <div className="mt-4 flex gap-2.5">
                <input
                  className="ui-input min-w-0 flex-1"
                  type="number"
                  min={Number(product.currentBid ?? product.startingBid ?? price) + 1}
                  step="1"
                  value={bidAmount}
                  onChange={(event) => setBidAmount(event.target.value)}
                  placeholder={`Minimum PKR ${Number(product.currentBid ?? product.startingBid ?? price) + 1}`}
                  required
                />
                <button
                  type="submit"
                  className="ui-btn-primary px-5"
                >
                  Place bid
                </button>
              </div>
              {bidMessage && (
                <p className="mt-2.5 text-sm text-[#4F5663] dark:text-[#B8BDC7]">{bidMessage}</p>
              )}
            </form>
          ) : (
            !outOfStock && (
              <div className="mt-7 border-b border-stone-900/8 pb-7 dark:border-white/8">
                <div className="flex items-end gap-4">
                  <div className="w-24">
                    <label
                      htmlFor="quantity-input"
                      className="ui-eyebrow mb-1.5 block"
                    >
                      Quantity
                    </label>
                    <input
                      id="quantity-input"
                      type="number"
                      min="1"
                      max={inventory}
                      value={quantity}
                      onChange={(e) => {
                        const val = Math.max(1, Math.min(inventory, Number(e.target.value) || 1));
                        setQuantity(val);
                      }}
                      className="ui-input w-full text-center"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddToCart}
                    disabled={adding}
                    className="ui-btn-primary flex-1 py-3 tracking-widest"
                  >
                    {adding ? "Adding..." : "Add to Cart"}
                  </button>
                </div>
                {error && (
                  <p className="mt-2.5 text-xs font-medium text-rose-700 dark:text-rose-400">
                    {error}
                  </p>
                )}
              </div>
            )
          )}

          {sellerId && (
            <div className="glass-surface mt-7 flex flex-col justify-between rounded-2xl p-5 sm:p-6">
              <div>
                <span className="ui-eyebrow">
                  Vendor Profile
                </span>
                <div className="mt-3 flex items-start justify-between">
                  <div>
                    <h3 className="font-serif text-lg font-semibold text-[#1F242D] dark:text-[#ECEAE3]">
                      {sellerName}
                    </h3>
                    {sellerOrigin && (
                      <p className="mt-0.5 text-xs text-[#5B626E] dark:text-[#A4AAB5]">
                        Located in {sellerOrigin}
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    {sellerReviewCount > 0 ? (
                      <>
                        <span className="font-semibold text-amber-600 dark:text-amber-400">
                          ★ {sellerRating.toFixed(1)}
                        </span>
                        <p className="mt-0.5 text-[11px] text-[#7C828D] dark:text-[#8B92A0]">
                          {sellerReviewCount} Seller Reviews
                        </p>
                      </>
                    ) : (
                      <p className="text-[11px] text-[#7C828D] dark:text-[#8B92A0]">
                        No seller reviews yet
                      </p>
                    )}
                  </div>
                </div>
                {sellerBio && (
                  <p className="mt-3 text-xs italic leading-relaxed text-[#4F5663] dark:text-[#B8BDC7]">
                    &ldquo;{sellerBio}&rdquo;
                  </p>
                )}
              </div>

              <div className="mt-5 flex flex-wrap justify-end gap-2">
                {isOwnListing ? (
                  <span className="glass-subtle rounded-xl px-4 py-1.5 text-xs font-semibold uppercase tracking-wider text-[#5B626E] dark:text-[#A4AAB5]">
                    Your Listing
                  </span>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleFollowClick}
                      className={following ? "ui-btn-secondary" : "ui-btn-primary"}
                    >
                      {following ? "Following Vendor" : "Follow Vendor"}
                    </button>
                    <button
                      type="button"
                      onClick={handleMessageSeller}
                      className="ui-btn-secondary"
                    >
                      Message Seller
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <section className="mt-12 grid gap-8 border-t border-stone-900/8 pt-8 md:grid-cols-2 dark:border-white/8">
        <div className="glass-surface rounded-2xl p-6">
          <h2 className="ui-section-title">
            Customer reviews
          </h2>
          {reviews.length === 0 && (
            <p className="mt-3 text-sm text-[#5B626E] dark:text-[#A4AAB5]">No reviews yet.</p>
          )}
          <div className="mt-4 space-y-3.5">
            {reviews.map((review) => (
              <article
                key={review._id}
                className="glass-subtle rounded-xl p-4"
              >
                <div className="flex justify-between gap-2">
                  <b className="text-sm font-semibold text-[#1F242D] dark:text-[#ECEAE3]">
                    {review.buyer?.name || "Customer"}
                  </b>
                  <div className="flex items-center gap-3">
                    <span className="text-amber-600 dark:text-amber-400">
                      {"★".repeat(review.rating)}
                    </span>
                    {user && !review.reported && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await reportReviewApi(review._id, "Reported by user");
                            showToast("Review reported for moderation.", "info");
                          } catch (err) {
                            showToast(err?.message || "Could not report review", "error");
                          }
                        }}
                        className="text-[11px] underline text-[#7C828D] hover:text-rose-600 dark:text-[#8B92A0] dark:hover:text-rose-400"
                      >
                        Report
                      </button>
                    )}
                  </div>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-[#4F5663] dark:text-[#B8BDC7]">
                  {review.comment}
                </p>
              </article>
            ))}
          </div>
        </div>

        <div className="glass-surface rounded-2xl p-6">
          <h2 className="ui-section-title">
            Write a review
          </h2>
          {eligibleOrders.length === 0 ? (
            <p className="mt-3 text-sm leading-relaxed text-[#5B626E] dark:text-[#A4AAB5]">
              Reviews are available after a paid order containing this product has been delivered.
            </p>
          ) : (
            <form onSubmit={handleReviewSubmit} className="mt-4 space-y-3">
              <select
                className="ui-input w-full"
                value={reviewForm.orderId}
                onChange={(e) => setReviewForm({ ...reviewForm, orderId: e.target.value })}
                required
              >
                <option value="">Choose delivered order</option>
                {eligibleOrders.map((order) => (
                  <option key={order._id} value={order._id}>
                    Order #{order._id.slice(-8)}
                  </option>
                ))}
              </select>
              <select
                className="ui-input w-full"
                value={reviewForm.rating}
                onChange={(e) => setReviewForm({ ...reviewForm, rating: e.target.value })}
              >
                <option value="5">5 stars</option>
                <option value="4">4 stars</option>
                <option value="3">3 stars</option>
                <option value="2">2 stars</option>
                <option value="1">1 star</option>
              </select>
              <textarea
                className="ui-input w-full"
                rows="4"
                placeholder="Share your experience"
                value={reviewForm.comment}
                onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
                required
              />
              <button
                type="submit"
                className="ui-btn-primary px-5 py-2.5"
              >
                Submit review
              </button>
            </form>
          )}
          {reviewMessage && (
            <p className="mt-3 text-sm text-[#4F5663] dark:text-[#B8BDC7]">{reviewMessage}</p>
          )}
        </div>
      </section>
    </main>
  );
};

export default ProductDetails;

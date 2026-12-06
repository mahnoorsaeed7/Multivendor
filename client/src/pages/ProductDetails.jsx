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
        <p className="font-serif text-lg tracking-wide text-neutral-500 animate-pulse dark:text-neutral-400">
          Loading Details...
        </p>
      </div>
    );
  }

  if (error && !product) {
    return (
      <div className="my-6 border border-red-200 bg-red-50 p-6 text-center dark:border-red-800 dark:bg-red-950/60">
        <h3 className="font-serif text-lg font-semibold text-red-900 dark:text-red-100">
          Error Loading Product
        </h3>
        <p className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p>
      </div>
    );
  }

  if (!product) {
    return (
      <div className="border border-neutral-200 bg-white py-16 text-center dark:border-neutral-800 dark:bg-neutral-900">
        <h3 className="font-serif text-2xl text-neutral-900 dark:text-neutral-100">
          Product Not Found
        </h3>
        <Link
          to="/products"
          className="mt-4 inline-block font-sans text-sm text-neutral-700 underline hover:text-black dark:text-neutral-300 dark:hover:text-white"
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
    <main className="mx-auto max-w-6xl px-4 py-8 font-sans">
      <Link
        to="/products"
        className="mb-8 inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-neutral-400 transition-colors hover:text-black dark:text-neutral-500 dark:hover:text-white"
      >
        ← Back to Marketplace
      </Link>

      <div className="grid gap-12 md:grid-cols-2">
        <div className="relative flex aspect-square items-center justify-center overflow-hidden border border-neutral-200 bg-neutral-50 p-4 dark:border-neutral-800 dark:bg-neutral-900">
          <img
            src={image || fallbackImage}
            alt={title}
            onError={(e) => {
              e.currentTarget.src = fallbackImage;
            }}
            className="h-full w-full object-contain transition-transform duration-300 hover:scale-[1.02]"
          />
          {outOfStock && (
            <span className="absolute bottom-4 left-4 bg-neutral-900 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-white dark:bg-white dark:text-neutral-950">
              Out of Stock
            </span>
          )}
        </div>

        <div className="flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-widest text-neutral-400 dark:text-neutral-500">
                {category}
              </span>
              {reviewCount > 0 ? (
                <span className="text-xs font-semibold text-amber-600 dark:text-amber-400">
                  ★ {Number(rating).toFixed(1)} ({reviewCount} review{reviewCount !== 1 ? "s" : ""})
                </span>
              ) : (
                <span className="text-xs text-neutral-500 dark:text-neutral-400">
                  No reviews yet
                </span>
              )}
            </div>

            <h1 className="mt-2 font-serif text-4xl tracking-tight text-neutral-900 dark:text-neutral-100">
              {title}
            </h1>

            <div className="mt-4 flex items-baseline justify-between border-y border-neutral-200 py-4 dark:border-neutral-800">
              <div>
                <span className="text-xs font-medium text-neutral-400 dark:text-neutral-500">
                  Price
                </span>
                <p className="mt-1 font-sans text-3xl font-bold text-neutral-900 dark:text-neutral-100">
                  PKR {price.toLocaleString()}
                </p>
              </div>
              <span
                className={`px-2 py-1 text-xs font-bold uppercase ${
                  outOfStock
                    ? "bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300"
                    : "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                }`}
              >
                {outOfStock ? "Out of stock" : `${inventory} items available`}
              </span>
            </div>

            <p className="mt-6 font-sans text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
              {description}
            </p>
          </div>

          {product.isAuction ? (
            <form
              onSubmit={handleBidSubmit}
              className="mt-8 border-b border-neutral-200 pb-8 dark:border-neutral-800"
            >
              <div className="flex flex-wrap items-end justify-between gap-3">
                <div>
                  <span className="text-xs text-neutral-500 dark:text-neutral-400">
                    Current bid · {product.bidCount || 0} bids
                  </span>
                  <p className="font-serif text-2xl text-neutral-900 dark:text-neutral-100">
                    PKR {Number(product.currentBid ?? product.startingBid ?? price).toLocaleString()}
                  </p>
                </div>
                <span className="text-xs text-neutral-500 dark:text-neutral-400">
                  Auction ends{" "}
                  {product.auctionEndTime
                    ? new Date(product.auctionEndTime).toLocaleString()
                    : "—"}
                </span>
              </div>
              <div className="mt-4 flex gap-2">
                <input
                  className="min-w-0 flex-1 border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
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
                  className="bg-black px-5 py-2 text-xs font-bold uppercase text-white dark:bg-white dark:text-neutral-950"
                >
                  Place bid
                </button>
              </div>
              {bidMessage && (
                <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-300">{bidMessage}</p>
              )}
            </form>
          ) : (
            !outOfStock && (
              <div className="mt-8 border-b border-neutral-200 pb-8 dark:border-neutral-800">
                <div className="flex items-center gap-4">
                  <div className="w-24">
                    <label
                      htmlFor="quantity-input"
                      className="mb-1 block text-[10px] font-bold uppercase tracking-wider text-neutral-400 dark:text-neutral-500"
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
                      className="w-full border border-neutral-300 bg-white p-2 text-center text-sm text-neutral-900 focus:border-black focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleAddToCart}
                    disabled={adding}
                    className="mt-4 flex-1 bg-black py-3.5 font-sans text-xs font-bold uppercase tracking-widest text-white transition-colors hover:bg-neutral-800 disabled:opacity-50 active:scale-[0.98] dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
                  >
                    {adding ? "Adding..." : "Add to Cart"}
                  </button>
                </div>
                {error && (
                  <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-400">
                    {error}
                  </p>
                )}
              </div>
            )
          )}

          {sellerId && (
            <div className="mt-8 flex flex-col justify-between border border-neutral-200 bg-neutral-50 p-6 dark:border-neutral-800 dark:bg-neutral-900">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-widest text-neutral-400 dark:text-neutral-500">
                  Vendor Profile
                </span>
                <div className="mt-3 flex items-start justify-between">
                  <div>
                    <h3 className="font-serif text-lg font-bold text-neutral-900 dark:text-neutral-100">
                      {sellerName}
                    </h3>
                    {sellerOrigin && (
                      <p className="mt-0.5 text-xs text-neutral-500 dark:text-neutral-400">
                        Located in {sellerOrigin}
                      </p>
                    )}
                  </div>
                  <div className="text-right">
                    {sellerReviewCount > 0 ? (
                      <>
                        <span className="font-bold text-amber-600 dark:text-amber-400">
                          ★ {sellerRating.toFixed(1)}
                        </span>
                        <p className="mt-0.5 text-[10px] text-neutral-400 dark:text-neutral-500">
                          {sellerReviewCount} Seller Reviews
                        </p>
                      </>
                    ) : (
                      <p className="text-[11px] text-neutral-400 dark:text-neutral-500">
                        No seller reviews yet
                      </p>
                    )}
                  </div>
                </div>
                {sellerBio && (
                  <p className="mt-3 text-xs italic leading-relaxed text-neutral-600 dark:text-neutral-300">
                    &ldquo;{sellerBio}&rdquo;
                  </p>
                )}
              </div>

              <div className="mt-5 text-right">
                {isOwnListing ? (
                  <span className="inline-block border border-neutral-300 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-neutral-500 dark:border-neutral-700 dark:text-neutral-400">
                    Your Listing
                  </span>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={handleFollowClick}
                      className={`border px-4 py-1.5 text-xs font-bold uppercase tracking-wider transition-colors ${
                        following
                          ? "border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
                          : "border-black bg-black text-white hover:bg-neutral-800 dark:border-white dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
                      }`}
                    >
                      {following ? "Following Vendor" : "Follow Vendor"}
                    </button>
                    <button
                      type="button"
                      onClick={handleMessageSeller}
                      className="ml-2 border border-neutral-300 px-4 py-1.5 text-xs font-bold uppercase tracking-wider text-neutral-800 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-200 dark:hover:bg-neutral-800"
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

      <section className="mt-12 grid gap-8 border-t border-neutral-200 pt-8 md:grid-cols-2 dark:border-neutral-800">
        <div>
          <h2 className="font-serif text-2xl text-neutral-900 dark:text-neutral-100">
            Customer reviews
          </h2>
          {reviews.length === 0 && (
            <p className="mt-3 text-sm text-neutral-500 dark:text-neutral-400">No reviews yet.</p>
          )}
          <div className="mt-4 space-y-4">
            {reviews.map((review) => (
              <article
                key={review._id}
                className="border-b border-neutral-200 pb-3 dark:border-neutral-800"
              >
                <div className="flex justify-between gap-2">
                  <b className="text-sm text-neutral-900 dark:text-neutral-100">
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
                        className="text-[11px] underline text-neutral-400 hover:text-red-600 dark:text-neutral-500 dark:hover:text-red-400"
                      >
                        Report
                      </button>
                    )}
                  </div>
                </div>
                <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-300">
                  {review.comment}
                </p>
              </article>
            ))}
          </div>
        </div>

        <div>
          <h2 className="font-serif text-2xl text-neutral-900 dark:text-neutral-100">
            Write a review
          </h2>
          {eligibleOrders.length === 0 ? (
            <p className="mt-3 text-sm text-neutral-500 dark:text-neutral-400">
              Reviews are available after a paid order containing this product has been delivered.
            </p>
          ) : (
            <form onSubmit={handleReviewSubmit} className="mt-4 space-y-3">
              <select
                className="w-full border border-neutral-300 bg-white p-2 text-sm text-neutral-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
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
                className="w-full border border-neutral-300 bg-white p-2 text-sm text-neutral-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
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
                className="w-full border border-neutral-300 bg-white p-2 text-sm text-neutral-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                rows="4"
                placeholder="Share your experience"
                value={reviewForm.comment}
                onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
                required
              />
              <button
                type="submit"
                className="bg-black px-5 py-3 text-xs font-bold uppercase text-white dark:bg-white dark:text-neutral-950"
              >
                Submit review
              </button>
            </form>
          )}
          {reviewMessage && (
            <p className="mt-3 text-sm text-neutral-600 dark:text-neutral-300">{reviewMessage}</p>
          )}
        </div>
      </section>
    </main>
  );
};

export default ProductDetails;

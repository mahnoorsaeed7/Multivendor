import React, { useEffect, useState, useMemo, useCallback } from "react";
import { useDispatch, useSelector } from "react-redux";
import ProductCard from "../components/ProductCard.jsx";
import { useApp } from "../context/AppContext.jsx";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import {
  fetchCatalogue,
  selectCatalogueError,
  selectCatalogueEvents,
  selectCatalogueItems,
  selectCatalogueStatus,
  submitProductBid,
} from "../store/productsSlice.js";

const fallbackAvatar = "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop";
const fallbackImage = "https://images.unsplash.com/photo-1595187365443-f1b37c7a408a?w=500";

const Products = () => {
  const dispatch = useDispatch();
  const { user } = useAuth();
  const { isFollowing, toggleFollow } = useApp();
  const { showToast } = useToast();

  const products = useSelector(selectCatalogueItems);
  const events = useSelector(selectCatalogueEvents);
  const catalogueStatus = useSelector(selectCatalogueStatus);
  const error = useSelector(selectCatalogueError);

  const loading = catalogueStatus === "idle" || (catalogueStatus === "loading" && products.length === 0);
  const currentUserId = user?._id || user?.id || null;

  const [activeTab, setActiveTab] = useState("all");
  const [search, setSearch] = useState("");
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [priceSlider, setPriceSlider] = useState(null);
  const [minRating, setMinRating] = useState(0);
  const [selectedCategories, setSelectedCategories] = useState(new Set());
  const [selectedVendors, setSelectedVendors] = useState(new Set());
  const [storefrontVendor, setStorefrontVendor] = useState(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [bidInputs, setBidInputs] = useState({});
  const [timeRemaining, setTimeRemaining] = useState({});

  useEffect(() => {
    if (catalogueStatus === "idle") {
      dispatch(fetchCatalogue());
    }
  }, [catalogueStatus, dispatch]);

  useEffect(() => {
    const updateCountdowns = () => {
      const remaining = {};
      products.forEach((p) => {
        if (p.isAuction && p.auctionEndTime) {
          const diff = new Date(p.auctionEndTime).getTime() - Date.now();
          if (diff <= 0) {
            remaining[p._id] = "Expired";
          } else {
            const hours = Math.floor(diff / (1000 * 60 * 60));
            const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
            const seconds = Math.floor((diff % (1000 * 60)) / 1000);
            remaining[p._id] = `${hours}h ${minutes}m ${seconds}s`;
          }
        }
      });
      setTimeRemaining(remaining);
    };

    updateCountdowns();
    const interval = setInterval(updateCountdowns, 1000);
    return () => clearInterval(interval);
  }, [products]);

  const catalogMaxPrice = useMemo(() => {
    const prices = products
      .filter((p) => !p.isAuction)
      .map((p) => Number(p.price || 0))
      .filter((price) => Number.isFinite(price) && price > 0);
    if (!prices.length) return 1000;
    const highest = Math.max(...prices);
    return Math.max(500, Math.ceil(highest / 100) * 100);
  }, [products]);

  const effectiveSliderValue =
    priceSlider === null ? catalogMaxPrice : Math.min(priceSlider, catalogMaxPrice);

  // Case-insensitive category grouping keyed by categoryKey
  const categoriesList = useMemo(() => {
    const map = new Map();
    products.forEach((p) => {
      const rawLabel = String(p.category || "").trim().replace(/\s+/g, " ");
      if (!rawLabel) return;
      const key = (p.categoryKey || rawLabel.toLowerCase()).trim();
      if (!map.has(key)) {
        map.set(key, { key, label: rawLabel });
      }
    });
    return Array.from(map.values()).sort((a, b) => a.label.localeCompare(b.label));
  }, [products]);

  const vendorsList = useMemo(() => {
    const sellerMap = {};
    products.forEach((p) => {
      if (p.seller && typeof p.seller === "object") {
        sellerMap[p.seller._id] = p.seller;
      }
    });
    return Object.values(sellerMap);
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter((product) => {
      if (product.isAuction) return false;

      const query = search.toLowerCase().trim();
      if (query) {
        const titleMatch = product.title?.toLowerCase().includes(query);
        const descMatch = product.description?.toLowerCase().includes(query);
        const vendorName =
          typeof product.seller === "object"
            ? product.seller.shopName || product.seller.name || ""
            : "";
        const vendorMatch = vendorName.toLowerCase().includes(query);
        if (!titleMatch && !descMatch && !vendorMatch) {
          return false;
        }
      }

      const minVal = parseFloat(minPrice);
      if (!isNaN(minVal) && product.price < minVal) {
        return false;
      }

      const maxVal = parseFloat(maxPrice);
      if (!isNaN(maxVal) && product.price > maxVal) {
        return false;
      }

      if (priceSlider !== null && product.price > priceSlider) {
        return false;
      }

      if (minRating > 0) {
        const reviewCount = typeof product.seller === "object" ? Number(product.seller.reviewCount || 0) : 0;
        const ratingVal = typeof product.seller === "object" ? Number(product.seller.rating || 0) : 0;
        if (reviewCount === 0 || ratingVal < minRating) {
          return false;
        }
      }

      const productCategoryKey = (
        product.categoryKey ||
        String(product.category || "").trim().replace(/\s+/g, " ").toLowerCase()
      );
      if (selectedCategories.size > 0 && !selectedCategories.has(productCategoryKey)) {
        return false;
      }

      const sellerId = typeof product.seller === "object" ? product.seller._id : product.seller;
      if (selectedVendors.size > 0 && !selectedVendors.has(sellerId)) {
        return false;
      }

      return true;
    });
  }, [products, search, minPrice, maxPrice, priceSlider, minRating, selectedCategories, selectedVendors]);

  const auctionProducts = useMemo(() => {
    return products.filter((product) => {
      if (!product.isAuction) return false;
      const query = search.toLowerCase().trim();
      if (query) {
        const titleMatch = product.title?.toLowerCase().includes(query);
        const descMatch = product.description?.toLowerCase().includes(query);
        if (!titleMatch && !descMatch) {
          return false;
        }
      }
      return true;
    });
  }, [products, search]);

  const handleCategoryToggle = useCallback((categoryKey) => {
    setSelectedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(categoryKey)) next.delete(categoryKey);
      else next.add(categoryKey);
      return next;
    });
  }, []);

  const handleVendorToggle = useCallback((vendorId) => {
    setSelectedVendors((prev) => {
      const next = new Set(prev);
      if (next.has(vendorId)) next.delete(vendorId);
      else next.add(vendorId);
      return next;
    });
  }, []);

  const handleClearSingleFilter = useCallback((type, value) => {
    if (type === "search") setSearch("");
    else if (type === "minPrice") setMinPrice("");
    else if (type === "maxPrice") setMaxPrice("");
    else if (type === "priceSlider") setPriceSlider(null);
    else if (type === "rating") setMinRating(0);
    else if (type === "category") {
      setSelectedCategories((prev) => {
        const next = new Set(prev);
        next.delete(value);
        return next;
      });
    } else if (type === "vendor") {
      setSelectedVendors((prev) => {
        const next = new Set(prev);
        next.delete(value);
        return next;
      });
    }
  }, []);

  const handleClearAllFilters = useCallback(() => {
    setSearch("");
    setMinPrice("");
    setMaxPrice("");
    setPriceSlider(null);
    setMinRating(0);
    setSelectedCategories(new Set());
    setSelectedVendors(new Set());
  }, []);

  const handleVendorFollow = useCallback(
    (vendorId) => {
      toggleFollow(vendorId);
    },
    [toggleFollow]
  );

  const handlePlaceBid = async (productId) => {
    const amount = Number(bidInputs[productId]);
    if (!Number.isFinite(amount) || amount <= 0) {
      showToast("Enter a valid bid amount.", "error");
      return;
    }
    try {
      await dispatch(submitProductBid({ productId, amount })).unwrap();
      setBidInputs((previous) => ({ ...previous, [productId]: "" }));
      showToast("Your bid was recorded.", "success");
    } catch (bidErr) {
      showToast(typeof bidErr === "string" ? bidErr : bidErr?.message || "Bid could not be placed.", "error");
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="glass-surface rounded-2xl px-8 py-5">
          <p className="font-serif text-base tracking-wide text-[#5B626E] animate-pulse dark:text-[#A4AAB5]">
            Loading Marketplace...
          </p>
        </div>
      </div>
    );
  }

  if (error && products.length === 0) {
    return (
      <div className="my-6 rounded-2xl border border-rose-300/80 bg-rose-50/80 p-6 text-center backdrop-blur-md dark:border-rose-800/60 dark:bg-rose-950/50">
        <h3 className="font-serif text-lg font-semibold text-rose-900 dark:text-rose-100">
          Error Loading Products
        </h3>
        <p className="mt-2 text-sm text-rose-700 dark:text-rose-300">{error}</p>
        <button
          type="button"
          onClick={() => dispatch(fetchCatalogue({ force: true }))}
          className="ui-btn-primary mt-4"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <section className="relative mt-2 font-sans">
      {events.length > 0 && (
        <div className="glass-surface mb-7 rounded-2xl p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <h2 className="ui-section-title">
              Live seller events
            </h2>
            <span className="ui-eyebrow rounded-full bg-[#273647]/8 px-3 py-1 dark:bg-white/8">
              Limited-time offers
            </span>
          </div>
          <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((event) => (
              <article
                key={event._id}
                className="glass-subtle rounded-xl p-4"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280] dark:text-[#9CA3AF]">
                  {event.seller?.shopName || event.seller?.name} · {event.discountPercent}% promotion
                </p>
                <h3 className="mt-1 font-serif text-base font-semibold text-[#1F242D] dark:text-[#ECEAE3]">
                  {event.title}
                </h3>
                <p className="mt-1 text-xs text-[#5B626E] dark:text-[#A4AAB5]">
                  {event.product?.title}
                </p>
                <p className="mt-1.5 text-xs text-[#7C828D] dark:text-[#8B92A0]">
                  Ends {new Date(event.endAt).toLocaleString()}
                </p>
              </article>
            ))}
          </div>
        </div>
      )}

      <div className="glass-surface rounded-2xl px-3 py-2 sm:px-4">
        <nav className="flex flex-wrap gap-2" aria-label="Marketplace Tabs">
          {["all", "vendors", "auctions"].map((tab) => {
            const label =
              tab === "all"
                ? "All Products"
                : tab === "vendors"
                ? "Top Rated Vendors"
                : "Live Auctions";
            const active = activeTab === tab;
            return (
              <button
                key={tab}
                id={`tab-btn-${tab}`}
                type="button"
                onClick={() => setActiveTab(tab)}
                className={`rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold tracking-wide transition-all duration-150 ${
                  active
                    ? "bg-[#273647] text-[#F8F7F4] shadow-xs dark:bg-[#E7E4DC] dark:text-[#15181E]"
                    : "text-[#5B626E] hover:bg-stone-900/5 hover:text-[#1F242D] dark:text-[#A4AAB5] dark:hover:bg-white/8 dark:hover:text-[#ECEAE3]"
                }`}
              >
                {label}
              </button>
            );
          })}
        </nav>
      </div>

      <div
        className={
          activeTab !== "vendors"
            ? "mt-7 grid gap-7 lg:grid-cols-[260px_1fr]"
            : "mt-7"
        }
      >
        {activeTab !== "vendors" && (
          <aside
            className={`lg:block ${
              isSidebarOpen
                ? "glass-modal fixed inset-0 z-40 block overflow-y-auto p-6"
                : "hidden"
            } lg:glass-surface lg:relative lg:inset-auto lg:z-auto lg:h-fit lg:rounded-2xl lg:p-5`}
          >
            <div className="mb-6 flex items-center justify-between lg:hidden">
              <h2 className="ui-section-title">
                Filters
              </h2>
              <button
                type="button"
                onClick={() => setIsSidebarOpen(false)}
                className="ui-btn-secondary px-3 py-1.5"
              >
                Close
              </button>
            </div>

            <div className="mb-5">
              <label
                htmlFor="search-input"
                className="ui-eyebrow mb-2 block"
              >
                Search
              </label>
              <input
                id="search-input"
                type="text"
                placeholder="Product, vendor..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="ui-input w-full"
              />
            </div>

            <div className="mb-5">
              <span className="ui-eyebrow mb-2 block">
                Price (PKR)
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  placeholder="Min"
                  value={minPrice}
                  onChange={(e) => setMinPrice(e.target.value)}
                  className="ui-input w-full text-center"
                />
                <span className="text-[#9CA3AF] dark:text-[#6B7280]">—</span>
                <input
                  type="number"
                  placeholder="Max"
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  className="ui-input w-full text-center"
                />
              </div>

              <div className="mt-4">
                <div className="mb-1.5 flex justify-between text-xs text-[#5B626E] dark:text-[#A4AAB5]">
                  <span>Max Slider:</span>
                  <span className="font-semibold text-[#1F242D] dark:text-[#ECEAE3]">
                    {priceSlider === null
                      ? `All (up to PKR ${catalogMaxPrice.toLocaleString()})`
                      : `PKR ${effectiveSliderValue.toLocaleString()}`}
                  </span>
                </div>
                <input
                  type="range"
                  aria-label="Maximum price slider"
                  min={0}
                  max={catalogMaxPrice}
                  step={Math.max(1, Math.round(catalogMaxPrice / 100))}
                  value={effectiveSliderValue}
                  onChange={(e) => {
                    const nextVal = Number(e.target.value);
                    setPriceSlider(nextVal >= catalogMaxPrice ? null : nextVal);
                  }}
                  className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-stone-300/80 accent-[#273647] dark:bg-white/15 dark:accent-[#E7E4DC]"
                />
              </div>
            </div>

            <div className="mb-5">
              <span className="ui-eyebrow mb-2 block">
                Vendor Rating
              </span>
              <div className="flex flex-col gap-1.5">
                {[4, 3, 2].map((stars) => (
                  <button
                    key={stars}
                    type="button"
                    onClick={() => setMinRating(stars === minRating ? 0 : stars)}
                    className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs transition-all duration-150 ${
                      minRating === stars
                        ? "border-[#273647] bg-[#273647] font-semibold text-[#F8F7F4] dark:border-[#E7E4DC] dark:bg-[#E7E4DC] dark:text-[#15181E]"
                        : "border-stone-900/10 bg-white/50 text-[#4F5663] hover:border-stone-900/25 hover:bg-white/80 dark:border-white/10 dark:bg-white/5 dark:text-[#D5D2CA] dark:hover:border-white/25"
                    }`}
                  >
                    <span>★ {stars}.0+ Stars</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="mb-5">
              <span className="ui-eyebrow mb-2 block">
                Category
              </span>
              <div className="flex flex-col gap-2">
                {categoriesList.map((cat) => {
                  const isChecked = selectedCategories.has(cat.key);
                  return (
                    <label
                      key={cat.key}
                      className="flex cursor-pointer items-center gap-2.5 text-sm text-[#4F5663] hover:text-[#1F242D] dark:text-[#A4AAB5] dark:hover:text-[#ECEAE3]"
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handleCategoryToggle(cat.key)}
                        className="h-4 w-4 cursor-pointer rounded border-stone-300 accent-[#273647] dark:border-white/20 dark:bg-[#12151B] dark:accent-[#E7E4DC]"
                      />
                      <span>{cat.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="mb-6">
              <span className="ui-eyebrow mb-2 block">
                Vendors
              </span>
              <div className="flex flex-col gap-2">
                {vendorsList.map((vendor) => {
                  const isChecked = selectedVendors.has(vendor._id);
                  return (
                    <label
                      key={vendor._id}
                      className="flex cursor-pointer items-center gap-2.5 text-sm text-[#4F5663] hover:text-[#1F242D] dark:text-[#A4AAB5] dark:hover:text-[#ECEAE3]"
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handleVendorToggle(vendor._id)}
                        className="h-4 w-4 cursor-pointer rounded border-stone-300 accent-[#273647] dark:border-white/20 dark:bg-[#12151B] dark:accent-[#E7E4DC]"
                      />
                      <span>{vendor.shopName || vendor.name}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <button
              type="button"
              onClick={handleClearAllFilters}
              className="ui-btn-secondary w-full"
            >
              Clear All Filters
            </button>
          </aside>
        )}

        <div className="min-w-0 flex-1">
          {activeTab !== "vendors" && (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              {search && (
                <span className="glass-subtle inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs text-[#3B4250] dark:text-[#D5D2CA]">
                  Search: &quot;{search}&quot;
                  <button
                    type="button"
                    onClick={() => handleClearSingleFilter("search")}
                    className="ml-0.5 rounded-full font-bold opacity-70 hover:text-rose-600 hover:opacity-100"
                  >
                    ✕
                  </button>
                </span>
              )}
              {minPrice && (
                <span className="glass-subtle inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs text-[#3B4250] dark:text-[#D5D2CA]">
                  Min: PKR {minPrice}
                  <button
                    type="button"
                    onClick={() => handleClearSingleFilter("minPrice")}
                    className="ml-0.5 rounded-full font-bold opacity-70 hover:text-rose-600 hover:opacity-100"
                  >
                    ✕
                  </button>
                </span>
              )}
              {maxPrice && (
                <span className="glass-subtle inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs text-[#3B4250] dark:text-[#D5D2CA]">
                  Max: PKR {maxPrice}
                  <button
                    type="button"
                    onClick={() => handleClearSingleFilter("maxPrice")}
                    className="ml-0.5 rounded-full font-bold opacity-70 hover:text-rose-600 hover:opacity-100"
                  >
                    ✕
                  </button>
                </span>
              )}
              {priceSlider !== null && (
                <span className="glass-subtle inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs text-[#3B4250] dark:text-[#D5D2CA]">
                  Slider Max: PKR {priceSlider.toLocaleString()}
                  <button
                    type="button"
                    onClick={() => handleClearSingleFilter("priceSlider")}
                    className="ml-0.5 rounded-full font-bold opacity-70 hover:text-rose-600 hover:opacity-100"
                  >
                    ✕
                  </button>
                </span>
              )}
              {minRating > 0 && (
                <span className="glass-subtle inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs text-[#3B4250] dark:text-[#D5D2CA]">
                  Rating: ★ {minRating}.0+
                  <button
                    type="button"
                    onClick={() => handleClearSingleFilter("rating")}
                    className="ml-0.5 rounded-full font-bold opacity-70 hover:text-rose-600 hover:opacity-100"
                  >
                    ✕
                  </button>
                </span>
              )}
              {Array.from(selectedCategories).map((catKey) => {
                const label =
                  categoriesList.find((item) => item.key === catKey)?.label || catKey;
                return (
                  <span
                    key={catKey}
                    className="glass-subtle inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs text-[#3B4250] dark:text-[#D5D2CA]"
                  >
                    Category: {label}
                    <button
                      type="button"
                      onClick={() => handleClearSingleFilter("category", catKey)}
                      className="ml-0.5 rounded-full font-bold opacity-70 hover:text-rose-600 hover:opacity-100"
                    >
                      ✕
                    </button>
                  </span>
                );
              })}
              {Array.from(selectedVendors).map((vendorId) => {
                const vendorObj = vendorsList.find((v) => v._id === vendorId);
                return (
                  <span
                    key={vendorId}
                    className="glass-subtle inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs text-[#3B4250] dark:text-[#D5D2CA]"
                  >
                    Vendor: {vendorObj ? vendorObj.shopName || vendorObj.name : "Unknown"}
                    <button
                      type="button"
                      onClick={() => handleClearSingleFilter("vendor", vendorId)}
                      className="ml-0.5 rounded-full font-bold opacity-70 hover:text-rose-600 hover:opacity-100"
                    >
                      ✕
                    </button>
                  </span>
                );
              })}
            </div>
          )}

          {activeTab === "all" && (
            <div>
              <button
                type="button"
                onClick={() => setIsSidebarOpen(true)}
                className="ui-btn-secondary mb-4 lg:hidden"
              >
                Filters &amp; Search
              </button>

              {filteredProducts.length === 0 ? (
                <div className="glass-surface rounded-2xl py-16 text-center">
                  <h3 className="ui-section-title">
                    No products found
                  </h3>
                  <p className="mt-2 text-sm text-[#5B626E] dark:text-[#A4AAB5]">
                    Try relaxing or clearing your active filters.
                  </p>
                  <button
                    type="button"
                    onClick={handleClearAllFilters}
                    className="ui-btn-primary mt-6 px-6"
                  >
                    Clear All Filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-3">
                  {filteredProducts.map((product) => (
                    <ProductCard
                      key={product._id}
                      product={product}
                      onViewStorefront={setStorefrontVendor}
                    />
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === "vendors" && (
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
              {vendorsList.map((vendor) => {
                const following = isFollowing(vendor._id);
                const isOwnStore = currentUserId && String(currentUserId) === String(vendor._id);
                const hasReviews = Number(vendor.reviewCount || 0) > 0;

                return (
                  <article
                    key={vendor._id}
                    className="glass-surface flex flex-col justify-between rounded-2xl p-6 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md"
                  >
                    <div>
                      <div className="flex items-start gap-4">
                        <img
                          src={vendor.avatar || fallbackAvatar}
                          alt={vendor.shopName || vendor.name}
                          className="h-14 w-14 shrink-0 rounded-full border border-stone-900/10 object-cover dark:border-white/15"
                        />
                        <div className="min-w-0 flex-1">
                          <h2 className="truncate font-serif text-lg font-semibold text-[#1F242D] dark:text-[#ECEAE3]">
                            {vendor.shopName || vendor.name}
                          </h2>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#5B626E] dark:text-[#A4AAB5]">
                            {hasReviews ? (
                              <>
                                <span className="font-semibold text-amber-600 dark:text-amber-400">
                                  ★ {Number(vendor.rating).toFixed(1)}
                                </span>
                                <span>({vendor.reviewCount} reviews)</span>
                              </>
                            ) : (
                              <span>No reviews yet</span>
                            )}
                            <span>•</span>
                            <span className="truncate">{vendor.origin || "Verified Seller"}</span>
                          </div>
                        </div>
                      </div>
                      <p className="mt-4 text-sm italic leading-relaxed text-[#4F5663] dark:text-[#B8BDC7]">
                        &ldquo;{vendor.biography || "No storefront biography available."}&rdquo;
                      </p>
                    </div>

                    <div className="mt-6 flex gap-3 border-t border-stone-900/8 pt-4 dark:border-white/8">
                      {isOwnStore ? (
                        <span className="glass-subtle flex-1 rounded-xl py-2 text-center text-xs font-semibold uppercase tracking-wider text-[#5B626E] dark:text-[#A4AAB5]">
                          Your Store
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleVendorFollow(vendor._id)}
                          className={`flex-1 ${
                            following
                              ? "ui-btn-secondary"
                              : "ui-btn-primary"
                          }`}
                        >
                          {following ? "Following" : "Follow"}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setStorefrontVendor(vendor)}
                        className="ui-btn-secondary flex-1"
                      >
                        Storefront
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {activeTab === "auctions" && (
            <div>
              {auctionProducts.length === 0 ? (
                <div className="glass-surface rounded-2xl py-16 text-center">
                  <h3 className="ui-section-title">
                    No active auctions
                  </h3>
                  <p className="mt-2 text-sm text-[#5B626E] dark:text-[#A4AAB5]">
                    Check back later for new exclusive items.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                  {auctionProducts.map((p) => {
                    const currentBid = p.currentBid ?? p.startingBid ?? p.price;
                    const timeLeft = timeRemaining[p._id] || "Loading...";
                    const bidders = p.bidCount || 0;
                    const inputVal = bidInputs[p._id] || "";

                    return (
                      <article
                        key={p._id}
                        className="glass-surface flex flex-col justify-between rounded-2xl p-5"
                      >
                        <div>
                          <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-stone-900/6 bg-[#F2EFE8]/85 p-3 dark:border-white/8 dark:bg-[#13161C]/80">
                            <img
                              src={p.image || fallbackImage}
                              alt={p.title}
                              onError={(e) => {
                                e.currentTarget.src = fallbackImage;
                              }}
                              className="h-full w-full object-contain"
                            />
                            <span className="absolute top-2.5 right-2.5 rounded-full bg-[#273647]/88 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#F8F7F4] backdrop-blur-md dark:bg-[#E7E4DC]/90 dark:text-[#15181E]">
                              Time Left: {timeLeft}
                            </span>
                          </div>

                          <div className="mt-4">
                            <span className="ui-eyebrow">
                              {p.category}
                            </span>
                            <h2 className="mt-1 font-serif text-lg font-semibold text-[#1F242D] dark:text-[#ECEAE3]">
                              {p.title}
                            </h2>
                            <p className="mt-1 text-xs text-[#5B626E] dark:text-[#A4AAB5]">
                              Sold by {p.seller?.shopName || p.seller?.name || "Unknown Seller"}
                            </p>
                            <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-[#4F5663] dark:text-[#B8BDC7]">
                              {p.description}
                            </p>
                          </div>
                        </div>

                        <div className="mt-6 border-t border-stone-900/8 pt-4 dark:border-white/8">
                          <div className="mb-4 flex items-baseline justify-between">
                            <div>
                              <span className="text-xs text-[#7C828D] dark:text-[#8B92A0]">
                                Current Bid
                              </span>
                              <p className="font-sans text-lg font-semibold text-[#1F242D] dark:text-[#ECEAE3]">
                                PKR {currentBid.toLocaleString()}
                              </p>
                            </div>
                            <span className="text-xs font-medium text-[#5B626E] dark:text-[#A4AAB5]">
                              {bidders} Bids Placed
                            </span>
                          </div>

                          <div className="flex gap-2">
                            <input
                              type="number"
                              placeholder={`Min PKR ${currentBid + 1}`}
                              value={inputVal}
                              onChange={(e) =>
                                setBidInputs((prev) => ({ ...prev, [p._id]: e.target.value }))
                              }
                              className="ui-input flex-1 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => handlePlaceBid(p._id)}
                              disabled={timeLeft === "Expired"}
                              className="ui-btn-primary px-5"
                            >
                              Place Bid
                            </button>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {storefrontVendor && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={`${storefrontVendor.shopName || storefrontVendor.name} Storefront`}
        >
          <div className="glass-modal relative flex max-h-[90vh] w-full max-w-4xl flex-col justify-between overflow-y-auto rounded-2xl p-6 sm:p-8">
            <button
              type="button"
              onClick={() => setStorefrontVendor(null)}
              aria-label="Close storefront"
              className="absolute top-4 right-4 flex h-8 w-8 items-center justify-center rounded-full text-sm font-semibold text-[#6B7280] transition-colors hover:bg-stone-900/6 hover:text-[#1F242D] dark:text-[#9CA3AF] dark:hover:bg-white/10 dark:hover:text-[#ECEAE3]"
            >
              ✕
            </button>

            <div className="border-b border-stone-900/8 pb-5 dark:border-white/8">
              <div className="flex flex-wrap items-center justify-between gap-4 pr-8">
                <div className="flex items-center gap-4">
                  <img
                    src={storefrontVendor.avatar || fallbackAvatar}
                    alt={storefrontVendor.shopName || storefrontVendor.name}
                    className="h-16 w-16 rounded-full border border-stone-900/10 object-cover dark:border-white/15"
                  />
                  <div>
                    <h2 className="ui-section-title">
                      {storefrontVendor.shopName || storefrontVendor.name} Storefront
                    </h2>
                    <div className="mt-1.5 flex items-center gap-3 text-xs text-[#5B626E] dark:text-[#A4AAB5]">
                      {Number(storefrontVendor.reviewCount || 0) > 0 ? (
                        <>
                          <span className="font-semibold text-amber-600 dark:text-amber-400">
                            ★ {Number(storefrontVendor.rating).toFixed(1)}
                          </span>
                          <span>({storefrontVendor.reviewCount} reviews)</span>
                        </>
                      ) : (
                        <span>No reviews yet</span>
                      )}
                      <span>•</span>
                      <span>Located in {storefrontVendor.origin || "Verified Seller"}</span>
                    </div>
                  </div>
                </div>

                {!(currentUserId && String(currentUserId) === String(storefrontVendor._id)) && (
                  <button
                    type="button"
                    onClick={() => handleVendorFollow(storefrontVendor._id)}
                    className="ui-btn-secondary"
                  >
                    {isFollowing(storefrontVendor._id) ? "Following" : "Follow"}
                  </button>
                )}
              </div>
              <p className="mt-3 text-sm italic leading-relaxed text-[#4F5663] dark:text-[#B8BDC7]">
                &ldquo;{storefrontVendor.biography || "No storefront biography available."}&rdquo;
              </p>
            </div>

            <div className="mt-6 flex-1">
              <h3 className="ui-eyebrow mb-4">
                Storefront Products
              </h3>
              {products.filter((p) => {
                const sellerId = typeof p.seller === "object" ? p.seller._id : p.seller;
                return sellerId === storefrontVendor._id && !p.isAuction;
              }).length === 0 ? (
                <p className="text-sm text-[#5B626E] dark:text-[#A4AAB5]">
                  No active products for this vendor.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 md:grid-cols-3">
                  {products
                    .filter((p) => {
                      const sellerId = typeof p.seller === "object" ? p.seller._id : p.seller;
                      return sellerId === storefrontVendor._id && !p.isAuction;
                    })
                    .map((product) => (
                      <ProductCard key={product._id} product={product} />
                    ))}
                </div>
              )}
            </div>

            <div className="mt-8 border-t border-stone-900/8 pt-4 text-right dark:border-white/8">
              <button
                type="button"
                onClick={() => setStorefrontVendor(null)}
                className="ui-btn-primary px-6"
              >
                Close Storefront
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

export default Products;

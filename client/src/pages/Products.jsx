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
        <p className="font-serif text-lg tracking-wide text-neutral-500 animate-pulse dark:text-neutral-400">
          Loading Marketplace...
        </p>
      </div>
    );
  }

  if (error && products.length === 0) {
    return (
      <div className="my-6 border border-red-200 bg-red-50 p-6 text-center dark:border-red-800 dark:bg-red-950/60">
        <h3 className="font-serif text-lg font-semibold text-red-900 dark:text-red-100">
          Error Loading Products
        </h3>
        <p className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p>
        <button
          type="button"
          onClick={() => dispatch(fetchCatalogue({ force: true }))}
          className="mt-4 bg-black px-5 py-2 text-xs font-bold uppercase tracking-wider text-white dark:bg-white dark:text-neutral-950"
        >
          Retry
        </button>
      </div>
    );
  }

  return (
    <section className="relative mt-4 font-sans">
      {events.length > 0 && (
        <div className="mb-7 border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-900">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-serif text-2xl text-neutral-900 dark:text-neutral-100">
              Live seller events
            </h2>
            <span className="text-xs uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
              Limited-time offers
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {events.map((event) => (
              <article
                key={event._id}
                className="border border-neutral-100 bg-neutral-50/70 p-3 dark:border-neutral-800 dark:bg-neutral-950/60"
              >
                <p className="text-[10px] font-bold uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
                  {event.seller?.shopName || event.seller?.name} · {event.discountPercent}% promotion
                </p>
                <h3 className="mt-1 font-serif text-lg text-neutral-900 dark:text-neutral-100">
                  {event.title}
                </h3>
                <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                  {event.product?.title}
                </p>
                <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                  Ends {new Date(event.endAt).toLocaleString()}
                </p>
              </article>
            ))}
          </div>
        </div>
      )}

      <div className="border-b border-neutral-200 dark:border-neutral-800">
        <nav className="flex flex-wrap gap-6 sm:gap-8" aria-label="Marketplace Tabs">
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
                className={`border-b-2 py-4 text-sm font-semibold uppercase tracking-wider transition-all duration-150 ${
                  active
                    ? "border-black text-black dark:border-white dark:text-white"
                    : "border-transparent text-neutral-400 hover:text-neutral-700 dark:text-neutral-500 dark:hover:text-neutral-200"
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
            ? "mt-8 grid gap-8 lg:grid-cols-[240px_1fr]"
            : "mt-8"
        }
      >
        {activeTab !== "vendors" && (
          <aside
            className={`lg:block ${
              isSidebarOpen
                ? "fixed inset-0 z-40 block overflow-y-auto bg-white p-6 dark:bg-neutral-950"
                : "hidden"
            } lg:relative lg:inset-auto lg:z-auto lg:bg-transparent lg:p-0`}
          >
            <div className="mb-6 flex items-center justify-between lg:hidden">
              <h2 className="font-serif text-xl font-bold text-neutral-900 dark:text-neutral-100">
                Filters
              </h2>
              <button
                type="button"
                onClick={() => setIsSidebarOpen(false)}
                className="p-1 font-bold text-neutral-500 dark:text-neutral-300"
              >
                Close
              </button>
            </div>

            <div className="mb-6">
              <label
                htmlFor="search-input"
                className="mb-2 block text-xs font-bold uppercase tracking-widest text-neutral-400 dark:text-neutral-500"
              >
                Search
              </label>
              <input
                id="search-input"
                type="text"
                placeholder="Product, vendor..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full border border-neutral-200 bg-white p-2.5 text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:focus:border-neutral-300"
              />
            </div>

            <div className="mb-6">
              <span className="mb-2 block text-xs font-bold uppercase tracking-widest text-neutral-400 dark:text-neutral-500">
                Price (PKR)
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  placeholder="Min"
                  value={minPrice}
                  onChange={(e) => setMinPrice(e.target.value)}
                  className="w-full border border-neutral-200 bg-white p-2 text-center text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                />
                <span className="text-neutral-300 dark:text-neutral-600">—</span>
                <input
                  type="number"
                  placeholder="Max"
                  value={maxPrice}
                  onChange={(e) => setMaxPrice(e.target.value)}
                  className="w-full border border-neutral-200 bg-white p-2 text-center text-sm text-neutral-900 focus:border-neutral-900 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                />
              </div>

              <div className="mt-4">
                <div className="mb-1 flex justify-between text-xs text-neutral-500 dark:text-neutral-400">
                  <span>Max Slider:</span>
                  <span className="font-semibold text-neutral-800 dark:text-neutral-100">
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
                  className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-neutral-200 accent-neutral-900 dark:bg-neutral-700 dark:accent-neutral-100"
                />
              </div>
            </div>

            <div className="mb-6">
              <span className="mb-2 block text-xs font-bold uppercase tracking-widest text-neutral-400 dark:text-neutral-500">
                Vendor Rating
              </span>
              <div className="flex flex-col gap-2">
                {[4, 3, 2].map((stars) => (
                  <button
                    key={stars}
                    type="button"
                    onClick={() => setMinRating(stars === minRating ? 0 : stars)}
                    className={`flex items-center gap-2 border px-2 py-1 text-left text-xs transition-all duration-150 ${
                      minRating === stars
                        ? "border-neutral-900 bg-neutral-900 font-medium text-white dark:border-white dark:bg-white dark:text-neutral-950"
                        : "border-neutral-200 text-neutral-600 hover:border-neutral-400 dark:border-neutral-700 dark:text-neutral-300 dark:hover:border-neutral-500"
                    }`}
                  >
                    <span>★ {stars}.0+ Stars</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="mb-6">
              <span className="mb-2 block text-xs font-bold uppercase tracking-widest text-neutral-400 dark:text-neutral-500">
                Category
              </span>
              <div className="flex flex-col gap-2">
                {categoriesList.map((cat) => {
                  const isChecked = selectedCategories.has(cat.key);
                  return (
                    <label
                      key={cat.key}
                      className="flex cursor-pointer items-center gap-2 text-sm text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white"
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handleCategoryToggle(cat.key)}
                        className="h-4 w-4 cursor-pointer rounded border-neutral-300 text-neutral-900 focus:ring-neutral-900 dark:border-neutral-600 dark:bg-neutral-900"
                      />
                      <span>{cat.label}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div className="mb-6">
              <span className="mb-2 block text-xs font-bold uppercase tracking-widest text-neutral-400 dark:text-neutral-500">
                Vendors
              </span>
              <div className="flex flex-col gap-2">
                {vendorsList.map((vendor) => {
                  const isChecked = selectedVendors.has(vendor._id);
                  return (
                    <label
                      key={vendor._id}
                      className="flex cursor-pointer items-center gap-2 text-sm text-neutral-600 hover:text-neutral-900 dark:text-neutral-300 dark:hover:text-white"
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => handleVendorToggle(vendor._id)}
                        className="h-4 w-4 cursor-pointer rounded border-neutral-300 text-neutral-900 focus:ring-neutral-900 dark:border-neutral-600 dark:bg-neutral-900"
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
              className="w-full border border-neutral-300 py-2.5 text-xs font-bold uppercase tracking-wider text-neutral-700 transition-colors hover:border-neutral-900 hover:text-neutral-900 dark:border-neutral-700 dark:text-neutral-300 dark:hover:border-white dark:hover:text-white"
            >
              Clear All Filters
            </button>
          </aside>
        )}

        <div className="min-w-0 flex-1">
          {activeTab !== "vendors" && (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              {search && (
                <span className="inline-flex items-center gap-1 border border-neutral-200 bg-neutral-100 px-3 py-1 text-xs text-neutral-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200">
                  Search: &quot;{search}&quot;
                  <button
                    type="button"
                    onClick={() => handleClearSingleFilter("search")}
                    className="ml-1 font-bold hover:text-red-500"
                  >
                    ✕
                  </button>
                </span>
              )}
              {minPrice && (
                <span className="inline-flex items-center gap-1 border border-neutral-200 bg-neutral-100 px-3 py-1 text-xs text-neutral-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200">
                  Min: PKR {minPrice}
                  <button
                    type="button"
                    onClick={() => handleClearSingleFilter("minPrice")}
                    className="ml-1 font-bold hover:text-red-500"
                  >
                    ✕
                  </button>
                </span>
              )}
              {maxPrice && (
                <span className="inline-flex items-center gap-1 border border-neutral-200 bg-neutral-100 px-3 py-1 text-xs text-neutral-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200">
                  Max: PKR {maxPrice}
                  <button
                    type="button"
                    onClick={() => handleClearSingleFilter("maxPrice")}
                    className="ml-1 font-bold hover:text-red-500"
                  >
                    ✕
                  </button>
                </span>
              )}
              {priceSlider !== null && (
                <span className="inline-flex items-center gap-1 border border-neutral-200 bg-neutral-100 px-3 py-1 text-xs text-neutral-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200">
                  Slider Max: PKR {priceSlider.toLocaleString()}
                  <button
                    type="button"
                    onClick={() => handleClearSingleFilter("priceSlider")}
                    className="ml-1 font-bold hover:text-red-500"
                  >
                    ✕
                  </button>
                </span>
              )}
              {minRating > 0 && (
                <span className="inline-flex items-center gap-1 border border-neutral-200 bg-neutral-100 px-3 py-1 text-xs text-neutral-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200">
                  Rating: ★ {minRating}.0+
                  <button
                    type="button"
                    onClick={() => handleClearSingleFilter("rating")}
                    className="ml-1 font-bold hover:text-red-500"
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
                    className="inline-flex items-center gap-1 border border-neutral-200 bg-neutral-100 px-3 py-1 text-xs text-neutral-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
                  >
                    Category: {label}
                    <button
                      type="button"
                      onClick={() => handleClearSingleFilter("category", catKey)}
                      className="ml-1 font-bold hover:text-red-500"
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
                    className="inline-flex items-center gap-1 border border-neutral-200 bg-neutral-100 px-3 py-1 text-xs text-neutral-700 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200"
                  >
                    Vendor: {vendorObj ? vendorObj.shopName || vendorObj.name : "Unknown"}
                    <button
                      type="button"
                      onClick={() => handleClearSingleFilter("vendor", vendorId)}
                      className="ml-1 font-bold hover:text-red-500"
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
                className="mb-4 border border-neutral-300 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-neutral-800 lg:hidden dark:border-neutral-700 dark:text-neutral-200"
              >
                Filters &amp; Search
              </button>

              {filteredProducts.length === 0 ? (
                <div className="border border-neutral-200 bg-white py-16 text-center dark:border-neutral-800 dark:bg-neutral-900">
                  <h3 className="font-serif text-2xl text-neutral-900 dark:text-neutral-100">
                    No products found
                  </h3>
                  <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
                    Try relaxing or clearing your active filters.
                  </p>
                  <button
                    type="button"
                    onClick={handleClearAllFilters}
                    className="mt-6 bg-black px-6 py-2.5 text-xs font-semibold uppercase tracking-wider text-white dark:bg-white dark:text-neutral-950"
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
                    className="flex flex-col justify-between border border-neutral-200 bg-white p-6 transition-colors dark:border-neutral-800 dark:bg-neutral-900"
                  >
                    <div>
                      <div className="flex items-start gap-4">
                        <img
                          src={vendor.avatar || fallbackAvatar}
                          alt={vendor.shopName || vendor.name}
                          className="h-14 w-14 shrink-0 rounded-full border border-neutral-200 object-cover dark:border-neutral-700"
                        />
                        <div className="min-w-0 flex-1">
                          <h2 className="truncate font-serif text-xl text-neutral-900 dark:text-neutral-100">
                            {vendor.shopName || vendor.name}
                          </h2>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-neutral-500 dark:text-neutral-400">
                            {hasReviews ? (
                              <>
                                <span className="font-bold text-amber-600 dark:text-amber-400">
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
                      <p className="mt-4 text-sm italic leading-relaxed text-neutral-600 dark:text-neutral-300">
                        &ldquo;{vendor.biography || "No storefront biography available."}&rdquo;
                      </p>
                    </div>

                    <div className="mt-6 flex gap-3 border-t border-neutral-100 pt-4 dark:border-neutral-800">
                      {isOwnStore ? (
                        <span className="flex-1 border border-neutral-200 bg-neutral-50 py-2 text-center text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-300">
                          Your Store
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleVendorFollow(vendor._id)}
                          className={`flex-1 border py-2 text-xs font-semibold uppercase tracking-wider transition-colors ${
                            following
                              ? "border-neutral-300 bg-neutral-100 text-neutral-700 hover:bg-neutral-200 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-200 dark:hover:bg-neutral-700"
                              : "border-black bg-black text-white hover:bg-neutral-800 dark:border-white dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
                          }`}
                        >
                          {following ? "Following" : "Follow"}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setStorefrontVendor(vendor)}
                        className="flex-1 border border-neutral-300 py-2 text-xs font-semibold uppercase tracking-wider text-neutral-800 transition-colors hover:border-black dark:border-neutral-700 dark:text-neutral-200 dark:hover:border-white"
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
                <div className="border border-neutral-200 bg-white py-16 text-center dark:border-neutral-800 dark:bg-neutral-900">
                  <h3 className="font-serif text-2xl text-neutral-900 dark:text-neutral-100">
                    No active auctions
                  </h3>
                  <p className="mt-2 text-sm text-neutral-500 dark:text-neutral-400">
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
                        className="flex flex-col justify-between border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-900"
                      >
                        <div>
                          <div className="relative aspect-video w-full overflow-hidden border border-neutral-100 bg-neutral-50 p-2 dark:border-neutral-800 dark:bg-neutral-950">
                            <img
                              src={p.image || fallbackImage}
                              alt={p.title}
                              onError={(e) => {
                                e.currentTarget.src = fallbackImage;
                              }}
                              className="h-full w-full object-contain"
                            />
                            <span className="absolute top-2 right-2 bg-neutral-900/90 px-2 py-1 text-[11px] font-bold uppercase tracking-wider text-white dark:bg-white/90 dark:text-neutral-950">
                              Time Left: {timeLeft}
                            </span>
                          </div>

                          <div className="mt-4">
                            <span className="text-[10px] font-bold uppercase tracking-widest text-neutral-400 dark:text-neutral-500">
                              {p.category}
                            </span>
                            <h2 className="mt-1 font-serif text-xl text-neutral-900 dark:text-neutral-100">
                              {p.title}
                            </h2>
                            <p className="mt-1 text-xs text-neutral-500 dark:text-neutral-400">
                              Sold by {p.seller?.shopName || p.seller?.name || "Unknown Seller"}
                            </p>
                            <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-neutral-600 dark:text-neutral-300">
                              {p.description}
                            </p>
                          </div>
                        </div>

                        <div className="mt-6 border-t border-neutral-100 pt-4 dark:border-neutral-800">
                          <div className="mb-4 flex items-baseline justify-between">
                            <div>
                              <span className="text-xs text-neutral-400 dark:text-neutral-500">
                                Current Bid
                              </span>
                              <p className="font-sans text-lg font-bold text-neutral-900 dark:text-neutral-100">
                                PKR {currentBid.toLocaleString()}
                              </p>
                            </div>
                            <span className="text-xs font-medium text-neutral-500 dark:text-neutral-400">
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
                              className="flex-1 border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-900 focus:border-neutral-950 focus:outline-none dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                            />
                            <button
                              type="button"
                              onClick={() => handlePlaceBid(p._id)}
                              disabled={timeLeft === "Expired"}
                              className="bg-black px-5 py-2 text-xs font-semibold uppercase tracking-wider text-white transition-colors hover:bg-neutral-800 disabled:cursor-not-allowed disabled:bg-neutral-200 dark:bg-white dark:text-neutral-950 dark:disabled:bg-neutral-800 dark:disabled:text-neutral-500"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={`${storefrontVendor.shopName || storefrontVendor.name} Storefront`}
        >
          <div className="relative flex max-h-[90vh] w-full max-w-4xl flex-col justify-between overflow-y-auto border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900">
            <button
              type="button"
              onClick={() => setStorefrontVendor(null)}
              aria-label="Close storefront"
              className="absolute top-4 right-4 p-1 font-bold text-neutral-500 hover:text-neutral-900 dark:text-neutral-400 dark:hover:text-white"
            >
              ✕
            </button>

            <div className="border-b border-neutral-100 pb-5 dark:border-neutral-800">
              <div className="flex flex-wrap items-center justify-between gap-4 pr-8">
                <div className="flex items-center gap-4">
                  <img
                    src={storefrontVendor.avatar || fallbackAvatar}
                    alt={storefrontVendor.shopName || storefrontVendor.name}
                    className="h-16 w-16 rounded-full object-cover"
                  />
                  <div>
                    <h2 className="font-serif text-2xl font-bold text-neutral-900 dark:text-neutral-100">
                      {storefrontVendor.shopName || storefrontVendor.name} Storefront
                    </h2>
                    <div className="mt-1.5 flex items-center gap-3 text-xs text-neutral-500 dark:text-neutral-400">
                      {Number(storefrontVendor.reviewCount || 0) > 0 ? (
                        <>
                          <span className="font-bold text-amber-600 dark:text-amber-400">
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
                    className="border border-neutral-300 px-4 py-2 text-xs font-bold uppercase tracking-wider text-neutral-800 hover:border-black dark:border-neutral-700 dark:text-neutral-200 dark:hover:border-white"
                  >
                    {isFollowing(storefrontVendor._id) ? "Following" : "Follow"}
                  </button>
                )}
              </div>
              <p className="mt-3 text-sm italic leading-relaxed text-neutral-600 dark:text-neutral-300">
                &ldquo;{storefrontVendor.biography || "No storefront biography available."}&rdquo;
              </p>
            </div>

            <div className="mt-6 flex-1">
              <h3 className="mb-4 text-sm font-bold uppercase tracking-wider text-neutral-400 dark:text-neutral-500">
                Storefront Products
              </h3>
              {products.filter((p) => {
                const sellerId = typeof p.seller === "object" ? p.seller._id : p.seller;
                return sellerId === storefrontVendor._id && !p.isAuction;
              }).length === 0 ? (
                <p className="text-sm text-neutral-500 dark:text-neutral-400">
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

            <div className="mt-8 border-t border-neutral-100 pt-4 text-right dark:border-neutral-800">
              <button
                type="button"
                onClick={() => setStorefrontVendor(null)}
                className="bg-black px-6 py-2.5 text-xs font-semibold uppercase tracking-wider text-white transition-colors hover:bg-neutral-800 dark:bg-white dark:text-neutral-950 dark:hover:bg-neutral-200"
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

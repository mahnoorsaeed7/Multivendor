import { useCallback, useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import { useDispatch } from "react-redux";
import {
  apiFetch,
  getSellerDashboard,
  getMyCategories,
  createProduct,
  updateProduct,
  updateSellerOrder,
  createCoupon,
  deleteCoupon,
  createEvent,
  deleteEvent,
  requestWithdrawal,
  becomeSeller,
} from "../api.js";
import { useAuth } from "../context/AuthContext.jsx";
import CategoryAutocomplete from "../components/CategoryAutocomplete.jsx";
import SellerToBuyerConversionCard from "../components/SellerToBuyerConversionCard.jsx";
import { archiveCatalogProduct, upsertCatalogProduct } from "../store/productsSlice.js";

const fieldClass =
  "w-full border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100";
const buttonClass =
  "bg-black px-4 py-2 text-xs font-semibold uppercase tracking-wider text-white disabled:opacity-50 dark:bg-white dark:text-neutral-950";
const Card = ({ title, children }) => (
  <section className="border border-neutral-200 bg-white p-5 dark:border-neutral-800 dark:bg-neutral-900">
    <h2 className="mb-4 font-serif text-xl text-neutral-900 dark:text-neutral-100">{title}</h2>
    {children}
  </section>
);
const money = (value) => `PKR ${Number(value || 0).toLocaleString()}`;

export default function Dashboard() {
  const dispatch = useDispatch();
  const { user, refreshUser } = useAuth();
  const [data, setData] = useState(null);
  const [sellerCategories, setSellerCategories] = useState([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  const [productForm, setProductForm] = useState({
    title: "",
    description: "",
    price: "",
    inventory: "",
    category: "",
    image: "",
    isAuction: false,
    auctionEndTime: "",
    startingBid: "",
  });
  const [editingProduct, setEditingProduct] = useState(null);
  const [couponForm, setCouponForm] = useState({
    code: "",
    discountType: "percentage",
    discountValue: "",
    minOrderAmount: "0",
    maxDiscount: "",
    startsAt: "",
    expiresAt: "",
    usageLimit: "",
  });
  const [eventForm, setEventForm] = useState({
    productId: "",
    title: "",
    description: "",
    discountPercent: "10",
    startAt: "",
    endAt: "",
  });
  const [withdrawForm, setWithdrawForm] = useState({
    amount: "",
    method: "bank",
    accountTitle: "",
    accountNumber: "",
  });
  const [sellerForm, setSellerForm] = useState({
    shopName: user?.sellerApplication?.shopName || user?.name || "",
    shopDescription: user?.sellerApplication?.shopDescription || "",
    businessPhone: user?.sellerApplication?.businessPhone || user?.phone || "",
    businessAddress: user?.sellerApplication?.businessAddress || "",
  });

  const refresh = useCallback(async () => {
    setError("");
    if (user?.role === "seller") {
      const [dashboard, categories] = await Promise.all([
        getSellerDashboard(),
        getMyCategories().catch(() => []),
      ]);
      setData(dashboard);
      setSellerCategories(categories);
    }
  }, [user?.role]);

  useEffect(() => {
    refresh().catch((err) => setError(err.message));
  }, [refresh]);

  const run = async (action, successMessage) => {
    try {
      setBusy(true);
      setError("");
      setNotice("");
      await action();
      await refresh();
      setNotice(successMessage);
    } catch (err) {
      setError(err.message || "Request failed");
    } finally {
      setBusy(false);
    }
  };

  if (user?.role === "buyer") {
    const appStatus = user?.sellerApplication?.status || "none";

    if (appStatus === "pending") {
      return (
        <main className="mx-auto max-w-xl py-12">
          <Card title="Seller Application Pending">
            <p className="text-sm text-neutral-600 dark:text-neutral-300">
              Your seller shop application for{" "}
              <b className="text-neutral-900 dark:text-neutral-100">
                {user.sellerApplication?.shopName}
              </b>{" "}
              is currently awaiting administrator approval.
            </p>
            <div className="mt-4 border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
              Status: <b>Pending review</b> · Submitted{" "}
              {user.sellerApplication?.submittedAt
                ? new Date(user.sellerApplication.submittedAt).toLocaleString()
                : "recently"}
              . Seller product creation and dashboard tools unlock after approval.
            </div>
          </Card>
        </main>
      );
    }

    return (
      <main className="mx-auto max-w-xl py-12">
        <Card title="Apply to open your seller shop">
          {appStatus === "rejected" && (
            <div className="mb-4 border border-red-300 bg-red-50 p-3 text-xs text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200">
              <b>Previous application rejected</b>
              {user.sellerApplication?.rejectionReason
                ? `: ${user.sellerApplication.rejectionReason}`
                : ". Please update your details and resubmit."}
            </div>
          )}
          <p className="mb-4 text-sm text-neutral-600 dark:text-neutral-300">
            Submit your shop details for administrator verification. Once approved, you can list
            products, manage orders, publish promotions, issue coupons, and request payouts.
          </p>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                await becomeSeller(sellerForm);
                await refreshUser();
              }, "Seller application submitted for administrator approval.");
            }}
          >
            <input
              className={fieldClass}
              value={sellerForm.shopName}
              onChange={(e) => setSellerForm({ ...sellerForm, shopName: e.target.value })}
              placeholder="Shop name"
              required
            />
            <input
              className={fieldClass}
              value={sellerForm.businessPhone}
              onChange={(e) => setSellerForm({ ...sellerForm, businessPhone: e.target.value })}
              placeholder="Business phone"
            />
            <input
              className={fieldClass}
              value={sellerForm.businessAddress}
              onChange={(e) => setSellerForm({ ...sellerForm, businessAddress: e.target.value })}
              placeholder="Business city / address"
            />
            <textarea
              className={fieldClass}
              value={sellerForm.shopDescription}
              onChange={(e) => setSellerForm({ ...sellerForm, shopDescription: e.target.value })}
              placeholder="Shop description"
              rows="3"
            />
            <button className={buttonClass} disabled={busy}>
              {appStatus === "rejected" ? "Resubmit application" : "Submit seller application"}
            </button>
          </form>
          {error && <p className="mt-3 text-sm text-red-700 dark:text-red-400">{error}</p>}
          {notice && <p className="mt-3 text-sm text-emerald-700 dark:text-emerald-400">{notice}</p>}
        </Card>
      </main>
    );
  }

  if (user?.role === "seller") {
    const seller = data || {};
    const stats = seller.stats || {};
    return (
      <main className="space-y-8 py-5">
        <header>
          <p className="text-xs uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
            Seller workspace
          </p>
          <h1 className="mt-2 font-serif text-4xl text-neutral-900 dark:text-neutral-100">
            {user.shopName || user.name}
          </h1>
          <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-400">
            Manage your catalog, customer orders, offers and payouts.
          </p>
        </header>

        {error && (
          <p className="border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200">
            {error}
          </p>
        )}
        {notice && (
          <p className="border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">
            {notice}
          </p>
        )}

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Products", stats.productCount],
            ["Active products", stats.activeProducts],
            ["Orders", stats.orderCount],
            ["Available balance", money(stats.availableBalance)],
          ].map(([label, value]) => (
            <div
              className="border border-neutral-200 bg-white p-4 dark:border-neutral-800 dark:bg-neutral-900"
              key={label}
            >
              <p className="text-xs uppercase tracking-widest text-neutral-500 dark:text-neutral-400">
                {label}
              </p>
              <p className="mt-2 font-serif text-2xl text-neutral-900 dark:text-neutral-100">
                {value ?? "—"}
              </p>
            </div>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-2">
          <Card title="Add a product">
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                if (!productForm.category.trim()) {
                  setError("Category cannot be empty");
                  return;
                }
                run(async () => {
                  const created = await createProduct({
                    ...productForm,
                    category: productForm.category.trim(),
                    price: Number(productForm.price),
                    inventory: Number(productForm.inventory),
                    startingBid: productForm.startingBid
                      ? Number(productForm.startingBid)
                      : Number(productForm.price),
                  });
                  dispatch(
                    upsertCatalogProduct({
                      ...created,
                      seller: {
                        _id: user._id || user.id,
                        name: user.name,
                        shopName: user.shopName,
                        avatar: user.avatar,
                        rating: user.rating || 0,
                        reviewCount: user.reviewCount || 0,
                        origin: user.origin || "",
                        biography: user.biography || "",
                      },
                    })
                  );
                  setProductForm({
                    title: "",
                    description: "",
                    price: "",
                    inventory: "",
                    category: "",
                    image: "",
                    isAuction: false,
                    auctionEndTime: "",
                    startingBid: "",
                  });
                }, "Product created.");
              }}
            >
              <input
                className={fieldClass}
                placeholder="Product title"
                value={productForm.title}
                onChange={(e) => setProductForm({ ...productForm, title: e.target.value })}
                required
              />
              <textarea
                className={fieldClass}
                placeholder="Description (at least 10 characters)"
                rows="3"
                value={productForm.description}
                onChange={(e) => setProductForm({ ...productForm, description: e.target.value })}
                required
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  className={fieldClass}
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="Price PKR"
                  value={productForm.price}
                  onChange={(e) => setProductForm({ ...productForm, price: e.target.value })}
                  required
                />
                <input
                  className={fieldClass}
                  type="number"
                  min="0"
                  step="1"
                  placeholder="Inventory"
                  value={productForm.inventory}
                  onChange={(e) => setProductForm({ ...productForm, inventory: e.target.value })}
                  required
                />
              </div>
              <CategoryAutocomplete
                categories={sellerCategories}
                value={productForm.category}
                onChange={(nextCategory) => setProductForm({ ...productForm, category: nextCategory })}
                className={fieldClass}
                required
              />
              <input
                className={fieldClass}
                placeholder="Image URL (optional)"
                value={productForm.image}
                onChange={(e) => setProductForm({ ...productForm, image: e.target.value })}
              />
              <label className="flex items-center gap-2 text-sm text-neutral-700 dark:text-neutral-300">
                <input
                  type="checkbox"
                  checked={productForm.isAuction}
                  onChange={(e) => setProductForm({ ...productForm, isAuction: e.target.checked })}
                />{" "}
                Auction listing
              </label>
              {productForm.isAuction && (
                <>
                  <input
                    className={fieldClass}
                    type="datetime-local"
                    value={productForm.auctionEndTime}
                    onChange={(e) =>
                      setProductForm({ ...productForm, auctionEndTime: e.target.value })
                    }
                    required
                  />
                  <input
                    className={fieldClass}
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder="Starting bid PKR"
                    value={productForm.startingBid}
                    onChange={(e) =>
                      setProductForm({ ...productForm, startingBid: e.target.value })
                    }
                  />
                </>
              )}
              <button className={buttonClass} disabled={busy}>
                Create product
              </button>
            </form>
          </Card>

          <Card title="Create a coupon">
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  await createCoupon({
                    ...couponForm,
                    discountValue: Number(couponForm.discountValue),
                    minOrderAmount: Number(couponForm.minOrderAmount || 0),
                    maxDiscount: couponForm.maxDiscount ? Number(couponForm.maxDiscount) : null,
                    startsAt: couponForm.startsAt || null,
                    expiresAt: couponForm.expiresAt || null,
                    usageLimit: couponForm.usageLimit ? Number(couponForm.usageLimit) : null,
                  });
                  setCouponForm({
                    code: "",
                    discountType: "percentage",
                    discountValue: "",
                    minOrderAmount: "0",
                    maxDiscount: "",
                    startsAt: "",
                    expiresAt: "",
                    usageLimit: "",
                  });
                }, "Coupon created.");
              }}
            >
              <input
                className={fieldClass}
                placeholder="Coupon code"
                value={couponForm.code}
                onChange={(e) => setCouponForm({ ...couponForm, code: e.target.value })}
                required
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  className={fieldClass}
                  value={couponForm.discountType}
                  onChange={(e) => setCouponForm({ ...couponForm, discountType: e.target.value })}
                >
                  <option value="percentage">Percentage</option>
                  <option value="fixed">Fixed PKR</option>
                </select>
                <input
                  className={fieldClass}
                  type="number"
                  min="0.01"
                  step="0.01"
                  placeholder="Discount"
                  value={couponForm.discountValue}
                  onChange={(e) => setCouponForm({ ...couponForm, discountValue: e.target.value })}
                  required
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <input
                  className={fieldClass}
                  type="number"
                  min="0"
                  placeholder="Min order"
                  value={couponForm.minOrderAmount}
                  onChange={(e) => setCouponForm({ ...couponForm, minOrderAmount: e.target.value })}
                />
                <input
                  className={fieldClass}
                  type="number"
                  min="0"
                  placeholder="Max discount"
                  value={couponForm.maxDiscount}
                  onChange={(e) => setCouponForm({ ...couponForm, maxDiscount: e.target.value })}
                />
                <input
                  className={fieldClass}
                  type="number"
                  min="1"
                  step="1"
                  placeholder="Usage limit"
                  value={couponForm.usageLimit}
                  onChange={(e) => setCouponForm({ ...couponForm, usageLimit: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs text-neutral-500 dark:text-neutral-400">
                  Start (optional)
                  <input
                    className={fieldClass}
                    type="datetime-local"
                    value={couponForm.startsAt}
                    onChange={(e) => setCouponForm({ ...couponForm, startsAt: e.target.value })}
                  />
                </label>
                <label className="text-xs text-neutral-500 dark:text-neutral-400">
                  Expiry (optional)
                  <input
                    className={fieldClass}
                    type="datetime-local"
                    value={couponForm.expiresAt}
                    onChange={(e) => setCouponForm({ ...couponForm, expiresAt: e.target.value })}
                  />
                </label>
              </div>
              <button className={buttonClass} disabled={busy}>
                Create coupon
              </button>
            </form>
            <div className="mt-4 space-y-2">
              {(seller.coupons || []).map((coupon) => (
                <div
                  key={coupon._id}
                  className="flex justify-between border-t border-neutral-200 pt-2 text-sm dark:border-neutral-800"
                >
                  <span className="text-neutral-800 dark:text-neutral-200">
                    <b>{coupon.code}</b> · {coupon.discountValue}
                    {coupon.discountType === "percentage" ? "%" : " PKR"}
                    {coupon.usageLimit != null
                      ? ` · ${coupon.usedCount || 0}/${coupon.usageLimit} used`
                      : ""}
                  </span>
                  <button
                    type="button"
                    className="text-red-700 dark:text-red-400"
                    onClick={() => run(() => deleteCoupon(coupon._id), "Coupon deleted.")}
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          </Card>

          <Card title="Create a promotional event">
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  await createEvent(eventForm);
                  setEventForm({
                    productId: "",
                    title: "",
                    description: "",
                    discountPercent: "10",
                    startAt: "",
                    endAt: "",
                  });
                }, "Event created.");
              }}
            >
              <select
                className={fieldClass}
                value={eventForm.productId}
                onChange={(e) => setEventForm({ ...eventForm, productId: e.target.value })}
                required
              >
                <option value="">Choose a product</option>
                {(seller.products || [])
                  .filter((p) => p.status === "active" && !p.isAuction)
                  .map((p) => (
                    <option key={p._id} value={p._id}>
                      {p.title}
                    </option>
                  ))}
              </select>
              <input
                className={fieldClass}
                placeholder="Event title"
                value={eventForm.title}
                onChange={(e) => setEventForm({ ...eventForm, title: e.target.value })}
                required
              />
              <textarea
                className={fieldClass}
                rows="2"
                placeholder="Description"
                value={eventForm.description}
                onChange={(e) => setEventForm({ ...eventForm, description: e.target.value })}
              />
              <input
                className={fieldClass}
                type="number"
                min="1"
                max="90"
                placeholder="Discount %"
                value={eventForm.discountPercent}
                onChange={(e) => setEventForm({ ...eventForm, discountPercent: e.target.value })}
                required
              />
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs text-neutral-500 dark:text-neutral-400">
                  Start
                  <input
                    className={fieldClass}
                    type="datetime-local"
                    value={eventForm.startAt}
                    onChange={(e) => setEventForm({ ...eventForm, startAt: e.target.value })}
                    required
                  />
                </label>
                <label className="text-xs text-neutral-500 dark:text-neutral-400">
                  End
                  <input
                    className={fieldClass}
                    type="datetime-local"
                    value={eventForm.endAt}
                    onChange={(e) => setEventForm({ ...eventForm, endAt: e.target.value })}
                    required
                  />
                </label>
              </div>
              <button className={buttonClass} disabled={busy}>
                Publish event
              </button>
            </form>
            <div className="mt-4 space-y-2">
              {(seller.events || []).map((event) => (
                <div
                  key={event._id}
                  className="flex items-center justify-between border-t border-neutral-200 pt-2 text-sm dark:border-neutral-800"
                >
                  <span className="text-neutral-800 dark:text-neutral-200">
                    {event.title} · {event.discountPercent}%
                  </span>
                  <button
                    type="button"
                    className="text-red-700 dark:text-red-400"
                    onClick={() => run(() => deleteEvent(event._id), "Event deleted.")}
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          </Card>

          <Card title="Request a withdrawal">
            <p className="mb-3 text-sm text-neutral-600 dark:text-neutral-300">
              Available: <b>{money(stats.availableBalance)}</b>. Requests are reviewed by the
              administrator; transfers are handled manually.
            </p>
            <form
              className="space-y-3"
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  await requestWithdrawal({
                    ...withdrawForm,
                    amount: Number(withdrawForm.amount),
                  });
                  setWithdrawForm({ ...withdrawForm, amount: "" });
                }, "Withdrawal request submitted.");
              }}
            >
              <input
                className={fieldClass}
                type="number"
                min="1"
                step="1"
                placeholder="Amount PKR"
                value={withdrawForm.amount}
                onChange={(e) => setWithdrawForm({ ...withdrawForm, amount: e.target.value })}
                required
              />
              <select
                className={fieldClass}
                value={withdrawForm.method}
                onChange={(e) => setWithdrawForm({ ...withdrawForm, method: e.target.value })}
              >
                <option value="bank">Bank transfer</option>
                <option value="easypaisa">Easypaisa</option>
                <option value="jazzcash">JazzCash</option>
              </select>
              <input
                className={fieldClass}
                placeholder="Account title"
                value={withdrawForm.accountTitle}
                onChange={(e) => setWithdrawForm({ ...withdrawForm, accountTitle: e.target.value })}
                required
              />
              <input
                className={fieldClass}
                placeholder="Account / IBAN / wallet number"
                value={withdrawForm.accountNumber}
                onChange={(e) =>
                  setWithdrawForm({ ...withdrawForm, accountNumber: e.target.value })
                }
                required
              />
              <button className={buttonClass} disabled={busy}>
                Request payout
              </button>
            </form>
            <div className="mt-4 space-y-1">
              {(seller.withdrawals || []).map((w) => (
                <p
                  className="border-t border-neutral-200 pt-2 text-xs text-neutral-700 dark:border-neutral-800 dark:text-neutral-300"
                  key={w._id}
                >
                  {money(w.amount)} · {w.method} · <b>{w.status}</b>
                </p>
              ))}
            </div>
          </Card>
        </div>

        <Card title="Your products">
          <div className="space-y-3">
            {(seller.products || []).map((product) => (
              <div
                key={product._id}
                className="flex flex-col justify-between gap-3 border-b border-neutral-200 pb-3 sm:flex-row sm:items-center dark:border-neutral-800"
              >
                <div>
                  <b className="text-neutral-900 dark:text-neutral-100">{product.title}</b>
                  <p className="text-xs text-neutral-500 dark:text-neutral-400">
                    {product.category} · {money(product.price)} · Stock {product.inventory} ·{" "}
                    {product.status}
                  </p>
                </div>
                <div className="flex gap-2">
                  {product.status === "active" && (
                    <button
                      type="button"
                      className="border border-neutral-300 px-3 py-1 text-xs text-neutral-800 hover:border-black dark:border-neutral-700 dark:text-neutral-200 dark:hover:border-white"
                      onClick={() =>
                        setEditingProduct({
                          _id: product._id,
                          title: product.title,
                          description: product.description,
                          price: String(product.price),
                          inventory: String(product.inventory),
                          category: product.category,
                          image: product.image || "",
                        })
                      }
                    >
                      Edit
                    </button>
                  )}
                  <button
                    type="button"
                    className="border border-red-200 px-3 py-1 text-xs text-red-700 dark:border-red-800 dark:text-red-400"
                    onClick={() =>
                      run(async () => {
                        await apiFetch(`/api/products/${product._id}`, { method: "DELETE" });
                        dispatch(archiveCatalogProduct(product._id));
                      }, "Product archived.")
                    }
                  >
                    Archive
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Card>

        {editingProduct && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
            role="dialog"
            aria-modal="true"
            aria-label="Edit product"
          >
            <div className="w-full max-w-lg border border-neutral-200 bg-white p-6 dark:border-neutral-800 dark:bg-neutral-900">
              <div className="mb-4 flex items-center justify-between">
                <h2 className="font-serif text-2xl text-neutral-900 dark:text-neutral-100">
                  Edit product
                </h2>
                <button
                  type="button"
                  onClick={() => setEditingProduct(null)}
                  className="text-sm font-bold text-neutral-500 hover:text-black dark:text-neutral-400 dark:hover:text-white"
                >
                  ✕
                </button>
              </div>
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!editingProduct.category.trim()) {
                    setError("Category cannot be empty");
                    return;
                  }
                  run(async () => {
                    const updated = await updateProduct(editingProduct._id, {
                      title: editingProduct.title,
                      description: editingProduct.description,
                      price: Number(editingProduct.price),
                      inventory: Number(editingProduct.inventory),
                      category: editingProduct.category.trim(),
                      image: editingProduct.image,
                    });
                    dispatch(upsertCatalogProduct(updated));
                    setEditingProduct(null);
                  }, "Product updated.");
                }}
              >
                <input
                  className={fieldClass}
                  placeholder="Product title"
                  value={editingProduct.title}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, title: e.target.value })
                  }
                  required
                />
                <textarea
                  className={fieldClass}
                  rows="3"
                  placeholder="Description"
                  value={editingProduct.description}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, description: e.target.value })
                  }
                  required
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    className={fieldClass}
                    type="number"
                    min="0.01"
                    step="0.01"
                    value={editingProduct.price}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, price: e.target.value })
                    }
                    required
                  />
                  <input
                    className={fieldClass}
                    type="number"
                    min="0"
                    step="1"
                    value={editingProduct.inventory}
                    onChange={(e) =>
                      setEditingProduct({ ...editingProduct, inventory: e.target.value })
                    }
                    required
                  />
                </div>
                <CategoryAutocomplete
                  categories={sellerCategories}
                  value={editingProduct.category}
                  onChange={(nextCategory) =>
                    setEditingProduct({ ...editingProduct, category: nextCategory })
                  }
                  className={fieldClass}
                  required
                />
                <input
                  className={fieldClass}
                  placeholder="Image URL"
                  value={editingProduct.image}
                  onChange={(e) =>
                    setEditingProduct({ ...editingProduct, image: e.target.value })
                  }
                />
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingProduct(null)}
                    className="border border-neutral-300 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-neutral-700 dark:border-neutral-700 dark:text-neutral-300"
                  >
                    Cancel
                  </button>
                  <button type="submit" className={buttonClass} disabled={busy}>
                    Save changes
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        <Card title="Customer orders">
          <div className="space-y-4">
            {(seller.orders || []).length === 0 && (
              <p className="text-sm text-neutral-500 dark:text-neutral-400">No orders yet.</p>
            )}
            {(seller.orders || []).map((order) => {
              const own = order.items || [];
              const current = own[0]?.fulfillmentStatus || "pending";
              const next = { pending: "processing", processing: "shipped", shipped: "delivered" }[
                current
              ];
              return (
                <div
                  key={order._id}
                  className="border-b border-neutral-200 pb-3 dark:border-neutral-800"
                >
                  <div className="flex flex-wrap justify-between gap-2">
                    <b className="text-neutral-900 dark:text-neutral-100">
                      Order #{order._id.slice(-8)}
                    </b>
                    <span className="text-xs text-neutral-500 dark:text-neutral-400">
                      {order.buyer?.name || "Customer"} · {order.paymentStatus}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-neutral-700 dark:text-neutral-300">
                    {own.map((i) => `${i.title} × ${i.quantity}`).join(", ")}
                  </p>
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-xs text-neutral-600 dark:text-neutral-400">
                      Status: {own.map((i) => i.fulfillmentStatus).join(", ")}
                    </span>
                    {next && order.paymentStatus === "paid" && (
                      <button
                        type="button"
                        className={buttonClass}
                        onClick={() =>
                          run(
                            () => updateSellerOrder(order._id, next),
                            `Order status changed to ${next}.`
                          )
                        }
                      >
                        Mark {next}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        <SellerToBuyerConversionCard onCompleted={() => setData(null)} />
      </main>
    );
  }

  if (user?.role === "admin") {
    return <Navigate to="/admin" replace />;
  }

  return (
    <p className="py-12 text-sm text-neutral-500 dark:text-neutral-400">
      No dashboard is available for this account.
    </p>
  );
}

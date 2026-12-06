import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useDispatch } from "react-redux";
import {
  getAdminAuditLogs,
  getAdminCoupons,
  getAdminDashboard,
  getAdminEvents,
  getAdminOrders,
  getAdminProducts,
  getAdminReviews,
  getAdminUsers,
  getAdminWithdrawals,
  getSellerApplications,
  moderateAdminCoupon,
  moderateAdminEvent,
  moderateAdminProduct,
  moderateAdminReview,
  reviewSellerApplication,
  updateUserRole,
  updateUserStatus,
  updateWithdrawalAdmin,
} from "../api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import SellerToBuyerConversionCard from "../components/SellerToBuyerConversionCard.jsx";
import { fetchCatalogue } from "../store/productsSlice.js";

const SECTIONS = [
  { id: "overview", label: "Overview" },
  { id: "users", label: "Users" },
  { id: "applications", label: "Seller Applications" },
  { id: "products", label: "Products & Moderation" },
  { id: "orders", label: "Orders" },
  { id: "withdrawals", label: "Withdrawals" },
  { id: "promotions", label: "Coupons & Events" },
  { id: "reviews", label: "Reviews" },
  { id: "audit", label: "Audit Log" },
];

const money = (value) => `PKR ${Number(value || 0).toLocaleString()}`;
const inputClass = "ui-input";
const btnPrimary = "ui-btn-primary px-3.5 py-2";
const btnOutline = "ui-btn-secondary px-3 py-1.5";
const btnDanger = "ui-btn-danger px-3 py-1.5";

const AdminDashboard = () => {
  const dispatch = useDispatch();
  const { user, logout } = useAuth();
  const { showToast } = useToast();

  const [activeSection, setActiveSection] = useState("overview");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const [dashboard, setDashboard] = useState(null);
  const [users, setUsers] = useState([]);
  const [applications, setApplications] = useState([]);
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);
  const [withdrawals, setWithdrawals] = useState([]);
  const [coupons, setCoupons] = useState([]);
  const [events, setEvents] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  // Filters
  const [userSearch, setUserSearch] = useState("");
  const [userRoleFilter, setUserRoleFilter] = useState("");
  const [userStatusFilter, setUserStatusFilter] = useState("");
  const [productSearch, setProductSearch] = useState("");
  const [productStatusFilter, setProductStatusFilter] = useState("");
  const [orderSearch, setOrderSearch] = useState("");
  const [orderStatusFilter, setOrderStatusFilter] = useState("");
  const [paymentStatusFilter, setPaymentStatusFilter] = useState("");
  const [withdrawalStatusFilter, setWithdrawalStatusFilter] = useState("");
  const [reviewFilter, setReviewFilter] = useState("all");
  const [auditActionFilter, setAuditActionFilter] = useState("");

  // Action inputs / modals
  const [rejectionReasons, setRejectionReasons] = useState({});
  const [payoutInputs, setPayoutInputs] = useState({});
  const [conversionTargetId, setConversionTargetId] = useState(null);
  const [pendingActionDialog, setPendingActionDialog] = useState(null);
  const [actionReason, setActionReason] = useState("");

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const [
        dashData,
        usersData,
        appsData,
        productsData,
        ordersData,
        withdrawalsData,
        couponsData,
        eventsData,
        reviewsData,
        auditData,
      ] = await Promise.all([
        getAdminDashboard(),
        getAdminUsers({ search: userSearch, role: userRoleFilter, status: userStatusFilter }),
        getSellerApplications(),
        getAdminProducts({ search: productSearch, status: productStatusFilter }),
        getAdminOrders({
          search: orderSearch,
          orderStatus: orderStatusFilter,
          paymentStatus: paymentStatusFilter,
        }),
        getAdminWithdrawals({ status: withdrawalStatusFilter }),
        getAdminCoupons(),
        getAdminEvents(),
        getAdminReviews(
          reviewFilter === "reported"
            ? { reported: "true" }
            : reviewFilter === "hidden"
            ? { status: "hidden" }
            : {}
        ),
        getAdminAuditLogs({ action: auditActionFilter }),
      ]);

      setDashboard(dashData);
      setUsers(usersData);
      setApplications(appsData);
      setProducts(productsData);
      setOrders(ordersData);
      setWithdrawals(withdrawalsData);
      setCoupons(couponsData);
      setEvents(eventsData);
      setReviews(reviewsData);
      setAuditLogs(auditData);
    } catch (err) {
      setError(err?.message || "Failed to load admin console");
    } finally {
      setLoading(false);
    }
  }, [
    userSearch,
    userRoleFilter,
    userStatusFilter,
    productSearch,
    productStatusFilter,
    orderSearch,
    orderStatusFilter,
    paymentStatusFilter,
    withdrawalStatusFilter,
    reviewFilter,
    auditActionFilter,
  ]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const runAction = async (fn, successMsg, refreshCatalogueToo = false) => {
    try {
      setBusy(true);
      setError("");
      await fn();
      if (refreshCatalogueToo) {
        dispatch(fetchCatalogue({ force: true }));
      }
      await loadAll();
      showToast(successMsg, "success");
    } catch (err) {
      const msg = err?.message || "Action failed";
      setError(msg);
      showToast(msg, "error");
    } finally {
      setBusy(false);
    }
  };

  const openConfirmDialog = (config) => {
    setActionReason("");
    setPendingActionDialog(config);
  };

  const activeLabel = useMemo(
    () => SECTIONS.find((s) => s.id === activeSection)?.label || "Overview",
    [activeSection]
  );

  if (user?.role !== "admin") {
    return (
      <main className="mx-auto max-w-xl py-14 text-center">
        <div className="glass-surface rounded-2xl border-rose-300/60 p-8 dark:border-rose-900/60">
          <h1 className="ui-page-title">
            Access Denied
          </h1>
          <p className="mt-3 text-sm text-[#5B626E] dark:text-[#A4AAB5]">
            Administrator privileges are required to open the Admin Console.
          </p>
          <Link
            to="/products"
            className="ui-btn-primary mt-6 px-5"
          >
            Return to Storefront
          </Link>
        </div>
      </main>
    );
  }

  const stats = dashboard?.stats || {};

  return (
    <div className="glass-surface min-h-[75vh] overflow-hidden rounded-2xl">
      {/* Admin Top Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-900/8 bg-white/50 px-5 py-4 backdrop-blur-md dark:border-white/8 dark:bg-white/[0.03]">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileNavOpen((prev) => !prev)}
            className="ui-btn-secondary px-3 py-1.5 lg:hidden"
          >
            Menu
          </button>
          <div>
            <p className="ui-eyebrow">
              Admin Console / {activeLabel}
            </p>
            <h1 className="font-serif text-xl sm:text-2xl font-semibold tracking-tight text-[#1E232B] dark:text-[#EFECE6]">
              Marketplace Governance
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span className="glass-subtle rounded-full px-3.5 py-1.5 font-medium text-[#3B4250] dark:text-[#D5D2CA]">
            Admin: {user.name} ({user.email})
          </span>
          <Link to="/products" className={btnOutline}>
            Storefront
          </Link>
          <button type="button" onClick={logout} className={btnOutline}>
            Sign Out
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-[248px_1fr]">
        {/* Admin Sidebar */}
        <aside
          className={`border-b border-stone-900/8 bg-white/35 p-3.5 lg:block lg:border-r lg:border-b-0 dark:border-white/8 dark:bg-white/[0.02] ${
            mobileNavOpen ? "block" : "hidden"
          }`}
        >
          <nav aria-label="Admin sections" className="space-y-1">
            {SECTIONS.map((section) => {
              const active = activeSection === section.id;
              return (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => {
                    setActiveSection(section.id);
                    setMobileNavOpen(false);
                  }}
                  className={`flex w-full items-center justify-between rounded-xl px-3.5 py-2.5 text-left text-xs font-semibold uppercase tracking-wider transition-all ${
                    active
                      ? "bg-[#273647] text-[#F8F7F4] shadow-xs dark:bg-[#E7E4DC] dark:text-[#15181E]"
                      : "text-[#5B626E] hover:bg-stone-900/5 hover:text-[#1F242D] dark:text-[#A4AAB5] dark:hover:bg-white/8 dark:hover:text-[#ECEAE3]"
                  }`}
                >
                  <span>{section.label}</span>
                  {section.id === "applications" && Number(stats.pendingApplications || 0) > 0 && (
                    <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-slate-900">
                      {stats.pendingApplications}
                    </span>
                  )}
                  {section.id === "withdrawals" && Number(stats.pendingWithdrawals || 0) > 0 && (
                    <span className="rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-bold text-slate-900">
                      {stats.pendingWithdrawals}
                    </span>
                  )}
                  {section.id === "reviews" && Number(stats.reportedReviews || 0) > 0 && (
                    <span className="rounded-full bg-rose-500 px-2 py-0.5 text-[10px] font-bold text-white">
                      {stats.reportedReviews}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Content */}
        <section className="min-w-0 p-5 sm:p-6">
          {error && (
            <div className="mb-5 rounded-xl border border-rose-300/80 bg-rose-50/80 p-3.5 text-sm text-rose-800 dark:border-rose-800/60 dark:bg-rose-950/50 dark:text-rose-200">
              {error}
            </div>
          )}

          {loading && !dashboard ? (
            <p className="py-12 text-sm text-[#5B626E] animate-pulse dark:text-[#A4AAB5]">
              Loading administrator dashboard…
            </p>
          ) : (
            <>
              {/* OVERVIEW */}
              {activeSection === "overview" && (
                <div className="space-y-6">
                  <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
                    {[
                      ["Total Users", stats.users],
                      ["Buyers", stats.buyers],
                      ["Approved Sellers", stats.sellers],
                      ["Pending Seller Apps", stats.pendingApplications],
                      ["Active Products", `${stats.activeProducts ?? 0} / ${stats.products ?? 0}`],
                      ["Total Orders", stats.orders],
                      ["Paid Orders", stats.paidOrders],
                      ["Net Revenue (Verified)", money(stats.revenue)],
                      ["Pending Withdrawals", stats.pendingWithdrawals],
                      ["Reported Reviews", stats.reportedReviews],
                    ].map(([label, val]) => (
                      <div
                        key={label}
                        className="glass-subtle rounded-xl p-4"
                      >
                        <p className="ui-eyebrow">
                          {label}
                        </p>
                        <p className="mt-2 font-serif text-xl sm:text-2xl font-semibold text-[#1F242D] dark:text-[#ECEAE3]">
                          {val ?? 0}
                        </p>
                      </div>
                    ))}
                  </div>

                  <p className="text-xs leading-relaxed text-[#5B626E] dark:text-[#A4AAB5]">
                    Revenue reflects verified paid and partially refunded Payment records net of
                    refunds (Gross: {money(stats.grossRevenue)}, Refunded:{" "}
                    {money(stats.refundedTotal)}). Unpaid, cancelled, and fully refunded orders are
                    excluded.
                  </p>

                  <div className="grid gap-6 lg:grid-cols-2">
                    <div className="glass-subtle rounded-xl p-4 sm:p-5">
                      <h2 className="ui-section-title mb-3">
                        Latest Orders
                      </h2>
                      <div className="space-y-2.5 text-xs">
                        {(dashboard?.latestOrders || []).slice(0, 8).map((o) => (
                          <div
                            key={o._id}
                            className="flex justify-between gap-2 border-b border-stone-900/6 pb-2 dark:border-white/6"
                          >
                            <span>
                              <b>#{o._id.slice(-8)}</b> · {o.buyer?.name || "Buyer"}
                            </span>
                            <span className="text-[#4F5663] dark:text-[#B8BDC7]">
                              {money(o.total)} · {o.paymentStatus} · {o.orderStatus}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="glass-subtle rounded-xl p-4 sm:p-5">
                      <h2 className="ui-section-title mb-3">
                        Recent Audit Entries
                      </h2>
                      <div className="space-y-2.5 text-xs">
                        {auditLogs.slice(0, 8).map((entry) => (
                          <div
                            key={entry._id}
                            className="flex justify-between gap-2 border-b border-stone-900/6 pb-2 dark:border-white/6"
                          >
                            <span>
                              <b>{entry.action}</b> · {entry.actorId?.email || entry.actorType}
                            </span>
                            <span className="text-[#7C828D] dark:text-[#8B92A0]">
                              {new Date(entry.createdAt).toLocaleString()}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* USERS */}
              {activeSection === "users" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-2">
                    <input
                      className={`${inputClass} flex-1 min-w-[200px]`}
                      placeholder="Search name, email, or shop…"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                    />
                    <select
                      className={inputClass}
                      value={userRoleFilter}
                      onChange={(e) => setUserRoleFilter(e.target.value)}
                    >
                      <option value="">All roles</option>
                      <option value="buyer">Buyers</option>
                      <option value="seller">Sellers</option>
                      <option value="admin">Admins</option>
                    </select>
                    <select
                      className={inputClass}
                      value={userStatusFilter}
                      onChange={(e) => setUserStatusFilter(e.target.value)}
                    >
                      <option value="">All statuses</option>
                      <option value="active">Active</option>
                      <option value="suspended">Suspended</option>
                    </select>
                  </div>

                  {users.length === 0 ? (
                    <p className="py-8 text-sm text-neutral-500 dark:text-neutral-400">
                      No matching users found.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {users.map((entry) => {
                        const isSelf = String(entry._id) === String(user._id || user.id);
                        const conversions = entry.conversionHistory?.length || 0;
                        return (
                          <article
                            key={entry._id}
                            className="glass-subtle flex flex-col justify-between gap-3 rounded-xl p-4 sm:flex-row sm:items-center"
                          >
                            <div className="space-y-1 text-xs">
                              <div className="flex flex-wrap items-center gap-2">
                                <b className="text-sm font-semibold text-[#1F242D] dark:text-[#ECEAE3]">
                                  {entry.name}
                                </b>
                                <span className="text-[#5B626E] dark:text-[#A4AAB5]">
                                  {entry.email}
                                </span>
                                <span className="rounded-full border border-stone-900/12 px-2.5 py-0.5 text-[10px] font-semibold uppercase dark:border-white/15">
                                  {entry.role}
                                </span>
                                <span
                                  className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${
                                    entry.accountStatus === "suspended"
                                      ? "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                                      : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                                  }`}
                                >
                                  {entry.accountStatus || "active"}
                                </span>
                              </div>
                              <p className="text-neutral-500 dark:text-neutral-400">
                                Joined {new Date(entry.createdAt).toLocaleDateString()} · Seller
                                App: {entry.sellerApplication?.status || "none"}
                                {entry.shopName ? ` · Shop: ${entry.shopName}` : ""}
                                {conversions > 0 ? ` · Seller→Buyer conversions: ${conversions}` : ""}
                              </p>
                            </div>

                            {!isSelf && (
                              <div className="flex flex-wrap items-center gap-2">
                                <select
                                  aria-label={`Role for ${entry.email}`}
                                  className={inputClass}
                                  value={entry.role}
                                  disabled={busy}
                                  onChange={(e) => {
                                    const nextRole = e.target.value;
                                    openConfirmDialog({
                                      title: `Change role to ${nextRole.toUpperCase()}`,
                                      description: `Confirm updating ${entry.email} from ${entry.role} to ${nextRole}.`,
                                      requireReason: false,
                                      onConfirm: (reasonText) =>
                                        runAction(
                                          () => updateUserRole(entry._id, nextRole, reasonText),
                                          `Role updated to ${nextRole}.`
                                        ),
                                    });
                                  }}
                                >
                                  <option value="buyer">Buyer</option>
                                  <option value="seller">Seller</option>
                                  <option value="admin">Admin</option>
                                </select>

                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => {
                                    const nextStatus =
                                      entry.accountStatus === "suspended" ? "active" : "suspended";
                                    openConfirmDialog({
                                      title:
                                        nextStatus === "suspended"
                                          ? "Suspend Account"
                                          : "Reactivate Account",
                                      description: `Confirm changing ${entry.email} account status to ${nextStatus}.`,
                                      requireReason: nextStatus === "suspended",
                                      onConfirm: (reasonText) =>
                                        runAction(
                                          () => updateUserStatus(entry._id, nextStatus, reasonText),
                                          `Account ${nextStatus}.`
                                        ),
                                    });
                                  }}
                                  className={
                                    entry.accountStatus === "suspended" ? btnOutline : btnDanger
                                  }
                                >
                                  {entry.accountStatus === "suspended" ? "Reactivate" : "Suspend"}
                                </button>

                                {entry.role === "seller" && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => setConversionTargetId(entry._id)}
                                    className={btnDanger}
                                  >
                                    Convert to Buyer
                                  </button>
                                )}
                              </div>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* SELLER APPLICATIONS */}
              {activeSection === "applications" && (
                <div className="space-y-3">
                  {applications.length === 0 ? (
                    <p className="py-8 text-sm text-neutral-500 dark:text-neutral-400">
                      No seller applications recorded yet.
                    </p>
                  ) : (
                    applications.map((applicant) => {
                      const appStatus = applicant.sellerApplication?.status || "none";
                      return (
                        <article
                          key={applicant._id}
                          className="glass-subtle flex flex-col justify-between gap-3 rounded-xl p-4 sm:flex-row sm:items-center"
                        >
                          <div className="space-y-1 text-xs">
                            <b className="text-sm text-neutral-900 dark:text-neutral-100">
                              {applicant.sellerApplication?.shopName || applicant.name}
                            </b>{" "}
                            <span className="text-neutral-500 dark:text-neutral-400">
                              ({applicant.name} · {applicant.email})
                            </span>
                            <p className="text-neutral-600 dark:text-neutral-300">
                              Status: <b className="uppercase">{appStatus}</b>
                              {applicant.sellerApplication?.shopDescription
                                ? ` · ${applicant.sellerApplication.shopDescription}`
                                : ""}
                            </p>
                            {applicant.sellerApplication?.reviewedAt && (
                              <p className="text-neutral-500 dark:text-neutral-400">
                                Reviewed{" "}
                                {new Date(applicant.sellerApplication.reviewedAt).toLocaleString()}
                                {applicant.sellerApplication?.reviewedBy?.email
                                  ? ` by ${applicant.sellerApplication.reviewedBy.email}`
                                  : ""}
                              </p>
                            )}
                            {applicant.sellerApplication?.rejectionReason && (
                              <p className="text-red-600 dark:text-red-400">
                                Rejection reason: {applicant.sellerApplication.rejectionReason}
                              </p>
                            )}
                          </div>

                          {appStatus === "pending" && (
                            <div className="flex flex-wrap items-center gap-2">
                              <input
                                type="text"
                                placeholder="Rejection reason"
                                value={rejectionReasons[applicant._id] || ""}
                                onChange={(e) =>
                                  setRejectionReasons((prev) => ({
                                    ...prev,
                                    [applicant._id]: e.target.value,
                                  }))
                                }
                                className={inputClass}
                              />
                              <button
                                type="button"
                                className={btnPrimary}
                                disabled={busy}
                                onClick={() =>
                                  runAction(
                                    () => reviewSellerApplication(applicant._id, "approved"),
                                    "Seller application approved."
                                  )
                                }
                              >
                                Approve
                              </button>
                              <button
                                type="button"
                                className={btnDanger}
                                disabled={busy}
                                onClick={() =>
                                  runAction(
                                    () =>
                                      reviewSellerApplication(
                                        applicant._id,
                                        "rejected",
                                        rejectionReasons[applicant._id] || ""
                                      ),
                                    "Seller application rejected."
                                  )
                                }
                              >
                                Reject
                              </button>
                            </div>
                          )}
                        </article>
                      );
                    })
                  )}
                </div>
              )}

              {/* PRODUCTS & MODERATION */}
              {activeSection === "products" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-2">
                    <input
                      className={`${inputClass} flex-1 min-w-[200px]`}
                      placeholder="Search product title or category…"
                      value={productSearch}
                      onChange={(e) => setProductSearch(e.target.value)}
                    />
                    <select
                      className={inputClass}
                      value={productStatusFilter}
                      onChange={(e) => setProductStatusFilter(e.target.value)}
                    >
                      <option value="">All statuses</option>
                      <option value="active">Active</option>
                      <option value="draft">Draft</option>
                      <option value="inactive">Inactive</option>
                      <option value="archived">Archived</option>
                    </select>
                  </div>

                  {products.length === 0 ? (
                    <p className="py-8 text-sm text-neutral-500 dark:text-neutral-400">
                      No matching products found.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {products.map((p) => (
                        <article
                          key={p._id}
                          className="glass-subtle flex flex-col justify-between gap-3 rounded-xl p-4 sm:flex-row sm:items-center"
                        >
                          <div className="space-y-1 text-xs">
                            <b className="text-sm text-neutral-900 dark:text-neutral-100">
                              {p.title}
                            </b>
                            <p className="text-neutral-500 dark:text-neutral-400">
                              {p.category} · {money(p.price)} · Stock {p.inventory} · Status:{" "}
                              <b>{p.status}</b> · Seller:{" "}
                              {p.seller?.shopName || p.seller?.name || "Unknown"}
                            </p>
                            {p.moderationReason && (
                              <p className="text-amber-700 dark:text-amber-400">
                                Moderation note: {p.moderationReason}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap gap-2">
                            {p.status !== "archived" ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  openConfirmDialog({
                                    title: "Archive Product Listing",
                                    description: `Archive "${p.title}" so it is unpublished from public storefront.`,
                                    requireReason: true,
                                    onConfirm: (reasonText) =>
                                      runAction(
                                        () => moderateAdminProduct(p._id, "archive", reasonText),
                                        "Product archived.",
                                        true
                                      ),
                                  })
                                }
                                className={btnOutline}
                              >
                                Archive
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  runAction(
                                    () =>
                                      moderateAdminProduct(
                                        p._id,
                                        "restore",
                                        "Restored by administrator"
                                      ),
                                    "Product restored.",
                                    true
                                  )
                                }
                                className={btnOutline}
                              >
                                Restore
                              </button>
                            )}

                            <button
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                openConfirmDialog({
                                  title: "Permanently Delete Listing",
                                  description: `Remove prohibited/invalid listing "${p.title}". Historical orders and payments remain intact.`,
                                  requireReason: true,
                                  onConfirm: (reasonText) =>
                                    runAction(
                                      () => moderateAdminProduct(p._id, "delete", reasonText),
                                      "Listing permanently deleted.",
                                      true
                                    ),
                                })
                              }
                              className={btnDanger}
                            >
                              Delete
                            </button>
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* ORDERS (READ-ONLY) */}
              {activeSection === "orders" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap gap-2">
                    <input
                      className={`${inputClass} flex-1 min-w-[200px]`}
                      placeholder="Search order ID, buyer, or seller…"
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                    />
                    <select
                      className={inputClass}
                      value={orderStatusFilter}
                      onChange={(e) => setOrderStatusFilter(e.target.value)}
                    >
                      <option value="">All order statuses</option>
                      <option value="pending_payment">pending_payment</option>
                      <option value="confirmed">confirmed</option>
                      <option value="processing">processing</option>
                      <option value="shipped">shipped</option>
                      <option value="partially_shipped">partially_shipped</option>
                      <option value="delivered">delivered</option>
                      <option value="cancelled">cancelled</option>
                    </select>
                    <select
                      className={inputClass}
                      value={paymentStatusFilter}
                      onChange={(e) => setPaymentStatusFilter(e.target.value)}
                    >
                      <option value="">All payment statuses</option>
                      <option value="unpaid">unpaid</option>
                      <option value="pending">pending</option>
                      <option value="processing">processing</option>
                      <option value="paid">paid</option>
                      <option value="failed">failed</option>
                      <option value="cancelled">cancelled</option>
                      <option value="partially_refunded">partially_refunded</option>
                      <option value="refunded">refunded</option>
                    </select>
                  </div>

                  {orders.length === 0 ? (
                    <p className="py-8 text-sm text-neutral-500 dark:text-neutral-400">
                      No matching orders found.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {orders.map((order) => (
                        <article
                          key={order._id}
                          className="glass-subtle rounded-xl p-4 text-xs"
                        >
                          <div className="flex flex-wrap justify-between gap-2">
                            <div>
                              <b className="text-sm text-neutral-900 dark:text-neutral-100">
                                Order #{order._id.slice(-8)}
                              </b>{" "}
                              <span className="text-neutral-500 dark:text-neutral-400">
                                · Buyer: {order.buyer?.name} ({order.buyer?.email}) ·{" "}
                                {new Date(order.createdAt).toLocaleString()}
                              </span>
                            </div>
                            <div className="font-semibold text-neutral-900 dark:text-neutral-100">
                              {money(order.total)} · Order: {order.orderStatus} · Payment:{" "}
                              {order.paymentStatus}
                            </div>
                          </div>

                          <div className="mt-2 space-y-1 text-neutral-600 dark:text-neutral-300">
                            {(order.items || []).map((item, idx) => (
                              <p key={idx}>
                                {item.title} × {item.quantity} ({money(item.lineTotal)}) · Seller:{" "}
                                {item.sellerName || item.seller?.shopName || item.seller?.name} ·
                                Fulfillment: <b>{item.fulfillmentStatus}</b>
                              </p>
                            ))}
                          </div>

                          {order.payment && (
                            <p className="mt-2 text-neutral-500 dark:text-neutral-400">
                              Payment Ref: {order.payment.reference || order.payment.trackerToken} ·
                              Provider: {order.payment.provider} · Refunded:{" "}
                              {money(order.payment.refundedAmount)}
                            </p>
                          )}
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* WITHDRAWALS */}
              {activeSection === "withdrawals" && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <select
                      className={inputClass}
                      value={withdrawalStatusFilter}
                      onChange={(e) => setWithdrawalStatusFilter(e.target.value)}
                    >
                      <option value="">All statuses</option>
                      <option value="requested">Requested</option>
                      <option value="approved">Approved</option>
                      <option value="paid">Paid</option>
                      <option value="rejected">Rejected</option>
                    </select>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      Bank/Easypaisa/JazzCash payouts are settled manually outside the app before
                      marking Paid.
                    </p>
                  </div>

                  {withdrawals.length === 0 ? (
                    <p className="py-8 text-sm text-neutral-500 dark:text-neutral-400">
                      No withdrawal requests found.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {withdrawals.map((w) => {
                        const inputs = payoutInputs[w._id] || { note: "", ref: "" };
                        return (
                          <article
                            key={w._id}
                            className="glass-subtle flex flex-col justify-between gap-3 rounded-xl p-4 sm:flex-row sm:items-center"
                          >
                            <div className="space-y-1 text-xs">
                              <b className="text-sm text-neutral-900 dark:text-neutral-100">
                                {w.seller?.shopName || w.seller?.name} · {money(w.amount)}
                              </b>
                              <p className="text-neutral-600 dark:text-neutral-300">
                                Method: {w.method} · {w.accountTitle} ({w.accountNumber}) · Status:{" "}
                                <b className="uppercase">{w.status}</b>
                              </p>
                              {w.payoutReference && (
                                <p className="text-emerald-700 dark:text-emerald-400">
                                  Transfer Reference: {w.payoutReference}
                                </p>
                              )}
                              {w.adminNote && (
                                <p className="text-neutral-500 dark:text-neutral-400">
                                  Admin note: {w.adminNote}
                                </p>
                              )}
                            </div>

                            {(w.status === "requested" || w.status === "approved") && (
                              <div className="flex flex-wrap items-center gap-2">
                                <input
                                  type="text"
                                  placeholder={
                                    w.status === "approved"
                                      ? "Manual transfer ref"
                                      : "Note / rejection reason"
                                  }
                                  value={inputs.ref}
                                  onChange={(e) =>
                                    setPayoutInputs((prev) => ({
                                      ...prev,
                                      [w._id]: { ...inputs, ref: e.target.value },
                                    }))
                                  }
                                  className={inputClass}
                                />
                                {w.status === "requested" && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      className={btnPrimary}
                                      onClick={() =>
                                        runAction(
                                          () =>
                                            updateWithdrawalAdmin(w._id, "approved", inputs.ref),
                                          "Withdrawal approved."
                                        )
                                      }
                                    >
                                      Approve
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      className={btnDanger}
                                      onClick={() =>
                                        runAction(
                                          () =>
                                            updateWithdrawalAdmin(
                                              w._id,
                                              "rejected",
                                              inputs.ref || "Rejected by admin"
                                            ),
                                          "Withdrawal rejected."
                                        )
                                      }
                                    >
                                      Reject
                                    </button>
                                  </>
                                )}
                                {w.status === "approved" && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    className={btnPrimary}
                                    onClick={() =>
                                      runAction(
                                        () =>
                                          updateWithdrawalAdmin(
                                            w._id,
                                            "paid",
                                            "Manual transfer completed",
                                            inputs.ref
                                          ),
                                        "Withdrawal marked as paid."
                                      )
                                    }
                                  >
                                    Mark Paid
                                  </button>
                                )}
                              </div>
                            )}
                          </article>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* COUPONS & EVENTS */}
              {activeSection === "promotions" && (
                <div className="grid gap-6 lg:grid-cols-2">
                  <div>
                    <h2 className="ui-section-title mb-3">
                      Seller Coupons ({coupons.length})
                    </h2>
                    <div className="space-y-2.5">
                      {coupons.map((c) => (
                        <div
                          key={c._id}
                          className="glass-subtle flex items-center justify-between gap-2 rounded-xl p-3.5 text-xs"
                        >
                          <div>
                            <b>{c.code}</b> · {c.discountValue}
                            {c.discountType === "percentage" ? "%" : " PKR"} ·{" "}
                            {c.seller?.shopName || c.seller?.name}
                            <p className="text-[#5B626E] dark:text-[#A4AAB5]">
                              {c.isActive ? "Active" : "Disabled"} · Used {c.usedCount || 0}
                              {c.usageLimit ? `/${c.usageLimit}` : ""}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              runAction(
                                () =>
                                  moderateAdminCoupon(
                                    c._id,
                                    !c.isActive,
                                    c.isActive ? "Disabled by admin" : "Re-enabled by admin"
                                  ),
                                c.isActive ? "Coupon disabled." : "Coupon enabled."
                              )
                            }
                            className={c.isActive ? btnDanger : btnOutline}
                          >
                            {c.isActive ? "Disable" : "Enable"}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <h2 className="ui-section-title mb-3">
                      Promotional Events ({events.length})
                    </h2>
                    <div className="space-y-2.5">
                      {events.map((ev) => (
                        <div
                          key={ev._id}
                          className="glass-subtle flex items-center justify-between gap-2 rounded-xl p-3.5 text-xs"
                        >
                          <div>
                            <b>{ev.title}</b> · {ev.discountPercent}% ·{" "}
                            {ev.seller?.shopName || ev.seller?.name}
                            <p className="text-neutral-500 dark:text-neutral-400">
                              {ev.product?.title || "Product removed"} ·{" "}
                              {ev.isActive ? "Active" : "Disabled"}
                            </p>
                          </div>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              runAction(
                                () =>
                                  moderateAdminEvent(
                                    ev._id,
                                    !ev.isActive,
                                    ev.isActive ? "Disabled by admin" : "Re-enabled by admin"
                                  ),
                                ev.isActive ? "Event disabled." : "Event enabled.",
                                true
                              )
                            }
                            className={ev.isActive ? btnDanger : btnOutline}
                          >
                            {ev.isActive ? "Disable" : "Enable"}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {/* REVIEWS */}
              {activeSection === "reviews" && (
                <div className="space-y-4">
                  <select
                    className={inputClass}
                    value={reviewFilter}
                    onChange={(e) => setReviewFilter(e.target.value)}
                  >
                    <option value="all">All Reviews</option>
                    <option value="reported">Reported Only</option>
                    <option value="hidden">Hidden Only</option>
                  </select>

                  {reviews.length === 0 ? (
                    <p className="py-8 text-sm text-neutral-500 dark:text-neutral-400">
                      No reviews match this filter.
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {reviews.map((rev) => (
                        <article
                          key={rev._id}
                          className="glass-subtle flex flex-col justify-between gap-3 rounded-xl p-4 sm:flex-row sm:items-center"
                        >
                          <div className="space-y-1 text-xs">
                            <div className="flex flex-wrap items-center gap-2">
                              <b>{rev.product?.title || rev.productTitleSnapshot || "Product"}</b>
                              <span className="text-amber-600 dark:text-amber-400">
                                {"★".repeat(rev.rating)}
                              </span>
                              <span className="rounded-full border border-stone-900/12 px-2 py-0.5 text-[10px] uppercase dark:border-white/15">
                                {rev.status || "visible"}
                              </span>
                              {rev.reported && (
                                <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold uppercase text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                                  Reported
                                </span>
                              )}
                            </div>
                            <p className="text-neutral-700 dark:text-neutral-300">{rev.comment}</p>
                            <p className="text-neutral-500 dark:text-neutral-400">
                              By {rev.buyer?.name} ({rev.buyer?.email})
                              {rev.reportReason ? ` · Report: ${rev.reportReason}` : ""}
                              {rev.moderationReason ? ` · Moderation: ${rev.moderationReason}` : ""}
                            </p>
                          </div>

                          <div className="flex gap-2">
                            {rev.status !== "hidden" ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  openConfirmDialog({
                                    title: "Hide Review",
                                    description:
                                      "Hide this review from public product listings while preserving audit history.",
                                    requireReason: true,
                                    onConfirm: (reasonText) =>
                                      runAction(
                                        () => moderateAdminReview(rev._id, "hidden", reasonText),
                                        "Review hidden."
                                      ),
                                  })
                                }
                                className={btnDanger}
                              >
                                Hide
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  runAction(
                                    () =>
                                      moderateAdminReview(
                                        rev._id,
                                        "visible",
                                        "Restored by administrator"
                                      ),
                                    "Review restored."
                                  )
                                }
                                className={btnOutline}
                              >
                                Restore
                              </button>
                            )}
                          </div>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* AUDIT LOG */}
              {activeSection === "audit" && (
                <div className="space-y-4">
                  <select
                    className={inputClass}
                    value={auditActionFilter}
                    onChange={(e) => setAuditActionFilter(e.target.value)}
                  >
                    <option value="">All Actions</option>
                    <option value="ADMIN_BOOTSTRAP">ADMIN_BOOTSTRAP</option>
                    <option value="ADMIN_PROMOTED">ADMIN_PROMOTED</option>
                    <option value="USER_ROLE_CHANGED">USER_ROLE_CHANGED</option>
                    <option value="USER_SUSPENDED">USER_SUSPENDED</option>
                    <option value="USER_REACTIVATED">USER_REACTIVATED</option>
                    <option value="SELLER_APP_APPROVED">SELLER_APP_APPROVED</option>
                    <option value="SELLER_APP_REJECTED">SELLER_APP_REJECTED</option>
                    <option value="SELLER_CONVERTED_TO_BUYER">SELLER_CONVERTED_TO_BUYER</option>
                    <option value="PRODUCT_ARCHIVED">PRODUCT_ARCHIVED</option>
                    <option value="PRODUCT_RESTORED">PRODUCT_RESTORED</option>
                    <option value="PRODUCT_DELETED">PRODUCT_DELETED</option>
                    <option value="WITHDRAWAL_UPDATED">WITHDRAWAL_UPDATED</option>
                    <option value="COUPON_MODERATED">COUPON_MODERATED</option>
                    <option value="EVENT_MODERATED">EVENT_MODERATED</option>
                    <option value="REVIEW_MODERATED">REVIEW_MODERATED</option>
                  </select>

                  {auditLogs.length === 0 ? (
                    <p className="py-8 text-sm text-neutral-500 dark:text-neutral-400">
                      No audit log records found.
                    </p>
                  ) : (
                    <div className="space-y-2 text-xs">
                      {auditLogs.map((log) => (
                        <article
                          key={log._id}
                          className="glass-subtle rounded-xl p-3.5"
                        >
                          <div className="flex flex-wrap justify-between gap-2">
                            <span>
                              <b className="text-neutral-900 dark:text-neutral-100">{log.action}</b>{" "}
                              · Target: {log.targetType} ({String(log.targetId || "").slice(-8)})
                            </span>
                            <span className="text-neutral-500 dark:text-neutral-400">
                              {new Date(log.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <p className="mt-1 text-neutral-600 dark:text-neutral-300">
                            Actor: {log.actorId?.email || log.actorType} ({log.actorType})
                            {log.reason ? ` · Reason: ${log.reason}` : ""}
                          </p>
                        </article>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </section>
      </div>

      {/* Confirmation dialog for role / moderation / suspension */}
      {pendingActionDialog && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label={pendingActionDialog.title}
        >
          <div className="glass-modal w-full max-w-md rounded-2xl p-6">
            <h3 className="ui-section-title">
              {pendingActionDialog.title}
            </h3>
            <p className="mt-2 text-xs leading-relaxed text-[#5B626E] dark:text-[#A4AAB5]">
              {pendingActionDialog.description}
            </p>
            <div className="mt-4">
              <label className="ui-eyebrow mb-1.5 block">
                Reason {pendingActionDialog.requireReason ? "(required)" : "(optional)"}
              </label>
              <input
                type="text"
                className={`${inputClass} w-full`}
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                placeholder="Record reason for audit log"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingActionDialog(null)}
                className={btnOutline}
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  busy || (pendingActionDialog.requireReason && !actionReason.trim())
                }
                onClick={async () => {
                  const fn = pendingActionDialog.onConfirm;
                  setPendingActionDialog(null);
                  await fn(actionReason.trim());
                }}
                className={btnPrimary}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin-initiated Seller-to-Buyer conversion using exact same safe modal */}
      {conversionTargetId && (
        <SellerToBuyerConversionCard
          targetUserId={conversionTargetId}
          compactModalOnly
          onCloseModal={() => setConversionTargetId(null)}
          onCompleted={loadAll}
        />
      )}
    </div>
  );
};

export default AdminDashboard;

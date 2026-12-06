import { useCallback, useEffect, useState } from "react";
import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";
import {
  convertSellerToBuyer,
  convertSellerToBuyerAdmin,
  getAdminSellerConversionPreview,
  getSellerConversionPreview,
} from "../api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useCart } from "../context/CartContext.jsx";
import { useToast } from "../context/ToastContext.jsx";
import { fetchCatalogue } from "../store/productsSlice.js";

const REQUIRED_PHRASE = "CONVERT TO BUYER";

const DEFAULT_WARNING =
  "IMPORTANT: Converting your Seller account into a Buyer account will permanently delete ALL product listings belonging to your shop, including active, inactive, draft, and auction listings. Your public shop will be closed and all seller-only management privileges will be removed. This action cannot automatically be undone. Your completed order history, payment records, refunds, reviews/history where applicable, and personal buyer account information will be preserved. You must complete outstanding seller obligations before converting your account.";

const SellerToBuyerConversionCard = ({
  targetUserId = null,
  onCompleted = null,
  compactModalOnly = false,
  onCloseModal = null,
}) => {
  const isAdminMode = Boolean(targetUserId);
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const { refreshUser } = useAuth();
  const { loadCart } = useCart();
  const { showToast } = useToast();

  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [modalStep, setModalStep] = useState(compactModalOnly ? 1 : 0); // 0 = closed, 1 = summary, 2 = final confirmation
  const [confirmationChecked, setConfirmationChecked] = useState(false);
  const [confirmationPhrase, setConfirmationPhrase] = useState("");
  const [reason, setReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadPreview = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const data = isAdminMode
        ? await getAdminSellerConversionPreview(targetUserId)
        : await getSellerConversionPreview();
      setPreview(data);
    } catch (err) {
      setError(err?.message || "Could not load account conversion details");
    } finally {
      setLoading(false);
    }
  }, [isAdminMode, targetUserId]);

  useEffect(() => {
    loadPreview();
  }, [loadPreview]);

  const resetModal = () => {
    setConfirmationChecked(false);
    setConfirmationPhrase("");
    setReason("");
    setModalStep(0);
    if (onCloseModal) onCloseModal();
  };

  const handleConfirmConversion = async (e) => {
    e.preventDefault();
    if (submitting) return;
    if (!confirmationChecked || confirmationPhrase.trim() !== REQUIRED_PHRASE) return;

    try {
      setSubmitting(true);
      setError("");
      const payload = {
        confirmationChecked: true,
        confirmationPhrase: confirmationPhrase.trim(),
        reason: reason.trim(),
      };

      if (isAdminMode) {
        await convertSellerToBuyerAdmin(targetUserId, payload);
        showToast("Seller account permanently converted to Buyer.", "success");
        dispatch(fetchCatalogue({ force: true }));
        resetModal();
        if (onCompleted) await onCompleted();
      } else {
        await convertSellerToBuyer(payload);
        await refreshUser();
        await loadCart().catch(() => {});
        dispatch(fetchCatalogue({ force: true }));
        showToast(
          "Your account has been converted to Buyer. All shop product listings were permanently deleted.",
          "success"
        );
        resetModal();
        if (onCompleted) await onCompleted();
        navigate("/products", { replace: true });
      }
    } catch (err) {
      setError(err?.message || "Account conversion failed");
    } finally {
      setSubmitting(false);
    }
  };

  const warningText = preview?.warningText || DEFAULT_WARNING;
  const totalProducts = preview?.totalProducts ?? 0;
  const blockers = preview?.blockers || [];
  const canConvert = Boolean(preview?.canConvert);

  const modalContent = modalStep > 0 && (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Convert Seller Account to Buyer"
    >
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto border border-red-300 bg-white p-6 shadow-xl dark:border-red-800 dark:bg-neutral-900">
        <div className="flex items-start justify-between gap-4 border-b border-neutral-200 pb-4 dark:border-neutral-800">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-widest text-red-700 dark:text-red-400">
              {modalStep === 1 ? "Step 1 of 2 · Conversion Review" : "Step 2 of 2 · Final Confirmation"}
            </p>
            <h3 className="mt-1 font-serif text-2xl text-neutral-900 dark:text-neutral-100">
              Switch to Buyer Account
            </h3>
          </div>
          <button
            type="button"
            onClick={resetModal}
            disabled={submitting}
            aria-label="Close conversion dialog"
            className="text-sm font-bold text-neutral-500 hover:text-black dark:text-neutral-400 dark:hover:text-white"
          >
            ✕
          </button>
        </div>

        {/* Non-dismissible warning repeated inside confirmation dialog */}
        <div className="mt-4 border border-red-300 bg-red-50 p-4 text-xs leading-relaxed text-red-900 dark:border-red-800 dark:bg-red-950/70 dark:text-red-200">
          <p className="font-bold uppercase tracking-wider">Permanent Data Loss Warning</p>
          <p className="mt-1.5">{warningText}</p>
          <p className="mt-2 font-bold">
            {totalProducts} product listing{totalProducts === 1 ? "" : "s"} will be permanently deleted.
          </p>
        </div>

        {error && (
          <div className="mt-4 border border-red-300 bg-red-50 p-3 text-xs font-medium text-red-800 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200">
            {error}
          </div>
        )}

        {modalStep === 1 && (
          <div className="mt-5 space-y-4">
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-950">
                <span className="text-neutral-500 dark:text-neutral-400">Account</span>
                <p className="mt-1 font-semibold text-neutral-900 dark:text-neutral-100">
                  {preview?.user?.email}
                </p>
              </div>
              <div className="border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-950">
                <span className="text-neutral-500 dark:text-neutral-400">New Account Type</span>
                <p className="mt-1 font-semibold text-neutral-900 dark:text-neutral-100">
                  Buyer (Shop Closed)
                </p>
              </div>
              <div className="border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-950">
                <span className="text-neutral-500 dark:text-neutral-400">Products to Delete</span>
                <p className="mt-1 font-semibold text-red-700 dark:text-red-400">
                  {totalProducts} total ({preview?.activeProducts ?? 0} active,{" "}
                  {(preview?.draftProducts ?? 0) + (preview?.inactiveProducts ?? 0)} draft/inactive)
                </p>
              </div>
              <div className="border border-neutral-200 bg-neutral-50 p-3 dark:border-neutral-800 dark:bg-neutral-950">
                <span className="text-neutral-500 dark:text-neutral-400">Coupons &amp; Events</span>
                <p className="mt-1 font-semibold text-neutral-900 dark:text-neutral-100">
                  {preview?.activeCouponsCount ?? 0} coupons disabled ·{" "}
                  {preview?.activeEventsCount ?? 0} events removed
                </p>
              </div>
            </div>

            {blockers.length > 0 && (
              <div className="border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
                <p className="font-bold uppercase tracking-wider">
                  Unresolved Seller Obligations (Blocking Conversion)
                </p>
                <ul className="mt-2 list-disc space-y-1 pl-4">
                  {blockers.map((b) => (
                    <li key={b.code}>{b.message}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex justify-end gap-3 border-t border-neutral-200 pt-4 dark:border-neutral-800">
              <button
                type="button"
                onClick={resetModal}
                className="border border-neutral-300 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-neutral-700 dark:border-neutral-700 dark:text-neutral-300"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!canConvert || loading}
                onClick={() => setModalStep(2)}
                className="bg-red-700 px-4 py-2 text-xs font-bold uppercase tracking-wider text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-40"
              >
                Continue to Final Confirmation
              </button>
            </div>
          </div>
        )}

        {modalStep === 2 && (
          <form onSubmit={handleConfirmConversion} className="mt-5 space-y-4">
            <label className="flex items-start gap-2.5 text-xs text-neutral-800 dark:text-neutral-200 cursor-pointer">
              <input
                type="checkbox"
                checked={confirmationChecked}
                onChange={(e) => setConfirmationChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0"
              />
              <span>
                I understand that all my seller product listings will be permanently deleted.
              </span>
            </label>

            <div>
              <label
                htmlFor="conversion-phrase"
                className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-neutral-600 dark:text-neutral-300"
              >
                Type <code className="font-mono text-red-700 dark:text-red-400">{REQUIRED_PHRASE}</code> to confirm
              </label>
              <input
                id="conversion-phrase"
                type="text"
                value={confirmationPhrase}
                onChange={(e) => setConfirmationPhrase(e.target.value)}
                placeholder={REQUIRED_PHRASE}
                className="w-full border border-neutral-300 bg-white px-3 py-2 font-mono text-sm text-neutral-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
                autoComplete="off"
              />
            </div>

            <div>
              <label
                htmlFor="conversion-reason"
                className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-neutral-500 dark:text-neutral-400"
              >
                Reason (optional, saved to audit log)
              </label>
              <input
                id="conversion-reason"
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Closing shop / switching to personal buying"
                className="w-full border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900 dark:border-neutral-700 dark:bg-neutral-950 dark:text-neutral-100"
              />
            </div>

            <div className="flex flex-wrap justify-between gap-3 border-t border-neutral-200 pt-4 dark:border-neutral-800">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setModalStep(1)}
                className="border border-neutral-300 px-4 py-2 text-xs font-semibold uppercase tracking-wider text-neutral-700 dark:border-neutral-700 dark:text-neutral-300"
              >
                Back
              </button>
              <button
                type="submit"
                disabled={
                  submitting ||
                  !confirmationChecked ||
                  confirmationPhrase.trim() !== REQUIRED_PHRASE
                }
                className="bg-red-700 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {submitting
                  ? "Converting & Deleting Products…"
                  : "Permanently Delete Products & Convert to Buyer"}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );

  if (compactModalOnly) {
    return modalContent;
  }

  return (
    <section className="border-2 border-red-200 bg-white p-6 dark:border-red-900/70 dark:bg-neutral-900">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-widest text-red-700 dark:text-red-400">
            Account Type / Account Management · Destructive Zone
          </p>
          <h2 className="mt-1 font-serif text-2xl text-neutral-900 dark:text-neutral-100">
            Switch to Buyer Account
          </h2>
        </div>
        {preview && (
          <span className="border border-neutral-300 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-neutral-700 dark:border-neutral-700 dark:text-neutral-300">
            Current Type: Seller ({preview.user?.shopStatus || "active"})
          </span>
        )}
      </div>

      {loading ? (
        <p className="mt-4 text-sm text-neutral-500 dark:text-neutral-400">
          Loading seller account summary…
        </p>
      ) : (
        <>
          {preview && (
            <div className="mt-5 grid gap-3 sm:grid-cols-4">
              <div className="border border-neutral-200 bg-neutral-50 p-3 text-xs dark:border-neutral-800 dark:bg-neutral-950">
                <span className="text-neutral-500 dark:text-neutral-400">Shop Name</span>
                <p className="mt-1 font-semibold text-neutral-900 dark:text-neutral-100">
                  {preview.user?.shopName}
                </p>
              </div>
              <div className="border border-neutral-200 bg-neutral-50 p-3 text-xs dark:border-neutral-800 dark:bg-neutral-950">
                <span className="text-neutral-500 dark:text-neutral-400">Total Listings</span>
                <p className="mt-1 font-semibold text-neutral-900 dark:text-neutral-100">
                  {totalProducts}
                </p>
              </div>
              <div className="border border-neutral-200 bg-neutral-50 p-3 text-xs dark:border-neutral-800 dark:bg-neutral-950">
                <span className="text-neutral-500 dark:text-neutral-400">Active / Draft-Inactive</span>
                <p className="mt-1 font-semibold text-neutral-900 dark:text-neutral-100">
                  {preview.activeProducts} /{" "}
                  {(preview.draftProducts || 0) + (preview.inactiveProducts || 0)}
                </p>
              </div>
              <div className="border border-neutral-200 bg-neutral-50 p-3 text-xs dark:border-neutral-800 dark:bg-neutral-950">
                <span className="text-neutral-500 dark:text-neutral-400">Blockers</span>
                <p
                  className={`mt-1 font-semibold ${
                    blockers.length > 0
                      ? "text-amber-700 dark:text-amber-400"
                      : "text-emerald-700 dark:text-emerald-400"
                  }`}
                >
                  {blockers.length > 0 ? `${blockers.length} unresolved` : "None"}
                </p>
              </div>
            </div>
          )}

          {/* Persistent non-dismissible warning */}
          <div
            role="alert"
            className="mt-5 border border-red-300 bg-red-50 p-4 text-xs leading-relaxed text-red-900 dark:border-red-800 dark:bg-red-950/60 dark:text-red-200"
          >
            <p className="font-bold uppercase tracking-wider">Permanent Deletion Warning</p>
            <p className="mt-1.5">{warningText}</p>
            <p className="mt-2 font-bold">
              {totalProducts} product listing{totalProducts === 1 ? "" : "s"} will be permanently deleted.
            </p>
          </div>

          {blockers.length > 0 && (
            <div className="mt-4 border border-amber-300 bg-amber-50 p-4 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200">
              <p className="font-bold uppercase tracking-wider">
                Complete These Obligations Before Converting
              </p>
              <ul className="mt-2 list-disc space-y-1 pl-4">
                {blockers.map((b) => (
                  <li key={b.code}>{b.message}</li>
                ))}
              </ul>
            </div>
          )}

          {error && (
            <p className="mt-4 text-xs font-medium text-red-700 dark:text-red-400">{error}</p>
          )}

          <div className="mt-5 flex justify-end">
            <button
              type="button"
              onClick={() => {
                setError("");
                loadPreview();
                setModalStep(1);
              }}
              className="border border-red-700 bg-red-700 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white transition-colors hover:bg-red-800 dark:border-red-600 dark:bg-red-600 dark:hover:bg-red-700"
            >
              Switch to Buyer Account
            </button>
          </div>
        </>
      )}

      {modalContent}
    </section>
  );
};

export default SellerToBuyerConversionCard;

import { useToast } from "../context/ToastContext.jsx";

const ToastContainer = () => {
  const { toasts, dismissToast } = useToast();

  if (!toasts.length) return null;

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="fixed bottom-5 right-5 z-[60] flex w-full max-w-sm flex-col gap-2 px-4 sm:px-0 pointer-events-none"
    >
      {toasts.map((toast) => {
        const toneClass =
          toast.type === "error"
            ? "border-rose-300/80 bg-rose-50/90 text-rose-900 dark:border-rose-800/70 dark:bg-rose-950/90 dark:text-rose-100"
            : toast.type === "success"
            ? "border-emerald-300/80 bg-emerald-50/90 text-emerald-950 dark:border-emerald-800/70 dark:bg-emerald-950/90 dark:text-emerald-100"
            : "border-stone-900/12 bg-white/88 text-[#1F242D] dark:border-white/12 dark:bg-[#191D25]/90 dark:text-[#ECEAE3]";

        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-medium backdrop-blur-xl shadow-lg transition-all ${toneClass}`}
          >
            <span>{toast.message}</span>
            <div className="flex items-center gap-2 shrink-0">
              {toast.actionLabel && toast.onAction && (
                <button
                  type="button"
                  onClick={() => {
                    toast.onAction();
                    dismissToast(toast.id);
                  }}
                  className="rounded-lg border border-current px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider hover:opacity-80"
                >
                  {toast.actionLabel}
                </button>
              )}
              <button
                type="button"
                onClick={() => dismissToast(toast.id)}
                aria-label="Dismiss notification"
                className="flex h-6 w-6 items-center justify-center rounded-full font-semibold opacity-70 transition-colors hover:bg-black/5 hover:opacity-100 dark:hover:bg-white/10"
              >
                ✕
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
};

export default ToastContainer;

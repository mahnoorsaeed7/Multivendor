import React, { useMemo } from "react";
import { Routes, Route, Link, NavLink } from "react-router-dom";
import { useAuth } from "./context/AuthContext.jsx";
import { useApp } from "./context/AppContext.jsx";
import { useCart } from "./context/CartContext.jsx";
import { useTheme } from "./context/ThemeContext.jsx";
import GoogleLoginButton from "./components/GoogleLoginButton.jsx";
import CartDrawer from "./components/CartDrawer.jsx";
import ToastContainer from "./components/ToastContainer.jsx";
import { apiFetch } from "./api.js";

import Products from "./pages/Products.jsx";
import ProductDetails from "./pages/ProductDetails.jsx";
import Cart from "./pages/Cart.jsx";
import Checkout from "./pages/Checkout.tsx";
import Orders from "./pages/Orders.tsx";
import PaymentResult from "./pages/PaymentResult.tsx";
import Dashboard from "./pages/Dashboard.jsx";
import AdminDashboard from "./pages/AdminDashboard.jsx";
import Profile from "./pages/Profile.jsx";
import Messages from "./pages/Messages.jsx";
import Wishlist from "./pages/Wishlist.jsx";

const App = () => {
  const { user, loading, handleLogin, logout } = useAuth();
  const { setCartOpen } = useApp();
  const { cart } = useCart();
  const { theme, toggleTheme } = useTheme();

  const canUseCart = user?.role === "buyer" || user?.role === "seller";

  // Derived state: count unique products in cart (not total item quantities)
  const uniqueCartCount = useMemo(() => {
    if (!Array.isArray(cart?.items)) return 0;
    const uniqueIds = new Set();
    for (const item of cart.items) {
      const productId = item?.product?._id || item?.product;
      if (productId) {
        uniqueIds.add(String(productId));
      }
    }
    return uniqueIds.size;
  }, [cart]);

  if (loading) {
    return (
      <main className="flex h-screen items-center justify-center">
        <div className="glass-surface rounded-2xl px-8 py-5">
          <p className="font-serif text-base tracking-wide text-[#5B626E] animate-pulse dark:text-[#A4AAB5]">
            Loading Multivendor...
          </p>
        </div>
      </main>
    );
  }

  const navLinkClass = ({ isActive }) =>
    isActive
      ? "rounded-full bg-[#273647]/10 px-3 py-1.5 text-[#1F242D] dark:bg-white/12 dark:text-[#ECEAE3]"
      : "rounded-full px-3 py-1.5 text-[#5B626E] transition-colors hover:bg-stone-900/5 hover:text-[#1F242D] dark:text-[#A4AAB5] dark:hover:bg-white/8 dark:hover:text-[#ECEAE3]";

  return (
    <div className="flex min-h-screen flex-col font-sans text-[#1F242D] antialiased transition-colors dark:text-[#ECEAE3]">
      <header className="glass-header sticky top-0 z-30">
        <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="font-serif text-lg sm:text-xl font-semibold tracking-tight text-[#1E232B] transition-opacity hover:opacity-80 dark:text-[#EFECE6]"
          >
            Multivendor Marketplace
          </Link>

          <div className="flex flex-wrap items-center gap-2 sm:gap-4">
            {user && (
              <nav className="flex flex-wrap items-center gap-1 text-xs font-semibold tracking-wide sm:gap-1.5 sm:text-[13px]">
                <NavLink to="/products" className={navLinkClass}>
                  Products
                </NavLink>
                {user.role === "admin" ? (
                  <NavLink to="/admin" className={navLinkClass}>
                    Admin
                  </NavLink>
                ) : (
                  <NavLink to="/dashboard" className={navLinkClass}>
                    Dashboard
                  </NavLink>
                )}
                <NavLink to="/wishlist" className={navLinkClass}>
                  Wishlist
                </NavLink>
                <NavLink to="/messages" className={navLinkClass}>
                  Messages
                </NavLink>
                <NavLink to="/profile" className={navLinkClass}>
                  Profile
                </NavLink>
                {user.role === "buyer" && (
                  <NavLink to="/orders" className={navLinkClass}>
                    Orders
                  </NavLink>
                )}
                {canUseCart && (
                  <button
                    type="button"
                    onClick={() => setCartOpen(true)}
                    aria-label="Open shopping cart"
                    className="flex items-center gap-1.5 rounded-full px-3 py-1.5 font-semibold text-[#5B626E] transition-colors hover:bg-stone-900/5 hover:text-[#1F242D] dark:text-[#A4AAB5] dark:hover:bg-white/8 dark:hover:text-[#ECEAE3]"
                  >
                    Cart
                    {uniqueCartCount > 0 && (
                      <span
                        data-testid="cart-badge-count"
                        className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#273647] px-1.5 text-[10px] font-bold text-[#F8F7F4] dark:bg-[#E7E4DC] dark:text-[#15181E]"
                      >
                        {uniqueCartCount}
                      </span>
                    )}
                  </button>
                )}
              </nav>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
              className="rounded-full border border-stone-900/12 bg-white/70 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#434A57] backdrop-blur-sm transition-all hover:border-stone-900/25 hover:bg-white dark:border-white/12 dark:bg-white/5 dark:text-[#D5D2CA] dark:hover:border-white/25 dark:hover:bg-white/10"
            >
              {theme === "dark" ? "Light" : "Dark"}
            </button>

            {user && (
              <div className="flex items-center gap-2.5 border-l border-stone-900/10 pl-3 dark:border-white/10 sm:pl-4">
                {user.avatar ? (
                  <img
                    src={user.avatar}
                    alt={user.name}
                    className="h-8 w-8 rounded-full border border-stone-900/10 object-cover shadow-xs dark:border-white/15"
                  />
                ) : (
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#EFECE5] text-xs font-semibold text-[#273647] dark:bg-white/10 dark:text-[#ECEAE3]">
                    {user.name?.charAt(0)?.toUpperCase() || "U"}
                  </div>
                )}
                <button
                  type="button"
                  onClick={logout}
                  className="rounded-full px-2.5 py-1 text-xs font-semibold tracking-wide text-[#5B626E] transition-colors hover:bg-stone-900/5 hover:text-[#1F242D] dark:text-[#A4AAB5] dark:hover:bg-white/8 dark:hover:text-[#ECEAE3]"
                >
                  Logout
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        {!user ? (
          <section className="glass-surface mx-auto mt-14 max-w-md rounded-2xl p-8 sm:p-10 text-center">
            <p className="ui-eyebrow">Welcome</p>
            <h2 className="mt-2 font-serif text-2xl sm:text-3xl font-semibold tracking-tight text-[#1E232B] dark:text-[#EFECE6]">
              Sign in to Marketplace
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-[#5B626E] dark:text-[#A4AAB5]">
              Sign in to browse, buy products, and explore live auctions from top vendors.
            </p>

            <div className="mt-8 flex flex-col items-center gap-3.5">
              <GoogleLoginButton onSuccess={handleLogin} />

              {import.meta.env.DEV &&
                ["buyer", "seller"].map((role) => (
                  <button
                    key={role}
                    type="button"
                    onClick={async () => {
                      try {
                        const result = await apiFetch("/api/auth/mock-login", {
                          method: "POST",
                          body: JSON.stringify({ role }),
                        });
                        handleLogin(result.user);
                      } catch (error) {
                        console.error("Mock login error:", error);
                      }
                    }}
                    className="ui-btn-secondary w-full py-3 tracking-widest"
                  >
                    Mock Login ({role})
                  </button>
                ))}
            </div>
          </section>
        ) : (
          <Routes>
            <Route path="/" element={<Products />} />
            <Route path="/products" element={<Products />} />
            <Route path="/products/:id" element={<ProductDetails />} />
            <Route path="/cart" element={<Cart />} />
            <Route path="/checkout" element={<Checkout />} />
            <Route path="/orders" element={<Orders />} />
            <Route path="/payments/success" element={<PaymentResult />} />
            <Route path="/payments/cancel" element={<PaymentResult />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/admin" element={<AdminDashboard />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/messages" element={<Messages />} />
            <Route path="/wishlist" element={<Wishlist />} />
          </Routes>
        )}
      </main>

      <footer className="border-t border-stone-900/8 bg-white/60 py-6 text-center text-xs text-[#6B7280] backdrop-blur-md dark:border-white/8 dark:bg-[#161920]/65 dark:text-[#9CA3AF]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 sm:px-6 lg:px-8">
          <span className="font-serif text-sm font-medium text-[#1F242D] dark:text-[#ECEAE3]">
            Multivendor Marketplace
          </span>
          <span>Secure Safepay Checkout · Real-Time Messaging · Verified Sellers</span>
        </div>
      </footer>

      {canUseCart && <CartDrawer />}
      <ToastContainer />
    </div>
  );
};

export default App;

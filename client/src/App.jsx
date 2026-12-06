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
      <main className="flex h-screen items-center justify-center bg-[#FBFBFA] dark:bg-[#0B0B0D]">
        <p className="font-serif text-lg tracking-wide text-neutral-500 animate-pulse dark:text-neutral-400">
          Loading Multivendor...
        </p>
      </main>
    );
  }

  const navLinkClass = ({ isActive }) =>
    isActive
      ? "border-b border-black pb-1 text-black dark:border-white dark:text-white"
      : "pb-1 text-neutral-500 hover:text-black dark:text-neutral-400 dark:hover:text-white";

  return (
    <div className="flex min-h-screen flex-col bg-[#FBFBFA] font-sans text-[#1A1A1A] antialiased transition-colors dark:bg-[#0B0B0D] dark:text-neutral-100">
      <header className="sticky top-0 z-30 border-b border-neutral-200 bg-white/95 backdrop-blur dark:border-neutral-800 dark:bg-neutral-950/95">
        <div className="mx-auto flex min-h-16 max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-2 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="font-serif text-xl font-semibold tracking-tight text-neutral-900 hover:opacity-85 dark:text-neutral-100"
          >
            Multivendor Marketplace
          </Link>

          <div className="flex flex-wrap items-center gap-4 sm:gap-6">
            {user && (
              <nav className="flex flex-wrap items-center gap-4 text-xs font-semibold uppercase tracking-wider sm:gap-6 sm:text-sm">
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
                    className="flex items-center gap-1.5 pb-1 font-semibold uppercase text-neutral-500 hover:text-black dark:text-neutral-400 dark:hover:text-white"
                  >
                    Cart
                    {uniqueCartCount > 0 && (
                      <span
                        data-testid="cart-badge-count"
                        className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-black px-1 text-[10px] font-bold text-white dark:bg-white dark:text-neutral-950"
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
              className="border border-neutral-300 bg-neutral-50 px-2.5 py-1.5 text-[11px] font-bold uppercase tracking-wider text-neutral-700 transition-colors hover:border-black hover:text-black dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200 dark:hover:border-white dark:hover:text-white"
            >
              {theme === "dark" ? "☀ Light" : "☾ Dark"}
            </button>

            {user && (
              <div className="flex items-center gap-3 border-l border-neutral-200 pl-4 dark:border-neutral-800 sm:pl-6">
                {user.avatar ? (
                  <img
                    src={user.avatar}
                    alt={user.name}
                    className="h-8 w-8 rounded-full border border-neutral-200 object-cover dark:border-neutral-700"
                  />
                ) : (
                  <div className="flex h-8 w-8 items-center justify-center rounded-full bg-neutral-100 text-xs font-bold text-neutral-800 dark:bg-neutral-800 dark:text-neutral-100">
                    {user.name?.charAt(0)?.toUpperCase() || "U"}
                  </div>
                )}
                <button
                  type="button"
                  onClick={logout}
                  className="text-xs font-bold uppercase tracking-wider text-neutral-500 hover:text-black dark:text-neutral-400 dark:hover:text-white"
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
          <section className="mx-auto mt-16 max-w-md border border-neutral-200 bg-white p-8 text-center shadow-sm dark:border-neutral-800 dark:bg-neutral-900">
            <h2 className="font-serif text-3xl tracking-tight text-neutral-900 dark:text-neutral-100">
              Welcome
            </h2>
            <p className="mt-3 text-sm text-neutral-500 dark:text-neutral-400">
              Sign in to browse, buy products, and explore live auctions from top vendors.
            </p>

            <div className="mt-8 flex flex-col items-center gap-4">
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
                    className="w-full border border-neutral-300 py-3 text-xs font-bold uppercase tracking-widest text-neutral-800 hover:bg-neutral-100 dark:border-neutral-700 dark:text-neutral-100 dark:hover:bg-neutral-800"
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

      <footer className="border-t border-neutral-200 bg-white py-6 text-center text-xs text-neutral-500 dark:border-neutral-800 dark:bg-neutral-950 dark:text-neutral-400">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 sm:px-6 lg:px-8">
          <span className="font-serif text-sm text-neutral-800 dark:text-neutral-200">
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

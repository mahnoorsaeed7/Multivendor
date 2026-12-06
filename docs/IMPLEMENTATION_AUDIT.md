# Implementation Audit & Baseline Report

**Date:** 2026-12-05  
**Branch:** `feature/rtk-socket-payments-fixes` (created from `main` at `d905903`, preserving all existing modified and untracked workspace files)  
**Environment:** Node.js `v24.13.0`, npm `v11.6.2`, Windows (x64)

---

## 1. Current Workspace & Git Baseline

At audit time, `git status` on `main` contained uncommitted modifications across `client/` and `server/`, plus untracked feature files (`Checkout.tsx`, `Orders.tsx`, `PaymentResult.tsx`, `orderController.js`, `paymentController.js`, `services/safepay.js`, `docs/*`, etc.). All existing modifications and untracked files were preserved untouched.

### Baseline Automated Checks (Run Before Any Edits)

| Check | Command | Result | Notes |
|---|---|---|---|
| Backend syntax | `cd server && npm run check` | **PASSED** (42 `.js` files, 0 failures) | Verified via `scripts/checkSyntax.js` |
| Backend integration tests | `cd server && npm test` | **PASSED** (12/12 subtests in `tests/api.test.js`) | Ran against `MongoMemoryReplSet` (MongoDB `8.2.6`, `MOCK_EXTERNAL_SERVICES=true`) |
| Frontend lint | `cd client && npm run lint` | **PASSED with warnings** (0 errors, 16 warnings) | `oxlint` warnings for `react/only-export-components`, `react/set-state-in-effect`, `react-hooks/exhaustive-deps` |
| Frontend build | `cd client && npm run build` | **PASSED** (42 modules, 1.23s) | Vite `8.2.2` + Tailwind CSS `4.3.3` |

---

## 2. Actual Architecture Discovered

### 2.1 Frontend (`client/`)

- **Entry & Provider Nesting** (`client/src/main.jsx`):
  - `React.StrictMode` → `AuthProvider` → `CartProvider` → `AppProvider` → `BrowserRouter` → `App`.
  - No Redux store exists yet (`@reduxjs/toolkit` and `react-redux` are not installed).
  - No `ThemeContext` or `SocketContext` exists yet.
- **Contexts**:
  - `AuthContext.jsx`: Restores session via `GET /api/auth/me`, manages `user`, `loading`, `handleLogin`, `logout`, `refreshUser`.
  - `CartContext.jsx`: Syncs cart from `GET /api/cart` when `user` changes (after `authLoading` completes), provides `addItem`, `updateItem`, `removeItem`, `emptyCart`, `loadCart`.
  - `AppContext.jsx`: Manages `wishlist` (synced with `/api/profile/wishlist` when signed in, `localStorage` fallback when logged out), `followedVendors` (`localStorage`-only, no backend persistence), and `cartOpen` drawer state.
- **API Layer** (`client/src/api.js`):
  - Centralizes credentialed `fetch` (`credentials: "include"`) against `VITE_API_URL` (`http://localhost:5000`) and exposes named helpers for products, cart, orders, payments, profile, wishlist, bids, reviews, seller dashboard, coupons, events, withdrawals, conversations/messages, and admin actions.
- **Layout & Pages**:
  - `App.jsx`: Renders top `<header>` navigation, login screen (Google OAuth + dev-only mock login buttons), and `<Routes>` for `/`, `/products`, `/products/:id`, `/cart`, `/checkout`, `/orders`, `/payments/success`, `/payments/cancel`, `/dashboard`, `/profile`, `/messages`, `/wishlist`.
  - **Cart Drawer**: Currently mounted **only** inside `client/src/pages/Products.jsx` (lines 739–847), NOT in `App.jsx`. Uses `window.location.href = "/checkout"` instead of React Router `navigate`.
  - **Cart Badge** (`App.jsx` lines 26–29): Computes `cart.items.reduce((sum, item) => sum + item.quantity, 0)` (total quantity instead of unique products).
  - **Toast Feedback**: None exists. `ProductCard.jsx` contains a `// We can use a custom toast...` comment and only logs errors to `console.error`.
  - **Products Page** (`Products.jsx`): Fetches products and public events into local component `useState`, filters via `useMemo`, renders `ProductCard`, Top Rated Vendors tab, Live Auctions tab, and Storefront modal.
  - **Messaging** (`Messages.jsx`): Uses 5-second `setInterval` polling over REST (`/api/conversations/:id/messages`). No Socket.IO client.
  - **Theme/CSS** (`client/src/index.css`, `client/index.html`): Light-only `#FBFBFA` / `#1A1A1A` tokens and hardcoded light classes (`bg-white`, `bg-neutral-50`, `text-neutral-900`, `border-neutral-200`) throughout all pages/components. `App.css` appears to be unused Vite starter CSS.

### 2.2 Backend (`server/`)

- **Startup & Server** (`server/server.js`, `server/config/db.js`):
  - Express `5.2.1` + Mongoose `9.9.1`.
  - `server/server.js` line 10 calls top-level `await connectDB()` **before** `startServer()`, which also calls `await connectDB()`.
  - `startServer()` uses `app.listen(PORT)` directly rather than `http.createServer(app)`.
  - CORS configured with `origin` allowlist (`process.env.CLIENT_URL`) and `credentials: true`.
  - `express.raw({ type: "application/json", limit: "1mb" })` is mounted on `/api/payments/webhook` **before** `express.json()`.
- **Auth & Roles** (`middleware/authenticate.js`, `middleware/authorize.js`, `controllers/authController.js`, `models/User.js`):
  - JWT stored in HTTP-only cookie named `session`, signed with `SESSION_SECRET` (`{ userId }`, 7d expiry).
  - Google OAuth verified via `google-auth-library` (or base64url mock when `MOCK_EXTERNAL_SERVICES=true`). Dev-only `POST /api/auth/mock-login` disabled in production.
  - Roles: `["buyer", "seller", "admin"]`.
- **Models & Controllers**:
  - `User.js`: `rating` defaults to `5.0`, `reviewCount` defaults to `0`. No `followedVendors` field. No `sellerApplication` status field.
  - `Product.js`: `rating` defaults to `5.0`, no `reviewCount` field, no `categoryKey` normalized field.
  - `Coupon.js`: Has `seller`, `code` (unique uppercase), `discountType`, `discountValue`, `minOrderAmount`, `maxDiscount`, `expiresAt`, `isActive`. Missing `startsAt`, `usageLimit`, `usedCount`.
  - `Order.js`: Has `items` (with per-item `fulfillmentStatus`), `subtotal`, `total`, `discount`, `promotionalDiscount`, `couponCode`, `orderStatus`, `paymentStatus`, `inventoryReleased`. Missing `couponSnapshot` and `"processing"`/`"cancelled"` in `paymentStatus` enum.
  - `Payment.js`: `provider` enum `["safepay"]`, `status` enum `["created", "pending", "paid", "failed", "cancelled", "partially_refunded", "refunded"]` (missing `"processing"`).
  - `WebhookEvent.js`: Stores unique `eventId`, `eventType`, `payload`, `receivedAt`, `processedAt`.
  - `Conversation.js` & `Message.js`: Stores participants, optional product reference, `lastMessage`, `lastMessageAt`, message `sender`, `text`, `readAt`.
  - `safepay.js` & `paymentController.js`: Uses `@sfpy/node-core@0.3.5`.

---

## 3. Confirmed Problems & Gaps

1. **Safepay SDK Method Mismatch (Critical Runtime Bug)** (`server/controllers/paymentController.js` lines 207 & 212):
   - Installed `@sfpy/node-core@0.3.5` exposes `gateway.client.passport.create()` and `gateway.checkout.createCheckoutUrl({ env, tbt, tracker, source, redirect_url, cancel_url })`.
   - Current code calls `gateway.auth.passport.create()` (`gateway.auth.passport` is `undefined`) and `gateway.checkouts.payment.create({ environment, ... })` (`gateway.checkouts` is `undefined`). Live Safepay session creation crashes at runtime with a `TypeError` caught into a generic 502.
   - Additionally, `getPaymentStatus` queries `reporter.payments.fetch(tracker)` and exposes `safepayState`, but never reconciles `TRACKER_ENDED` / `TRACKER_CANCELLED` when webhooks are delayed, and `PaymentResult.tsx` keeps polling 30s even on `/payments/cancel`.
   - `Order.paymentStatus` and `Payment.status` enums are slightly misaligned (`"created"`/`"unpaid"`, missing `"processing"` and `"cancelled"` on `Order.paymentStatus`; `payment.cancelled` webhook sets `order.paymentStatus = "failed"` instead of `"cancelled"`).
2. **Stripe Feasibility Assessment (Pakistan Constraint)**:
   - Official Stripe global availability (`https://stripe.com/global`) does **not** support Pakistan for standard Stripe merchant accounts or Stripe Connect platform accounts.
   - `server/.env` has Safepay credentials only and no Stripe credentials.
   - Per requirements, Safepay remains the sole active payment gateway; Stripe is documented as blocked by country eligibility rather than implemented as a fake or unusable checkout path.
3. **Cart Drawer Scoped to `Products.jsx`**:
   - Opening the cart from Header while on `/messages`, `/profile`, `/orders`, `/wishlist`, `/dashboard`, or `/products/:id` sets `cartOpen = true` in `AppContext`, but nothing renders the drawer outside `Products.jsx`.
4. **Cart Badge Counts Total Quantities (`App.jsx` line 28)**:
   - Sums `item.quantity` instead of counting unique product IDs.
5. **No Add-to-Cart Toast Feedback**:
   - `ProductCard.jsx` has no toast notification on add success/quantity increase/error.
6. **Coupon Gaps**:
   - `Coupon.js` lacks `startsAt`, `usageLimit`, `usedCount`.
   - `validateCoupon` (`GET /api/coupons/:code`) does not check `startsAt`, `usageLimit`, or cart/seller eligibility, and `Checkout.tsx` provides no inline coupon validation preview button.
   - `Order` does not store a structured `couponSnapshot` (seller, discount type/value, eligible subtotal).
7. **No Redux Toolkit Store**:
   - Catalogue products and public events live in local `Products.jsx` state; updates in `Dashboard.jsx` or bids in `ProductDetails.jsx` do not share centralized catalogue state.
8. **No Socket.IO Real-Time Transport**:
   - `Messages.jsx` polls REST every 5 seconds; `server.js` uses `app.listen()` with no WebSocket server.
9. **Fake Default 5.0 Ratings**:
   - `Product.js` and `User.js` default `rating: 5.0` with `0` reviews; `ProductCard.jsx` and `Products.jsx` fall back to `5.0` even when `reviewCount === 0`. `createReview` also sets `User.rating`/`reviewCount` from only one product's reviews rather than across all of the seller's products.
10. **Product Image Cropping (`object-cover`)**:
    - `ProductCard.jsx`, `ProductDetails.jsx`, auction cards, and cart drawer thumbnails use `object-cover`, cropping product photography.
11. **Left Price Slider Bug (`Products.jsx` lines 30, 132, 400–406)**:
    - Hardcoded `priceSlider = 500` and `max="500"` hides all products priced over PKR 500 on initial page load and cannot reach higher-priced items.
12. **Top-Rated Vendor Card Squished Layout (`Products.jsx` line 341)**:
    - Parent container keeps `lg:grid-cols-[240px_1fr]` when `activeTab === "vendors"` hides the `<aside>`, forcing `<main>` into the narrow `240px` left column on desktop.
13. **Self-Following Allowed & Local-Only Follow State**:
    - `AppContext.jsx` stores `followedVendors` only in `localStorage`; sellers can follow their own store in both `Products.jsx` and `ProductDetails.jsx`, and there is no backend enforcement.
14. **No Seller Category Autocomplete & Case-Sensitive Categories**:
    - `Dashboard.jsx` uses a plain text `<input>` for create and `window.prompt()` for edit; no seller-scoped category suggestions API exists.
    - `Product.js` has no normalized `categoryKey`; `"electronics"`, `"Electronics"`, and `"ELECTRONICS"` render as separate filters in `Products.jsx`.
15. **Insecure Seller Onboarding (`marketplaceController.js` lines 14–21)**:
    - `POST /api/become-seller` immediately sets `req.user.role = "seller"` without admin approval.
16. **No Dark Mode**:
    - Hardcoded light backgrounds/text across `index.css`, `App.jsx`, and all 11 pages + components.

---

## 4. Features Already Implemented Correctly (Preserved)

- Google OAuth ID token verification + JWT HTTP-only `session` cookie + dev-only `mock-login` (`authController.js`, `utils/google.js`, `authenticate.js`).
- Cart inventory validation and idempotent cart creation (`cartController.js`, `CartContext.jsx`).
- Optional coupon input on `Checkout.tsx` (no `required` attribute; empty coupon proceeds without error) and server-side MongoDB transaction checkout with event discounts (`orderController.js`).
- Safepay raw-body webhook middleware before `express.json()` (`server.js`), constant-time HMAC-SHA256 (timestamped) & HMAC-SHA512 (legacy) verification, and `WebhookEvent` deduplication (`paymentController.js`).
- Verified-purchase review gating (paid + delivered order line required) (`marketplaceController.js`).
- Per-seller order item scoping and sequential fulfillment transitions (`orderController.js`).
- Backend auction bidding with self-bid prevention and post-bid term lock (`productController.js`).
- Non-destructive `seedDemoData.js`.

---

## 5. Planned Dependencies

- **Client (`client/`)**: `@reduxjs/toolkit`, `react-redux`, `socket.io-client`
- **Server (`server/`)**: `socket.io`

*(Note: `stripe` is NOT installed because Stripe does not support Pakistan merchant accounts and no Stripe account/credentials exist in this workspace.)*

---

## 6. Runnable Verification Scope in This Workspace

- `server`: `npm run check` (`node --check` on all `.js` files) and `npm test` (`node --test tests/*.test.js` using `MongoMemoryReplSet`, Supertest, and `socket.io-client` multi-client socket tests + mocked Safepay tests).
- `client`: `npm run lint` (`oxlint`), `npm run build` (`vite build`), and unit/store tests (`node --test` or Vitest/Node test runner for Redux slices and utility logic).
- **Cannot run live**: Live Safepay sandbox/production transactions or live Stripe transactions without live merchant credentials / public webhook tunnel (will be explicitly reported as NOT RUN where applicable).

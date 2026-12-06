# Case Study: Multi-vendor E-commerce Marketplace

## Project objective

Evolve the existing MERN multi-vendor e-commerce marketplace by cleanly integrating **Redux Toolkit** alongside **React Context**, adding **Socket.IO** real-time buyer–seller messaging on the existing Express HTTP server, resolving **Safepay** checkout SDK and payment-state bugs (plus evaluating Stripe feasibility for Pakistan), and fixing cart, coupon, product UI, seller governance, and dark-mode gaps without breaking existing functionality.

---

## Architectural upgrades delivered

### 1. Redux Toolkit + React Context Without Duplication
- **Redux Toolkit (`client/src/store/`)** owns shared marketplace catalogue state (`items`, `events`, `status`, `error`, `lastFetchedAt`) and synchronizes auction bids and seller product edits across `Products.jsx`, `ProductDetails.jsx`, and `Dashboard.jsx`.
- **React Context (`client/src/context/`)** retains responsibility for cross-cutting services and user-scoped state: `AuthContext` (session/JWT cookie), `CartContext` (server cart + toast triggers), `AppContext` (wishlist, vendor follows, global `cartOpen`), `SocketContext` (authenticated Socket.IO lifecycle), `ThemeContext` (light/dark persistence), and `ToastContext`.

### 2. Authenticated Socket.IO Messaging
- `server/server.js` creates one `node:http` server, mounts Socket.IO (`services/socket.js`), and listens once.
- Handshake middleware verifies the existing HTTP-only `session` JWT cookie via `SESSION_SECRET` and `User` lookup, rejecting unauthenticated connections.
- `conversation:join` validates `Conversation` participant membership before joining `conversation:<id>`.
- Messages remain persisted authoritatively via `POST /api/conversations/:id/messages` before `message:new` and `conversation:updated` are broadcast, with REST catch-up on reconnect.

### 3. Safepay Payment Fix & Stripe Feasibility
- Audit of `@sfpy/node-core@0.3.5` revealed `paymentController.js` was calling non-existent SDK properties (`gateway.auth.passport.create()` and `gateway.checkouts.payment.create()`). Replacing them with `gateway.client.passport.create()` and `gateway.checkout.createCheckoutUrl({ env, tbt, tracker, source, redirect_url, cancel_url })` resolves hosted checkout session initialization.
- Canonical internal payment states (`pending`, `processing`, `paid`, `failed`, `cancelled`, `partially_refunded`, `refunded`) are enforced across `Payment`, `Order`, webhooks, reporter reconciliation, and `PaymentResult.tsx`.
- **Stripe Assessment:** Pakistan is not supported on Stripe's official country list (`stripe.com/global`) for standard merchant accounts or Stripe Connect platforms, and no Stripe account credentials exist. Safepay therefore remains the sole active payment gateway rather than shipping an unusable Stripe checkout.

### 4. Cart, Coupons, Product UI, Seller Rules & Dark Mode
- Moved `CartDrawer` to the global layout (`App.jsx`), changed header badge to count unique products, and added post-confirmation toast feedback.
- Extended `Coupon` with `startsAt`, `usageLimit`, `usedCount`, and `Order.couponSnapshot`; shared `server/utils/coupons.js` enforces multi-seller isolation and authoritative server totals.
- Replaced fake `5.0` zero-review defaults with `0` (`No reviews yet`), switched product images to `object-contain`, fixed the hardcoded `500` price slider cap, fixed the `lg:grid-cols-[240px_1fr]` vendor-tab squishing bug, prevented self-following on frontend & backend, added case-insensitive `categoryKey` normalization + seller-scoped `CategoryAutocomplete`, enforced admin approval for seller onboarding, and implemented a full FOUC-free light/dark theme token system across all pages.

---

## Verification & Known Boundaries
- Backend syntax check (`46` files), `19` backend integration tests (`MongoMemoryReplSet` + Supertest + `socket.io-client` + mocked Safepay SDK), `oxlint` (`0` errors), `6` frontend Redux/cart unit tests, and `vite build` (`87` modules) all ran and passed after the final code changes.
- Live Safepay sandbox transactions with a public webhook tunnel and interactive browser click-throughs were not executed in the CLI environment (`NOT RUN` in `docs/TEST_RESULTS.md`).

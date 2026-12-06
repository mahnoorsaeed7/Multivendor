# Architecture and API

## Design

The project preserves its two-app `client/` + `server/` MERN structure and combines **Redux Toolkit** and **React Context** with a strict non-overlapping responsibility boundary:

### Frontend State Boundary (`client/src/`)
- **Redux Toolkit (`store/index.js`, `store/productsSlice.js`)**:
  - Owns shared marketplace catalogue data: active `items`, public promotional `events`, `status` (`idle | loading | succeeded | failed`), `error`, `lastFetchedAt`.
  - Uses `createAsyncThunk` (`fetchCatalogue`, `submitProductBid`) reusing `api.js` helpers, plus synchronous updates (`applyAuctionBid`, `upsertCatalogProduct`, `archiveCatalogProduct`) so `Products.jsx`, `ProductDetails.jsx`, and `Dashboard.jsx` share one catalogue source of truth without duplicate fetches or non-serializable values.
- **React Context (`context/`)**:
  - `AuthContext`: authenticated `user`, session restoration (`GET /api/auth/me`), login, logout.
  - `CartContext`: database-backed cart synchronization following `AuthContext`, cart mutations (`addItem`, `updateItem`, `removeItem`, `emptyCart`), and post-confirmation toast triggers.
  - `AppContext`: wishlist synchronization, persisted vendor follow state (`PUT /api/profile/follow/:sellerId`), and global `cartOpen` drawer state.
  - `SocketContext`: authenticated `socket.io-client` instance and `connected` status nested inside `AuthProvider`, disconnecting immediately on logout.
  - `ThemeContext`: light/dark preference persisted in `localStorage` with `prefers-color-scheme` fallback and FOUC-prevention bootstrap in `client/index.html`.
  - `ToastContext`: lightweight notification queue rendered by `ToastContainer.jsx`.

### Backend (`server/`)
- **Single HTTP + Socket.IO Server (`server.js`, `services/socket.js`)**:
  - `createHttpServer()` wraps the Express app in one `node:http` server, attaches Socket.IO (`socket.io` v4) with credentialed CORS, and `startServer()` listens once.
  - Socket handshakes authenticate using the exact same HTTP-only `session` JWT cookie and `User` lookup as `middleware/authenticate.js`.
  - Clients must emit `conversation:join` to join `conversation:<id>` rooms; the server verifies `Conversation` participant membership before joining.
  - `POST /api/conversations/:id/messages` persists messages to MongoDB first, updates conversation metadata, and only then emits `message:new` (to `conversation:<id>`) and `conversation:updated` (to `user:<participantId>`). REST history reload on reconnect recovers any missed messages.

---

## Backend Routes & Socket Events

| Prefix | Key operations | Access |
|---|---|---|
| `/api/auth` | Google login, current session, logout, dev mock login (buyer/seller only; admin blocked) | Mixed |
| `/api/products` | Browse, read, seller products, `GET /api/products/my/categories`, create/edit/archive, auction bid | Public / Buyer / Seller |
| `/api/cart` | Read, add, update, remove, clear | Signed-in buyer / seller |
| `/api/orders` | Create and view buyer orders; seller order list and per-seller fulfillment | Buyer / Seller |
| `/api/payments` | Create Safepay session, read/reconcile status, receive raw signed webhook | Buyer / Public webhook |
| `/api/profile` | Profile, addresses, wishlist, `PUT /api/profile/follow/:sellerId`, seller-to-buyer preview & conversion | Signed-in user / Seller |
| `/api/become-seller` | Submit seller application (`status: "pending"`) | Signed-in buyer |
| `/api/seller/...` | Shop dashboard, coupons, events, withdrawals | Approved seller |
| `/api/coupons/:code` & `/api/coupons/preview` | Coupon lookup & server-side cart discount preview | Signed-in user / Buyer |
| `/api/events` | Active public promotional events | Public |
| `/api/reviews` & `/api/products/:id/reviews` | Verified-purchase review creation, review reporting (`POST /api/reviews/:id/report`), and visible review read | Buyer / Signed-in / Public |
| `/api/conversations` | Buyer–seller conversation inbox and messages | Participants |
| `/api/admin/...` | Dedicated admin API: overview metrics, users/roles/status, seller applications, product moderation, orders, withdrawals, coupons, events, reviews, audit logs | Admin |

Socket.IO events:
- Client → Server: `conversation:join` (`{ conversationId }`, ack), `conversation:leave` (`{ conversationId }`, ack).
- Server → Client: `message:new` (`{ conversationId, message }`), `conversation:updated` (`{ conversationId, lastMessage, lastMessageAt }`).

---

## Checkout, Coupons, and Payments

1. `POST /api/orders` opens a MongoDB replica-set transaction, re-reads product prices/inventory, applies active `Event` discounts, and evaluates an optional `couponCode` via `server/utils/coupons.js`.
2. Coupon validation enforces `isActive`, `startsAt`, `expiresAt`, `usageLimit` (atomic `$inc` on `usedCount`), `minOrderAmount`, seller-scoped line matching (handling multi-seller carts without discounting other sellers' items), `maxDiscount`, and non-negative total clamping. A full `couponSnapshot` is saved on the `Order`.
3. `POST /api/payments/:orderId` creates a `Payment` record with unique internal reference (`PAY-...`) and initializes Safepay (`@sfpy/node-core@0.3.5`) via `payments.session.setup`, `client.passport.create`, and `checkout.createCheckoutUrl`.
4. Canonical payment statuses (`pending`, `processing`, `paid`, `failed`, `cancelled`, `partially_refunded`, `refunded`) stay synchronized between `Payment` and `Order`.
5. `POST /api/payments/webhook` preserves the raw body via `express.raw()` before `express.json()`, verifies HMAC-SHA256 (`X-SFPY-TIMESTAMP` + `X-SFPY-SIGNATURE`) and legacy HMAC-SHA512 signatures in constant time, deduplicates by `WebhookEvent.eventId`, and restores inventory + coupon usage once on failed/cancelled transitions.
6. Visiting `/payments/success` alone never marks a payment `paid`; `GET /api/payments/status/:tracker` confirms from the database (or via Safepay's `reporter.payments.fetch` when live keys are configured and the webhook hasn't arrived yet).

### Stripe Feasibility Assessment
- Official Stripe Global Availability (`https://stripe.com/global`) does **not** support Pakistan for opening a standard Stripe merchant account or a Stripe Connect platform.
- No Stripe account or credentials exist in this project's environment.
- Therefore, Safepay remains the sole active payment provider; Stripe is not enabled or mocked as a live checkout rail, and seller payouts continue to use the admin-approved withdrawal request workflow with manual bank/Easypaisa/JazzCash settlement.

---

## Category Normalization, Ratings & Seller Governance

- **Categories:** `Product` normalizes `category` (trimmed, collapsed whitespace) and stores a lowercased `categoryKey` in a `pre("validate")` hook. Seller autocomplete queries `GET /api/products/my/categories` scoped to the authenticated seller.
- **Ratings:** Both `Product` and `User` default to `rating: 0, reviewCount: 0`. UI components display `"No reviews yet"` when `reviewCount === 0` rather than a default `5.0`. `createReview` recalculates product averages and seller-wide averages across all of a seller's products.
- **Seller Onboarding:** `POST /api/become-seller` creates a `pending` `sellerApplication` without changing `role`. Only `PATCH /api/admin/seller-applications/:id` (admin-only) can approve (`role = "seller"`) or reject (`status = "rejected"` with optional reason).
- **Self-Follow Prevention:** `PUT /api/profile/follow/:sellerId` rejects `sellerId === req.user._id`, and the UI replaces Follow with `"Your Store"` / `"Your Listing"` for the owner.

---

## Seller-to-Buyer Conversion, First-Admin CLI Bootstrap & Dedicated Admin Dashboard

- **First-Admin Bootstrap (`server/services/adminBootstrap.js`, `server/scripts/bootstrapAdmin.js`):**
  - `POST /api/auth/mock-login` rejects `role === "admin"` (`403`) and Google OAuth always creates new users as `"buyer"`.
  - No public admin registration or `ADMIN_EMAIL` auto-promotion exists.
  - The first administrator can only be promoted via the interactive backend CLI (`npm run admin:bootstrap`), which verifies that zero admins exist, the target account exists, is `active` and `emailVerified`, requires typing `PROMOTE THIS ACCOUNT TO FIRST ADMIN`, and records an `ADMIN_BOOTSTRAP` `AuditLog`.
- **Seller-to-Buyer Account Conversion (`server/services/sellerConversion.js`):**
  - `GET /api/profile/seller-conversion/preview` returns exact database counts (`totalProducts`, `activeProducts`, `draftOrInactiveProducts`, `couponsCount`, `eventsCount`) and unresolved seller obligation blockers (unfulfilled paid/processing orders, in-flight pending payments, pending/approved-unpaid withdrawals, active auctions with bids).
  - `POST /api/profile/seller-conversion` requires `confirmUnderstanding: true` and `confirmationPhrase === "CONVERT TO BUYER"`. Inside a MongoDB replica-set transaction, it permanently deletes all seller `Product` documents, disables seller coupons (`isActive: false`), removes seller events, cleans active carts/wishlists/follows referencing deleted products or shop, sets `user.role = "buyer"`, clears shop status/seller application, preserves historical `Order`/`Payment`/`Review`/`Withdrawal`/`Conversation` snapshots, and writes a `SELLER_CONVERTED_TO_BUYER` `AuditLog`.
- **Dedicated Admin Dashboard (`client/src/pages/AdminDashboard.jsx`, `server/controllers/adminController.js`):**
  - Mounted at `/admin` (separated from Seller `/dashboard` which redirects admins to `/admin`).
  - Backed by `authenticate` + `authorize("admin")` routes for overview net revenue (`Payment`-based net paid minus refunded amounts), user role/status governance (blocking self-demotion/self-suspension and protecting the last remaining active admin), seller onboarding approvals, product archive/restore/permanent delete, read-only order/payment drilldown, withdrawal review with manual `payoutReference`, coupon/event moderation, review moderation (plus `POST /api/reviews/:id/report`), and filterable `AuditLog` history.

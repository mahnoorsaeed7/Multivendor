# Eshop — Multi-Vendor Marketplace

A React + Express + MongoDB multi-vendor e-commerce marketplace featuring **Redux Toolkit** catalogue state, **React Context** application services, **Socket.IO** real-time buyer–seller messaging, **Safepay** hosted checkout and signed webhooks, Google OAuth / JWT HTTP-only cookie authentication, **CLI-only first-admin bootstrap**, a dedicated **`/admin` governance dashboard**, **atomic seller-to-buyer account conversion**, and full light/dark mode.

---

## Architecture Summary

- **Redux Toolkit (`client/src/store/`)**: Manages shared marketplace catalogue products, live promotional events, loading/error states, auction bid updates, and seller product create/update/archive synchronization.
- **React Context (`client/src/context/`)**:
  - `AuthContext`: Session restoration (`GET /api/auth/me`), login, logout.
  - `CartContext`: Server-synced cart state and post-confirmation toast notifications.
  - `AppContext`: Wishlist sync, persisted vendor following, and global cart drawer toggle.
  - `SocketContext`: Authenticated Socket.IO connection tied to `AuthContext`.
  - `ThemeContext`: Persistent light/dark theme with system preference fallback and FOUC prevention.
  - `ToastContext`: Global toast notifications.
- **Socket.IO (`server/services/socket.js`)**: Attached to the single Express `node:http` server (`server/server.js`). Authenticates via the HTTP-only `session` JWT cookie, authorizes `conversation:join` against MongoDB `Conversation` participants, and broadcasts `message:new` only after REST persistence succeeds.
- **Payments (`server/services/safepay.js`, `server/controllers/paymentController.js`)**:
  - Uses `@sfpy/node-core@0.3.5` (`payments.session.setup`, `client.passport.create`, `checkout.createCheckoutUrl`) with raw-body webhook signature verification (`X-SFPY-SIGNATURE` HMAC-SHA256 + timestamp / legacy HMAC-SHA512), `WebhookEvent` idempotency, and canonical payment statuses (`pending`, `processing`, `paid`, `failed`, `cancelled`, `partially_refunded`, `refunded`).
  - **Stripe status:** Not enabled. Pakistan is not supported by Stripe for direct merchant accounts or Stripe Connect platforms (`https://stripe.com/global`), and no Stripe credentials exist. Safepay remains the active payment gateway.

---

## Package Installation & Dependencies

- **Client (`client/`)**: Added `@reduxjs/toolkit`, `react-redux`, `socket.io-client`.
- **Server (`server/`)**: Added `socket.io`, plus `socket.io-client` (`devDependencies` for multi-client automated socket tests).

---

## Environment Configuration

### Backend (`server/.env`)
Copy `server/.env.example` to `server/.env`:
```env
NODE_ENV=development
PORT=5000
MONGO_URI=<MongoDB replica-set URI>
CLIENT_URL=http://localhost:5173
SESSION_SECRET=<at-least-32-character-secret>
GOOGLE_CLIENT_ID=<Google OAuth web client ID>

SAFEPAY_API_KEY=<Safepay merchant API key>
SAFEPAY_SECRET_KEY=<Safepay merchant secret key>
SAFEPAY_WEBHOOK_SECRET=<Safepay webhook signing secret>
SAFEPAY_ENV=sandbox
```
*(No Stripe environment keys are required or used.)*

### Frontend (`client/.env`)
Copy `client/.env.example` to `client/.env`:
```env
VITE_API_URL=http://localhost:5000
VITE_GOOGLE_CLIENT_ID=<same Google OAuth web client ID>
```

---

## Windows PowerShell Run & Test Commands

### Run Backend
```powershell
cd .\server
npm install
npm run check
npm run dev
```

### Run Frontend (new PowerShell window)
```powershell
cd .\client
npm install
npm run build
npm run dev
```

### Optional Data Helpers & First-Admin Bootstrap (from `server/`)
```powershell
# Optional idempotent demo data seed & category backfill
npm run seed
node scripts/backfillMarketplace.js

# One-time First Administrator promotion (when 0 admins exist in MongoDB)
# 1. Sign in via Google OAuth (or create your verified buyer account) in the app first
# 2. Run the interactive CLI and type confirmation phrase: PROMOTE THIS ACCOUNT TO FIRST ADMIN
npm run admin:bootstrap
```
*(Demo seed/backfill scripts are idempotent and non-destructive. `mock-login` blocks `admin` role selection, and no public admin registration endpoint exists; subsequent admins can be promoted from `/admin` by an existing administrator.)*

### Automated Verification Commands
```powershell
# Backend syntax & integration suite (API + Safepay + Coupons + Socket.IO + Seller rules)
cd .\server
npm run check
npm test

# Frontend lint, Redux/cart unit tests & production build
cd .\client
npm run lint
npm test
npm run build
```

---

## Safepay Webhook Setup
Configure your Safepay developer dashboard webhook URL to:
```text
https://<your-public-backend-host>/api/payments/webhook
```
Subscribe to payment completion, processing, failure, cancellation, and refund events, and copy the webhook signing secret into `SAFEPAY_WEBHOOK_SECRET`.

---

## Known Limitations
- **Live Stripe / Connect:** Unavailable for Pakistan-registered businesses without a supported-country Stripe entity.
- **Automated Seller Payouts:** Seller withdrawals are tracked and reviewed by admins in-app, while bank/Easypaisa/JazzCash transfers remain manual.
- **Image Uploads:** Product images use URLs (no file upload/CDN storage pipeline).
- **Auction Settlement:** Bids are validated and stored atomically; automatic auction closing and winner invoicing are not included.

See [`docs/ACCOUNT_ROLES_AND_ADMIN_AUDIT.md`](docs/ACCOUNT_ROLES_AND_ADMIN_AUDIT.md), [`docs/IMPLEMENTATION_AUDIT.md`](docs/IMPLEMENTATION_AUDIT.md), [`docs/architecture.md`](docs/architecture.md), [`docs/TEST_RESULTS.md`](docs/TEST_RESULTS.md), [`docs/MANUAL_TEST_SCRIPT.md`](docs/MANUAL_TEST_SCRIPT.md), and [`docs/CASE_STUDY.md`](docs/CASE_STUDY.md).

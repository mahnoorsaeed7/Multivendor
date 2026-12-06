# Multivendor Marketplace

A full-stack multi-vendor e-commerce marketplace built with React, Express, MongoDB, and Socket.IO. Buyers can browse products, bid on live auctions, manage a shopping cart, and pay through Safepay checkout. Sellers can apply for a storefront, list products and auctions, create coupons and promotional events, fulfill orders, and request withdrawals. Administrators manage users, seller applications, listings, reviews, payouts, and audit logs from a dedicated admin console.

## Key Features

- Role-based access for buyers, sellers, and administrators using Google OAuth and HTTP-only JWT session cookies.
- Product catalog with category, vendor, price range, and rating filters, plus vendor storefronts and wishlist/follow support.
- Live product auctions with atomic bid validation.
- Server-synced shopping cart, coupon preview and validation, promotional event discounts, and Safepay hosted checkout with signed webhook verification.
- Real-time buyer and seller messaging powered by Socket.IO with REST history recovery.
- Seller workspace for catalog management, order fulfillment, coupons, promotional events, payout requests, and atomic seller-to-buyer account conversion.
- Admin console (`/admin`) for user moderation, seller application reviews, product/review/promotion moderation, withdrawal management, and audit logs.
- Light and dark theme support across all pages.

## Technology Stack

**Frontend (`client/`)**
- React 19, Vite 8, React Router
- Tailwind CSS v4
- Redux Toolkit and React Context
- Socket.IO Client

**Backend (`server/`)**
- Node.js, Express 5
- MongoDB and Mongoose
- Socket.IO
- Google Auth Library and JSON Web Tokens (`jsonwebtoken`)
- Safepay Node SDK (`@sfpy/node-core`)

## Project Structure

```text
Multivendor/
├── client/                 # React + Vite frontend
│   ├── src/
│   │   ├── components/     # Reusable UI components
│   │   ├── context/        # Auth, Cart, App, Socket, Theme, and Toast contexts
│   │   ├── pages/          # Marketplace, product, checkout, dashboard, and admin pages
│   │   ├── store/          # Redux Toolkit store and products slice
│   │   └── types/          # TypeScript interfaces
│   ├── tests/              # Frontend store and cart unit tests
│   ├── .env.example        # Frontend environment template
│   └── package.json
├── server/                 # Express + MongoDB + Socket.IO backend
│   ├── config/             # Database connection configuration
│   ├── controllers/        # Route controllers
│   ├── middleware/         # Auth and error-handling middleware
│   ├── models/             # Mongoose schemas
│   ├── routes/             # API route definitions
│   ├── scripts/            # Seed, backfill, syntax check, and admin bootstrap scripts
│   ├── services/           # Safepay, Socket.IO, seller conversion, and admin bootstrap
│   ├── tests/              # Backend API and Socket.IO integration tests
│   ├── .env.example        # Backend environment template
│   ├── package.json
│   └── server.js           # Express and Socket.IO entry point
├── docs/                   # Additional architecture and test documentation
└── README.md
```

## Prerequisites

- Node.js `>= 22.12.0` and npm
- MongoDB connection URI (a MongoDB replica set is required for atomic multi-document transactions such as seller-to-buyer conversion and checkout)
- Google OAuth Web Client ID (for Google Sign-In)
- Safepay sandbox or merchant credentials (for hosted checkout and webhook verification)

## Setup and Installation

Follow these steps in order:

### 1. Install Dependencies

Install backend dependencies:

```bash
cd server
npm install
```

Install frontend dependencies:

```bash
cd ../client
npm install
```

### 2. Configure Environment Variables

#### Backend (`server/.env`)

Copy `server/.env.example` to `server/.env` and fill in the required values:

```env
NODE_ENV=development
PORT=5000
MONGO_URI=your_mongodb_replica_set_uri
CLIENT_URL=http://localhost:5173
SESSION_SECRET=your_random_secret_at_least_32_characters
GOOGLE_CLIENT_ID=your_google_oauth_web_client_id

SAFEPAY_API_KEY=your_safepay_api_key
SAFEPAY_SECRET_KEY=your_safepay_secret_key
SAFEPAY_WEBHOOK_SECRET=your_safepay_webhook_secret
SAFEPAY_ENV=sandbox
```

Notes:
- `MONGO_URI`, `SESSION_SECRET`, and `CLIENT_URL` are validated at server startup, and `SESSION_SECRET` must be at least 32 characters long.
- `SAFEPAY_ENV` accepts `sandbox` (default) or `production`.

#### Frontend (`client/.env`)

Copy `client/.env.example` to `client/.env` and fill in the values:

```env
VITE_API_URL=http://localhost:5000
VITE_GOOGLE_CLIENT_ID=your_google_oauth_web_client_id
```

Note: `VITE_GOOGLE_CLIENT_ID` should match `GOOGLE_CLIENT_ID` in `server/.env`.

### 3. Run the Application

Start the backend server (from `server/`):

```bash
cd server
npm run dev
```

To run without `nodemon`:

```bash
npm start
```

Start the frontend development server in a separate terminal (from `client/`):

```bash
cd client
npm run dev
```

By default, the backend runs on `http://localhost:5000` and the frontend runs on `http://localhost:5173`.

## Initial Usage and Optional Scripts

### Optional: Seed Demo Data

From `server/`, you can seed sample marketplace data or backfill normalized category keys:

```bash
npm run seed
node scripts/backfillMarketplace.js
```

### First Administrator Setup

Public admin registration is disabled. When no admin user exists in the database, promote an existing verified account via the CLI:

1. Start both servers and sign in through the application to create your user account.
2. Run the bootstrap command from `server/`:

   ```bash
   npm run admin:bootstrap
   ```

3. Enter the account email and type the confirmation phrase shown in the prompt (`PROMOTE THIS ACCOUNT TO FIRST ADMIN`).
4. Sign out and sign back in to load the `admin` role in `/admin`.

Additional administrators can then be promoted from the Users section of `/admin`.

### Safepay Webhook Configuration

For live or tunneled payment status updates, configure your Safepay developer dashboard webhook URL to:

```text
https://<your-public-backend-host>/api/payments/webhook
```

Copy the signing secret provided by Safepay into `SAFEPAY_WEBHOOK_SECRET` in `server/.env`.

## Verification Commands

Backend syntax check and test suite (from `server/`):

```bash
npm run check
npm test
```

Frontend linter, unit tests, and production build (from `client/`):

```bash
npm run lint
npm test
npm run build
```

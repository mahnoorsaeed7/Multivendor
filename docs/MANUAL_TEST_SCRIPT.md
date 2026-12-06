# 10-Step Marketplace Manual Test Script (Customer, Seller, Admin)

## Prerequisites
- **Node.js** `>= 22.12.0`
- **MongoDB** replica-set deployment (MongoDB Atlas or local single-member replica set; required for checkout and webhook transactions)
- `server/.env` and `client/.env` configured from `.env.example` (with `NODE_ENV=development` for local mock-login testing)
- Run backend (`cd server && npm run dev`) and frontend (`cd client && npm run dev`)
- Bootstrap your first administrator account (if zero admins exist yet): sign in via Google OAuth in Window C, then run `cd server && npm run admin:bootstrap`, enter the account's email, and type `PROMOTE THIS ACCOUNT TO FIRST ADMIN`.
- Open three separate browser profiles/incognito windows:
  - **Window A:** Buyer
  - **Window B:** Seller
  - **Window C:** Admin (using the CLI-bootstrapped admin session; note dev mock login no longer permits selecting `admin`)

---

## 10-Step Verification Flow

1. **Theme Persistence & Authentication (Buyer — Window A)**
   - Click the `☾ Dark` toggle in the top header; verify all surfaces, borders, and inputs switch cleanly to dark mode. Refresh the page and confirm dark mode persists without a light flash.
   - Sign in using Google OAuth or `Mock Login (buyer)`. Refresh and confirm session restoration via HTTP-only cookie.

2. **Catalogue Filters, Left Price Slider & Zero-Review State (Buyer — Window A)**
   - On `/products`, verify products with `0` reviews display `No reviews yet` (never a fake `5.0`) and product images render uncropped (`object-contain`).
   - Drag the left-side **Max Slider** and verify products update dynamically and higher-priced products are visible when the slider is at maximum.
   - Filter by a category and verify differently cased seller listings (e.g. `electronics`, `Electronics`) appear under one unified category filter.
   - Switch to **Top Rated Vendors** and verify vendor cards span full width with balanced spacing.

3. **Global Cart Drawer, Unique Badge Count & Toast Feedback (Buyer — Window A)**
   - Add 3 different products from `/products` and `/products/:id` (e.g., quantities 3, 2, and 1).
   - Verify a `"Added to cart"` or `"Cart quantity updated"` toast appears only after the API confirms, and the header badge displays **`3`** (unique products), not `6`.
   - Navigate to `/messages`, `/profile`, and `/orders`, click **Cart** in the header on each page, and verify the global Cart Drawer opens everywhere.

4. **Seller Onboarding Request & Admin Approval (Buyer Window A → Admin Window C)**
   - As a new buyer in `/dashboard`, submit the **Apply to open your seller shop** form.
   - Confirm the buyer sees **Seller Application Pending** and cannot access seller product creation (`POST /api/products` returns `403`).
   - In **Window C (Admin)** navigate to `/admin` → **Seller Applications**, test rejecting with a reason or click **Approve**. Confirm the user now becomes an approved seller.

5. **Seller Category Autocomplete & Product Edit Modal (Seller — Window B)**
   - In `/dashboard`, type in the **Category** input of **Add a product**; verify seller-scoped autocomplete suggestions appear (and can be selected with keyboard arrows or a new category typed).
   - Create a product, then click **Edit** on a listing; verify the modal edit form (not browser `window.prompt`) includes the same category autocomplete and updates the public Redux catalogue immediately.

6. **Self-Follow Prevention (Seller Window B & Buyer Window A)**
   - As the **Seller**, open **Top Rated Vendors** and your own product's `/products/:id` page; verify **Follow** is replaced by **Your Store** / **Your Listing**.
   - As the **Buyer**, click **Follow** on that seller and confirm persistence across page reloads.

7. **Optional Coupon & Authoritative Checkout (Buyer — Window A)**
   - Add an address in `/profile`. Proceed to `/checkout` with **no coupon code** and confirm checkout is not blocked.
   - Enter an invalid coupon and click **Apply** to confirm a clear rejection message; then enter a valid seller coupon and click **Apply** to preview server-calculated savings.
   - Click **Continue to payment** and verify redirect to the Safepay hosted checkout URL returned by the backend.

8. **Safepay Payment Confirmation & Cancel Handling (Buyer — Window A)**
   - Test completing or cancelling on Safepay sandbox. Verify `/payments/cancel?tracker=...` displays cancellation with a **Retry payment** button, and `/payments/success?tracker=...` only confirms **Payment confirmed** once the backend verifies the signed webhook or Safepay reporter lookup.

9. **Real-Time Socket.IO Messaging (Buyer Window A ↔ Seller Window B)**
   - As **Buyer**, open a seller's product and click **Message Seller** to open `/messages`. Verify the header badge shows **Live connected**.
   - Send a message from Window A and verify it appears instantaneously in Window B without refreshing or 5-second polling; reply from Window B and verify instant appearance in Window A without duplicate message rows.

10. **Order Fulfillment, Verified Review, Admin Dashboard (`/admin`) & Seller-to-Buyer Conversion**
    - As **Seller**, advance the paid order line through *Processing* → *Shipped* → *Delivered*, then submit a withdrawal request within available balance.
    - As **Buyer**, verify you can now submit a review on `/products/:id`, test the **Report** button on a review, and verify product/seller ratings update from `No reviews yet`.
    - As **Admin** in `/admin`, approve and mark the withdrawal paid with a payout reference, inspect **Overview** net revenue, **Users** (verify self-demote and last-admin protection), **Products**, **Reviews**, and **Audit Log**.
    - As **Seller**, open **Account Type / Account Management** in `/dashboard` or `/profile`, verify the persistent non-dismissible warning and exact product count, clear any unresolved seller obligations, complete the two-step confirmation (`CONVERT TO BUYER`), confirm all seller products are permanently deleted while completed orders/payments/reviews remain intact, and verify the converted buyer can still shop and check out.

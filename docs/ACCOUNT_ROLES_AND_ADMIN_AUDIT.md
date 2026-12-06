# Account Roles, Seller Conversion & Admin Dashboard Audit

**Date:** 2026-12-05  
**Branch:** `feature/rtk-socket-payments-fixes`

---

## 1. Current User Roles & Authentication State

- **User Schema (`server/models/User.js`)**:
  - `role`: `["buyer", "seller", "admin"]`, default `"buyer"`.
  - `sellerApplication`: `{ status: "none" | "pending" | "approved" | "rejected", shopName, shopDescription, businessPhone, businessAddress, rejectionReason, submittedAt, reviewedAt, reviewedBy }`.
  - Missing fields needed:
    - `emailVerified`: explicit boolean reflecting verified Google identity (default `true` for existing Google-authenticated users, set from Google payload `email_verified`).
    - `accountStatus`: `["active", "suspended"]`, default `"active"`, plus `suspendedAt`, `suspendedReason`, `suspendedBy`.
    - `conversionHistory`: array recording `{ convertedAt, convertedBy, actorType, deletedProductCount, reason }`.
- **Auth & Mock Login (`server/controllers/authController.js`, `server/middleware/authenticate.js`, `client/src/App.jsx`)**:
  - `googleLogin` assigns `role: "buyer"` for new users and preserves existing role on return.
  - **Confirmed security gap:** `mockLogin` (`POST /api/auth/mock-login`) currently accepts `"admin"` in `["buyer", "seller", "admin"]` and `App.jsx` renders a `Mock Login (admin)` button in dev mode. Both must be restricted to `["buyer", "seller"]` only.
  - `authenticate.js` and `socket.js` do not currently block suspended accounts.

---

## 2. Product, Order, Payment & Marketplace Relationships

Inspected all Mongoose schemas referencing `Product` or seller `User`:

1. **`Product` (`server/models/Product.js`)**: `seller` (ref `User`), `status` (`["active", "archived"]` — extend to `["active", "draft", "inactive", "archived"]` safely), `isAuction`, `bidCount`, `bids`.
2. **`Order` (`server/models/Order.js`)**: `items[]` stores `product`, `seller`, `title`, `unitPrice`, `originalUnitPrice`, `quantity`, `lineTotal`, `fulfillmentStatus`. Missing immutable `image`, `category`, and `sellerName` snapshots on `orderItemSchema` for full historical rendering if `Product` documents are deleted.
3. **`Payment` (`server/models/Payment.js`)**: References `order` and `buyer`, tracks `amount`, `refundedAmount`, `status`. Revenue in `getAdminDashboard` (`marketplaceController.js` line 161) currently sums `Order.total` for `paymentStatus: "paid"` only, omitting partial refunds (`partially_refunded` net of `refundedAmount`) and lacking `Payment`-backed reconciliation.
4. **`Cart` (`server/models/Cart.js`)**: `items[].product` references `Product`. Must pull deleted product IDs across all buyers' carts on seller conversion without clearing unrelated sellers' items.
5. **`User` (`wishlist`, `followedVendors`)**: Must pull deleted product IDs from all users' `wishlist` and pull the converted seller's ID from all users' `followedVendors`.
6. **`Coupon` (`server/models/Coupon.js`)**: Belongs to `seller`. Referenced by `Order.couponSnapshot.couponId`, so seller conversion should deactivate (`isActive: false`) coupons rather than breaking historical snapshots.
7. **`Event` (`server/models/Event.js`)**: References `seller` and `product` (required). Active/seller events for deleted products must be removed/cleaned on seller conversion.
8. **`Review` (`server/models/Review.js`)**: References `product`, `buyer`, `order`. Missing `productTitleSnapshot`, `sellerSnapshot`, and moderation fields (`status`, `reported`, `reportReason`, `moderationReason`, `moderatedBy`, `moderatedAt`).
9. **`Withdrawal` (`server/models/Withdrawal.js`)**: References `seller`, `status: ["requested", "approved", "rejected", "paid"]`. Missing manual payout transfer reference field (`payoutReference`).
10. **`Conversation` (`server/models/Conversation.js`)**: Optional `product` ref (`default: null`). Safe with null or `productTitleSnapshot`.

---

## 3. Current Seller & Admin Dashboard Code

- **`client/src/pages/Dashboard.jsx`**:
  - Currently mixes buyer onboarding, seller workspace, and basic admin sections into `/dashboard`.
  - No seller-to-buyer conversion UI or backend preview/conversion endpoints exist.
- **`server/routes/marketplaceRoutes.js` & `server/controllers/marketplaceController.js`**:
  - Admin endpoints exist for dashboard, users, products, orders, events, seller-applications, withdrawals, and `setUserRole`.
  - **Confirmed gaps:**
    - `setUserRole` does not protect against demoting the last remaining administrator.
    - No `AuditLog` model or audit trail exists.
    - No dedicated `/admin` frontend route/layout exists.
    - No user suspension, coupon/event moderation, review moderation, withdrawal manual transfer reference, or product restore/moderation reason exists.
    - No private `npm run admin:bootstrap` CLI script exists for first-admin creation.

---

## 4. Planned Additions (Additive Only)

- **Models:** `server/models/AuditLog.js`; safe schema extensions to `User.js`, `Product.js`, `Order.js`, `Review.js`, `Withdrawal.js`.
- **Services/Utils:** `server/services/sellerConversion.js` (preview, obligation checks, atomic transactional conversion + snapshot preservation + active reference cleanup), `server/services/adminBootstrap.js` + `server/scripts/bootstrapAdmin.js` (`npm run admin:bootstrap`), `server/utils/audit.js`.
- **Controllers/Routes:** Extend `accountRoutes.js` / `accountController.js` (`GET /api/profile/seller-conversion/preview`, `POST /api/profile/seller-conversion`), `adminController.js` + `adminRoutes.js` (or `marketplaceRoutes.js` `/api/admin/...` with `authorize("admin")`), and restrict `authController.js` `mockLogin` to `["buyer", "seller"]`.
- **Frontend:** Reusable `SellerToBuyerConversionCard.jsx` (in Seller Dashboard & Profile), dedicated `/admin` Admin Layout & Dashboard (`client/src/pages/AdminDashboard.jsx`) with all 8 management tabs + light/dark mode support, and Redux/Context state refresh after seller conversion.

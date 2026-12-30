# VAAHAY — End-to-End Testing, Bug Fixing & Production Stabilization Report

**Date:** 2026-12-21  
**Workspace:** `c:\Projects\Ecommerce\Vaahay-MultiVendor\VAAHAY`  
**Stack:** React 19 + Vite 8 + Tailwind CSS v4 frontend; Node.js + Express 5 API; Firebase Authentication (`firebase` / `firebase-admin`); Supabase PostgreSQL + Storage (`@supabase/supabase-js`).

---

## 1. Environment Assessment & External Blockers

Before executing tests, the workspace environment was inspected without modifying any live production data or logging secrets.

### Active Environment Findings & Blockers (Not Verified Live)

| # | External Dependency | Observed Status | Impact |
| --- | --- | --- | --- |
| 1 | **Supabase PostgreSQL & Storage** | `.env` configures `SUPABASE_URL=https://gbwvapuamrqqkihjnnwp.supabase.co`, which currently fails DNS resolution (`ENOTFOUND`), while `supabase.co` resolves normally (project paused/deleted or invalid ref). | Live remote database queries, live RLS policy execution, and live Supabase Storage uploads could not be verified against the remote project. |
| 2 | **Firebase Authentication (Web & Admin)** | No `VITE_FIREBASE_*` keys and no `FIREBASE_PROJECT_ID` / `FIREBASE_CLIENT_EMAIL` / `FIREBASE_PRIVATE_KEY` are present in `.env`. | Live Firebase Auth email delivery, live Google OAuth popup against Google servers, and live production token signing could not be verified. |
| 3 | **Public Origin (`SITE_URL` / `VITE_SITE_URL`)** | Unset in `.env`. | `GET /api/sitemap.xml` safely returns `503` until `SITE_URL` is configured. |
| 4 | **Payment Gateway** | No live payment provider (Razorpay/Stripe/UPI) is integrated. | Production mode (`NODE_ENV=production`) enforces Cash on Delivery (`payment_status = 'PENDING'`) and refuses simulated payment confirmation (`403`). Refunds are ledger-only records. |
| 5 | **Separate `admin` Role** | Not present in the database schema (`profiles.role` enum is `customer`, `vendor`, `super_admin`). | There is no separate non-Super-Admin `admin` role; `/admin` is Super Admin only. |
| 6 | **Chrome DevTools MCP** | Host browser had no active `DevToolsActivePort` remote debugging session. | Browser automation was executed directly against locally installed Google Chrome via `playwright-core` (`npm run test:e2e`), covering all UI interactions, network/console monitoring, and desktop/mobile layouts. |

### Safe Isolated Testing Architecture Built

To test the unmodified production React + Express codepaths end-to-end without inserting any auth backdoors into `src/` or `server/`:
- `tests/harness/mockSupabaseServer.js` implements a strict schema-enforcing local PostgREST + Storage + atomic stock RPC server matching migrations `001`–`007` (enforcing unknown-column `42703`, NOT NULL `23502`, foreign keys `23503`, UNIQUE `23505`, CHECK constraints `23514`, PostgREST joins/filters, and Storage operations).
- `tests/harness/mockFirebaseAuth.js` uses `firebase-admin`'s native `FIREBASE_AUTH_EMULATOR_HOST` mechanism with an ephemeral RSA keypair so production `firebaseAdmin.js` and `firebaseAuth.js` execute unmodified.
- `tests/harness/startTestApp.js` + `tests/harness/vite.test.config.js` launch the full Express API (`5055`) and Vite React app (`5175`) with isolated test accounts (`customer@vaahay.test`, `pending@vaahay.test`, `sellera@vaahay.test`, `sellerb@vaahay.test`, `superadmin@vaahay.test`) for real Google Chrome E2E testing.

---

## 2. Complete Module Checklist (28 Inspected & Tested)

| # | Module | Inspected | Automated API / Unit | Real Chrome Browser E2E | Status |
| --- | --- | :---: | :---: | :---: | --- |
| 1 | Firebase Auth & Profile Sync (`/api/auth/*`) | Yes | Pass | Pass | Fixed & Verified |
| 2 | Role Guards & Security Headers / Rate Limiting | Yes | Pass | Pass | Fixed & Verified |
| 3 | Public Storefront Homepage & Banners | Yes | Pass | Pass | Fixed & Verified |
| 4 | Categories Browsing & Filtering | Yes | Pass | Pass | Fixed & Verified |
| 5 | Shop Search, Filters, Sorting & Pagination | Yes | Pass | Pass | Fixed & Verified |
| 6 | Product Detail, Gallery, Variants, Reviews & JSON-LD | Yes | Pass | Pass | Fixed & Verified |
| 7 | Shopping Cart & Guest Cart Merge | Yes | Pass | Pass | Fixed & Verified |
| 8 | Wishlist (Guest + Authenticated DB Sync) | Yes | Pass | Pass | Fixed & Verified |
| 9 | Customer Addresses CRUD | Yes | Pass | Pass | Fixed & Verified |
| 10 | Checkout, Coupon Validation & Order Creation | Yes | Pass | Pass | Fixed & Verified |
| 11 | Payments, Stock Concurrency & Safe Cancellation | Yes | Pass | Pass | Fixed & Verified |
| 12 | Customer Orders & Multi-Vendor Order Tracking | Yes | Pass | Pass | Verified |
| 13 | Customer Reviews & Vendor Replies | Yes | Pass | Pass | Fixed & Verified |
| 14 | Customer Profile & Notifications | Yes | Pass | Pass | Verified |
| 15 | Public Contact Form & 404 Handling | Yes | Pass | Pass | Verified |
| 16 | Vendor 3-Step Registration & Pending Confinement | Yes | Pass | Pass | Fixed & Verified |
| 17 | Approved Vendor Dashboard (Live DB Metrics) | Yes | Pass | Pass | Fixed & Verified |
| 18 | Vendor Product Management & Image Upload/Delete | Yes | Pass | Pass | Fixed & Verified |
| 19 | Vendor Inventory Management | Yes | Pass | Pass | Fixed & Verified |
| 20 | Vendor Multi-Vendor Orders (Own Items Only) | Yes | Pass | Pass | Fixed & Verified |
| 21 | Vendor Earnings, Ledger, Payouts & Notifications | Yes | Pass | Pass (Notifications) | Fixed & Verified (API) |
| 22 | Super Admin Dashboard, Analytics & Real Reports | Yes | Pass | Pass | Fixed & Verified |
| 23 | Super Admin Vendor Applications & Vendor Management | Yes | Pass | Pass | Fixed & Verified |
| 24 | Super Admin Product Approval, Platform CRUD & Feature Toggle | Yes | Pass | Pass | Fixed & Verified |
| 25 | Super Admin Multi-Vendor Orders & Inventory Ownership | Yes | Pass | Pass | Fixed & Verified |
| 26 | Super Admin Categories, Banners, Reviews & Coupons | Yes | Pass | Pass | Fixed & Verified |
| 27 | Super Admin Customers, Commissions, Payouts & Refunds | Yes | Pass | Pass | Fixed & Verified |
| 28 | Storage Security, SEO (`robots.txt`, `sitemap.xml`, Meta) & Mobile Responsive | Yes | Pass | Pass | Fixed & Verified |

---

## 3. Defects & Security Vulnerabilities Identified and Fixed (38 Total)

### A. Critical & High-Severity Security Fixes (11)

| ID | Severity | Location | Defect & Root Cause | Fix Implemented |
| --- | --- | --- | --- | --- |
| SEC-01 | Critical | `server/routes/upload.js` | `DELETE /api/upload/image` allowed any authenticated user (including customers) to delete any file in any bucket, with no ownership or path traversal validation. | Restricted deletion to `super_admin` or `vendor` (own `bucket/profileId/` prefix only); rejected `..`, backslashes, and leading slashes. |
| SEC-02 | Critical | `server/routes/upload.js` | Image upload trusted client-supplied `mime_type` without verifying binary contents and allowed unapproved vendors into `products`. | Added magic-byte verification (JPEG/PNG/GIF/WebP), required `APPROVED` vendor status for `products`, and used full `profileId` + random hex filenames. |
| SEC-03 | Critical | `server/routes/cart.js` | `PUT /api/cart/items/:itemId` updated by `itemId` without scoping to the caller's `cart.id` (cross-user Cart IDOR). | Scoped `UPDATE` strictly by `.eq('id', itemId).eq('cart_id', cart.id)`. |
| SEC-04 | Critical | `server/routes/coupons.js` | `GET`, `POST`, `PUT`, `DELETE /api/coupons` only checked `requireAuth`, allowing customers to list, create, modify, or delete marketplace coupons. | Restricted management to `super_admin` and `APPROVED` vendors (strictly scoped to `vendor_id`); customers receive `403`. |
| SEC-05 | Critical | `server/routes/reviews.js` | `PUT /api/reviews/:id/vendor-reply` allowed any authenticated user to post a vendor reply on any product's review. | Enforced ownership: only the product's `APPROVED` vendor (or `super_admin` for VAAHAY platform products) can reply. |
| SEC-06 | High | `server/routes/products.js` | PostgREST `.or()` search interpolated unescaped user input, enabling filter-clause injection; vendors could pass `is_featured: true` or self-approve. | Added `sanitizeSearch()` in `server/utils/sanitize.js`; stripped `is_featured` and restricted vendor statuses to `DRAFT`/`PENDING_REVIEW`. |
| SEC-07 | High | `server/routes/orders.js` | `GET /api/orders/:id` exposed full order commission totals and payment data to vendors participating in multi-vendor orders. | Scoped vendor `GET /api/orders/:id` response to own items, own subtotal, and own item commissions only. |
| SEC-08 | High | `server/middleware/auth.js`, `server/utils/ownership.js` | `requireSeller`, `canProcessOrderItem`, and `enrichOrderItemsForUser` did not verify `vendor.status === 'APPROVED'` on all paths. | Enforced `role === 'vendor'` + `vendor.status === 'APPROVED'` consistently on backend auth and ownership checks. |
| SEC-09 | High | `server/migrations/007_security_and_rls_hardening.sql` | Migration `002` exposed `public_read_wishlist_items` (`USING (true)`), allowed users to update their own `profiles.role`, mismatched `auth.uid()` vs `profiles.id` on `addresses`/`cart`/`orders`, and left stock RPCs executable by `anon`/`authenticated`. | Created additive migration `007_security_and_rls_hardening.sql` dropping public wishlist read, blocking role self-escalation, fixing ownership predicates via `current_profile_id()`, tightening stock RPCs (`p_qty > 0`, `service_role` only), and adding scalability indexes. |
| SEC-10 | Medium | `server/app.js`, `server/middleware/security.js` | `x-powered-by` header enabled; malformed JSON returned raw 500 stack; in-memory `rateLimit` map was unbounded; `/api/auth` `max: 30` locked out normal multi-tab/StrictMode sessions. | Disabled `x-powered-by`, added clean 400/413 JSON error handlers, added `X-DNS-Prefetch-Control` and `X-Permitted-Cross-Domain-Policies`, bounded rate-limit store (`MAX_TRACKED_KEYS = 10_000`), and raised `/api/auth` session-sync limit to `300 / 15 min`. |
| SEC-11 | Medium | `src/components/layout/VendorLayout.jsx`, `src/routes/ProtectedRoute.jsx` | Vendor approval check could fail open if `sellerStatus` was missing/undefined; wrong-role redirects lacked clear messages. | Made approval check fail-closed (`status !== 'APPROVED'`) and normalized role redirect messaging. |

### B. Backend Business Logic, Schema & Concurrency Fixes (15)

| ID | Location | Defect & Root Cause | Fix Implemented |
| --- | --- | --- | --- |
| API-01 | `server/services/profileSync.js` | Concurrent `POST /api/auth/sync` calls during email registration (`onAuthStateChanged` racing `registerCustomer`) triggered `23505` duplicate key on `firebase_uid`, which `missingSchema()` misclassified as `503 Apply migration 006`, or hit `403 Verify your email` when `findProfileByEmail` found the already-matching `firebase_uid` row. | Narrowed `missingSchema()` strictly to missing-column errors (`42703`/`PGRST204`), returned `applyProfilePatch()` whenever `existing.firebase_uid === uid`, and handled `23505` same-UID races cleanly. |
| API-02 | `server/routes/payments.js` | Concurrent purchases of limited stock could oversell because stock was decremented without full rollback on partial failure; COD could decrement stock twice; `POST /:id/fail` could fail already-paid payments. | Implemented atomic `applyPaidInventory()` with rollback (`rollbackStock()`) returning `409 Conflict`, guarded against double deduction via `inventory_transactions`, synced `order_items.status = 'CONFIRMED'`, and blocked failing paid/completed payments. |
| API-03 | `server/routes/payments.js`, `server/routes/orders.js` | Failed payments (`POST /:id/fail`) and cancelled orders left provisional `commissions` and `vendor_ledger` rows behind, inflating vendor earnings, available payout balance, and sales reports; cancelling an unpaid order erroneously inflated stock (`+qty` even when stock was never decremented). | `POST /:id/fail` now cancels the order & order items and removes provisional `commissions`/`vendor_ledger` rows; `POST /orders/:id/cancel` only restores stock when a `SALE` `inventory_transactions` record exists and removes cancelled provisional commissions/ledger rows. |
| API-04 | `server/utils/orderItemStatus.js` | Terminal-state guard skipped checking `transitions.includes(status)` when `current === 'CANCELLED'`, allowing cancelled items to be resurrected. | Fixed guard to reject any transition out of `CANCELLED`, `RETURNED`, or `REFUNDED` (`422`), and added safe stock restoration on item-level cancellation. |
| API-05 | `server/routes/wishlist.js` | Queried nonexistent `wishlists` table directly instead of `wishlist` + `wishlist_items`, breaking all wishlist operations. | Rewrote to use `wishlist` + `wishlist_items` with batched primary images, `product_id`/`productId` aliases, and `APPROVED` product check. |
| API-06 | `server/routes/orders.js` | Coupon validation queried nonexistent column `is_active` instead of `status = 'ACTIVE'`, silently ignored invalid coupon codes, and skipped `per_customer_limit` / vendor/product scope. | Fixed schema columns (`status = 'ACTIVE'`, `start_date`, `end_date`, `minimum_order`, `maximum_discount`), enforced `per_customer_limit` & scope, returned `422` on invalid coupons, and matched cart composition on idempotency reuse. |
| API-07 | `server/routes/coupons.js` | Used nonexistent schema columns (`is_active`, `min_order_amount`, `max_discount`, `expires_at`, lowercase `percentage`, `usage_limit: 0` violating `CHECK > 0`). | Aligned all queries and validations with `001_initial_schema.sql` (`status`, `minimum_order`, `maximum_discount`, `start_date`, `end_date`, `PERCENTAGE`/`FIXED`, `usage_limit: null`). |
| API-08 | `server/routes/vendors.js` | `PUT /me` updated nonexistent `vendors.phone`; `GET /me/orders` queried nonexistent `total`/`updated_at`/`products.image_url`; `GET /me/earnings` queried nonexistent `commissions.status`; `POST /me/payouts` inserted invalid status `'PENDING'` and nonexistent `currency`; `GET /me/payouts` ordered by nonexistent `created_at`. | Routed `phone` to `profiles.phone`; fixed `GET /me/orders` columns; computed real `available_balance` from commissions/ledger/payouts; fixed payouts to `'REQUESTED'` and `requested_at`; added profile role rollback if vendor insert fails. |
| API-09 | `server/routes/admin.js` | `POST /admin/refunds` joined nonexistent `orders.user_id` instead of `orders.customer_id` and did not prevent double refunds. | Fixed join to `orders!inner(customer_id, total, payment_status, order_number)`, validated amount ≤ order total, updated `order_items.status = 'REFUNDED'`, and prevented double refunds. |
| API-10 | `server/routes/admin.js` | `PUT /admin/payouts/:id/status` wrote nonexistent `updated_at`, ordered by nonexistent `created_at`, allowed duplicate `PAYOUT` ledger entries, and notified `payout.vendor_id` with invalid notification type `'payout'`. | Ordered by `requested_at`, removed `updated_at`, guarded duplicate ledger writes, and notified `vendor.profile_id` with `type: 'payment'`. |
| API-11 | `server/routes/admin.js` | Missing `PUT /api/admin/products/:id` (needed for featuring products & editing VAAHAY platform products) and missing `GET /api/admin/reports/:type` (Reports page was hardcoded). | Implemented `PUT /api/admin/products/:id` (allowing `is_featured`/`status` on any product and full edits strictly on VAAHAY platform products) and live DB-backed `GET /api/admin/reports/:type` for all 7 report types. |
| API-12 | `server/routes/admin.js` | `GET /admin/dashboard` ignored `range`, filtered `payouts.status = 'PENDING'` instead of `'REQUESTED'`, and lacked real `salesSeries`/`recentOrders`; `GET /admin/analytics/vendors` had N+1 queries; `GET /admin/customers` didn't search email. | Updated dashboard to use `head: true` counts, `range` filtering, real `salesSeries` & `recentOrders`, batched vendor analytics, and email search. |
| API-13 | `server/routes/products.js` | Missing `inStockOnly` query param, mismatched hyphen vs underscore sort params (`price-asc` vs `price_asc`), missing `categoryName` on `GET /:id`, `PUT /:id/stock` didn't toggle `OUT_OF_STOCK`/`APPROVED`, `total` misreported when `count = 0`. | Supported both sort formats, added `inStockOnly=true`, batch review rating enrichment, `categoryName`, automatic `OUT_OF_STOCK`/`APPROVED` sync, and `count ?? 0`. |
| API-14 | `server/routes/cart.js` | N+1 per-item product image and vendor lookups; stale cached `unit_price` when product price changed. | Batched image & vendor queries and refreshed live `unit_price`/`subtotal` from `products.price`. |
| API-15 | `server/routes/addresses.js`, `server/routes/auth.js` | Missing UUID parameter checks and field length/alias normalization. | Added strict UUID checks, `postalCode`/`label`/`isDefault` normalization, and profile update length bounds. |

### C. Frontend Runtime Crashes, Broken Wiring & Fake Data Fixes (12 — UI/UX Preserved)

| ID | Location | Defect & Root Cause | Fix Implemented |
| --- | --- | --- | --- |
| UI-01 | `src/components/layout/VendorHeader.jsx` | Runtime crash (`ReferenceError: vendorStore is not defined`) on every vendor route. | Replaced undefined `vendorStore` with `user?.store_name || 'Vendor Store'`. |
| UI-02 | `src/pages/Vendor/Products.jsx` | Runtime crash (`ReferenceError: ConfirmModal is not defined`) when clicking Delete on any product; refetched API on every keystroke. | Imported `ConfirmModal`, displayed primary image properly, and filtered loaded rows client-side without redundant fetches. |
| UI-03 | `src/pages/Admin/Reports.jsx` | Displayed hardcoded fake metrics (`₹12,48,500`) and fabricated vendor names (`Tamil Roots Store`, `Nilgiri Botanics`) with no API call or CSV export. | Wired to real `getVendors()` and `getReports()`, rendering real DB metrics and exporting genuine CSV downloads. |
| UI-04 | `src/pages/Addresses/Addresses.jsx` | Passed `user.id` as the first argument to `saveAddress` and `deleteAddress`, causing every save/delete to fail; missing `full_name`, `phone`, and Edit flow. | Fixed service arguments, added `full_name`, `phone`, `is_default`, and full Create/Edit/Delete support preserving existing form layout. |
| UI-05 | `src/pages/Admin/Coupons.jsx`, `src/pages/Admin/Reviews.jsx`, `src/components/ui/Select.jsx` | `Select` ignored `options` prop (rendering empty dropdowns); `Coupons.jsx` crashed calling `.map()` on `{ items }` and "Add coupon" did not open the form; `Reviews.jsx` lacked `<option value="PENDING">` so approving pending reviews didn't trigger `onChange` and called wrong HTTP path/payload. | Added `options` prop support in `Select.jsx`; fixed `Coupons.jsx` state/modal/form fields; fixed `adminService.moderateReview()` (`PUT /admin/reviews/:id/status`) and added `PENDING` option in `Reviews.jsx`. |
| UI-06 | `src/pages/Admin/Vendors.jsx`, `Categories.jsx`, `Reviews.jsx`, `Coupons.jsx`, `ConfirmModal.jsx` | Pages passed `isOpen`/`onCancel` instead of `open`/`onClose`, preventing confirmation modals from opening or closing properly. | Standardized `open`/`onClose` and added resilient `loading`/`onCancel` support in `ConfirmModal.jsx`. |
| UI-07 | `src/pages/Admin/Products.jsx`, `OrderDetail.jsx`, `Orders.jsx`, `VendorDetail.jsx`, `Withdrawals.jsx` | Feature toggle wasn't persisted to backend; `OrderDetail` missed customer/vendor details; `Orders` made duplicate fetch; `Withdrawals` counted `'PENDING'` instead of `'REQUESTED'`. | Persisted feature toggle via `PUT /admin/products/:id`, populated real order/vendor details, removed duplicate fetch, and fixed payout status handling (`REQUESTED`/`APPROVED`/`requested_at`). |
| UI-08 | `src/pages/Vendor/Dashboard.jsx`, `AddProduct.jsx`, `src/services/vendorService.js` | Dashboard showed `₹0` sales and empty chart because field names didn't match `/api/vendors/me/earnings` and `salesSeries` wasn't built; `AddProduct` dropped `status`/`images`. | Aligned KPIs/wallet fields with real API data, built real `salesSeries`/`recentOrders`/`topProducts`/`lowStock`, and forwarded `status` & `images` on create/edit. |
| UI-09 | `src/pages/Home/Home.jsx`, `Shop/Shop.jsx`, `Categories/Categories.jsx`, `ProductDetail/ProductDetail.jsx` | Home `wellness`/`heritage` filtering matched UUID against category name; Shop lacked "All categories" option and kept Featured/Newest visible while filtering/sorting; Categories didn't render `category.image_url`; ProductDetail always displayed `"Uncategorized"` and hid `vendor_reply`. | Fixed category name resolution, added "All categories" & pagination & error alert on Shop, hid Featured/Newest when active filters/sort are set, rendered real category images, fixed ProductDetail category badge, error feedback, and seller reply display. |
| UI-10 | `src/components/products/ProductCard.jsx` | Fabricated default `4.5` star rating for products with zero reviews; missed `compare_price` discount. | Defaulted rating to `0` when unreviewed and computed discount from `compare_price`. |
| UI-11 | `src/context/CartContext.jsx`, `src/context/WishlistContext.jsx`, `src/services/wishlistService.js` | Guest cart merge aborted all remaining items if one item failed; Wishlist didn't sync with `/api/wishlist` and sent wrong payload key. | Isolated per-item guest cart merge in `try/catch`; synced authenticated wishlist with `/api/wishlist` using `product_id` and per-user storage isolation. |
| UI-12 | `eslint.config.js` | ESLint lacked Node globals (`process`, `Buffer`) for `server/` and `tests/` and scanned `dist/`. | Added Node globals for `server/` and `tests/` and ignored `dist/` and `server/seed/`. |

---

## 4. Tests Executed & Actual Final Rerun Results

All automated suites, real-browser E2E checks, linter, and production build were rerun after the final fix.

### 4.1 Unit, API Integration, Security, Multi-Vendor & Performance Suite (`npm test`)

**Result: 24 / 24 PASSED, 0 FAILED (7 suites, 2.32s)**

- `tests/01-unit.test.js` (**7/7 PASS**): UUID validation, PostgREST search injection sanitization, pagination clamping, strict numeric/int parsing, multi-vendor order rollup, terminal state protection (`CANCELLED`/`RETURNED`/`REFUNDED`), production payment safety mode (`NODE_ENV=production` blocks simulated payments even if `PAYMENTS_MODE=demo`).
- `tests/02-auth-and-security.test.js` (**7/7 PASS**): Retired password endpoints (`410`), Firebase Bearer enforcement (`401` on missing/invalid/expired tokens), role escalation rejection on `/auth/sync` and `/auth/me`, concurrent unverified `/auth/sync` registration race handling (`200` on both requests), unverified email linking block (`403`) & UID hijacking block (`409`), security headers + malformed JSON `400` + rate limiting (`429`), strict cross-role isolation & Cart/Coupon/Review-Reply IDOR rejection (`403`/`404`), Storage bucket permissions + magic-byte validation + path traversal block + cross-vendor delete rejection (`403`).
- `tests/03-customer-e2e.test.js` (**4/4 PASS**): Public banners/categories/filtered+sorted catalog hiding pending products, wishlist + addresses + live cart pricing + stock cap enforcement, coupon validation (`per_customer_limit`, min order, discount math) + full checkout + concurrent overselling prevention (`409 Conflict` with rollback & zero negative stock) + safe cancellation without stock inflation, customer reviews + moderation + notifications read state.
- `tests/04-multivendor-and-admin-e2e.test.js` (**2/2 PASS**): Complete 3-party multi-vendor order (Seller A + Seller B + VAAHAY Official) verifying Seller A/B process only own items (403 on other items), Super Admin monitors all 3 items and processes ONLY VAAHAY item (403 on external vendor items), commissions + vendor earnings + payout request/approval + ledger + refund ledger + SEO sitemap/robots; prevents resurrecting `CANCELLED` order items (`422`).
- `tests/05-edge-cases-and-performance.test.js` (**4/4 PASS**): Full vendor product lifecycle + `OUT_OF_STOCK`/`APPROVED` transitions + validation + store profile updates, cross-customer isolation on addresses/orders/payments, banner date windows + categories/coupons/settings CRUD + analytics + all 7 live reports, 60-product pagination & sorting without duplicates (~76ms total across pages).

### 4.2 Real Google Chrome End-to-End Browser Suite (`npm run test:e2e`)

**Result: 21 / 21 PASSED, 0 FAILED (1m 11s in real headless Chrome via `playwright-core`)**

1. Homepage loads real banner, categories, approved products only (pending product hidden), valid SEO (`index, follow`, canonical, OG title), zero desktop horizontal overflow.
2. Categories page renders category images (`naturalWidth > 0`) and navigates to filtered `/shop`.
3. Shop filters (All categories, search, price low-to-high & high-to-low sort, in-stock toggle) work end-to-end.
4. Product detail displays real category badge (not "Uncategorized"), valid Product JSON-LD (`INR`, `1200.00`), seller name, wishlist & add-to-cart feedback.
5. Public Contact form submits to Super Admin notifications; NotFound page sets `noindex, nofollow`.
6. Customer registration navigates to `/verify-email`, invalid credentials show error, Forgot Password sends reset request, Google Sign-In authenticates & logs out cleanly.
7. Customer email login persists across page reload, sets `noindex, nofollow` on `/profile`, and redirects unauthorized `/admin` and `/vendor` visits away.
8. Customer Addresses full CRUD (create, reload persistence, edit, delete).
9. Customer builds 3-vendor cart (Seller A + Seller B + VAAHAY Official), increments/decrements quantity, tests simulated payment failure (cart preserved, failed order cancelled without inflating revenue), then completes checkout (`VAAH-*` confirmation).
10. Customer views multi-vendor order tracking (all 3 items), wishlists product (DB-synced), submits review, edits profile (reload-persisted), reads/marks notifications, and logs out.
11. 3-step Seller Registration (`/seller/register` → `/seller/business-details` → `/seller/kyc` → `/seller/status`) creates `PENDING` vendor confined away from `/vendor`.
12. Existing Pending Vendor is confined to `/seller/status` and blocked from `/vendor`.
13. Approved Vendor Dashboard loads without crashes and renders real DB metrics (`₹1,200` sales, live order link).
14. Approved Vendor creates product with real PNG image upload, reloads to verify DB persistence, and deletes via `ConfirmModal`.
15. Approved Vendor updates own inventory (reload-persisted), views ONLY own item on the 3-vendor order (Seller B and VAAHAY items hidden), advances own item to `PROCESSING` (reload-persisted), views vendor notifications, and is blocked from `/admin`.
16. Super Admin logs in and Overview renders live KPIs, real SVG sales analytics chart, and recent order.
17. Super Admin approves pending vendor, opens vendor detail, creates VAAHAY platform product with PNG upload, toggles Featured (reload-persisted), and verifies Inventory allows editing VAAHAY stock while external vendor rows are read-only.
18. Super Admin monitors all 3 items on the multi-vendor order, confirms Seller A & Seller B items show `View only`, and advances VAAHAY item to `PROCESSING`.
19. Super Admin completes Categories CRUD, Banners CRUD with PNG upload, Reviews moderation (`PENDING` → `APPROVED`, reload-persisted), Coupons CRUD (reload-persisted), Customer detail view, Commissions, Withdrawals, Analytics, Notifications, and Real DB Reports (`₹2,625`, confirming fake hardcoded data is gone).
20. Mobile viewport (`390×844`) verifies zero horizontal overflow across `/`, `/shop`, and `/admin`, and opens the mobile navigation drawer.
21. Error hygiene check confirms **0 uncaught page errors**, **0 unexpected console errors**, and **0 HTTP 5xx API responses** across the entire multi-role session.

### 4.3 Unmocked Express Server Smoke Check, Linter & Production Build

- **Unmocked `createApp()` smoke check (4/4 PASS)**: `GET /api/health` → `200`, `GET /api/payments/config` → `200`, `GET /api/sitemap.xml` → `503` (safe missing-`SITE_URL` message), unauthenticated `GET /api/admin/customers` → `401`.
- **ESLint (`npm run lint`)**: **0 errors** (26 non-blocking warnings from pre-existing `react-hooks/set-state-in-effect`, `exhaustive-deps`, and `react-refresh/only-export-components`).
- **Production Vite Build (`npm run build`)**: **PASS** (`1933 modules transformed`, `dist/` built cleanly in `5.63s`).

---

## 5. Remaining Limitations & Recommended Production Steps

1. **Restore/configure live Supabase project** in `.env` (`SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`), apply all migrations `001` through `007_security_and_rls_hardening.sql` in order, and verify public/private Storage buckets (`products`, `banners`, `categories`, `avatars`, `vendor-docs`).
2. **Configure Firebase Authentication** in `.env` (`VITE_FIREBASE_*` for client; `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` for server), enable Email/Password and Google providers, and whitelist authorized domains.
3. **Set `SITE_URL` / `VITE_SITE_URL` and `CLIENT_URL`** to the production domain so `/api/sitemap.xml` serves `200` XML and CORS matches the deployed frontend origin.
4. **Set `NODE_ENV=production`** on the live API server so simulated payments are strictly disabled and Cash on Delivery remains `PENDING` until collection.
5. **Integrate a real payment gateway** (e.g., Razorpay/Stripe) with signed server-side webhooks before enabling Card/UPI checkout or automated refunds.
6. **Placeholder screens intentionally left intact (UI preservation)**: Admin `Content` and `Settings` (disabled read-only notices) and Vendor `Store`, `Customers`, `Reviews`, `Coupons`, `Earnings`, `Payouts`, `Analytics`, and `Settings` (`VendorComingSoon` notices — note that their backend vendor endpoints `/api/vendors/me/*` and `/api/coupons` are already hardened and tested).
7. **SPA crawlability note**: Public pages inject dynamic `<title>`, `<meta name="description">`, canonical, Open Graph, and Product JSON-LD via `Seo.jsx`, and `/api/sitemap.xml` + `/robots.txt` are configured. If non-JS social scrapers or strict static SEO crawlers are required later, consider adding lightweight pre-rendering or an SSR edge proxy for `/` and `/shop/:id`.

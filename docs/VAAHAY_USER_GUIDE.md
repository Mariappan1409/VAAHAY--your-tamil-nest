# VAAHAY user guide

VAAHAY is a multi-vendor marketplace for Tamil heritage, eco-friendly, traditional, and wellness products. The tagline is “your Tamil nest.”

This guide describes the screens and actions that exist in the application today.

## A. Introduction

### What VAAHAY is

Customers browse approved products, place orders, and follow those orders. Sellers apply to open a store, add products, and fulfil only the items that belong to their store. A super admin reviews sellers and products and can also sell products that belong to the VAAHAY platform.

### Roles

| Role | What they can do |
| --- | --- |
| Customer | Shop, manage a cart, place orders, review eligible products |
| Vendor | Run one store after approval and fulfil that store’s items |
| Super admin | Review the marketplace, approve sellers and products, manage platform-owned goods |

There is no separate admin role. The admin area at `/admin` is the super admin area. Signing in with Google or email never grants this role by itself.

### Navigation

- Shop home: `/`
- Shop: `/shop`
- Categories: `/categories`
- Product: `/shop/{product id}`
- About: `/about`
- Contact: `/contact`
- Become a seller: `/become-seller`
- Cart: `/cart`
- Customer sign-in: `/login`
- Seller sign-in: `/seller/login`
- Super admin sign-in: `/admin/login`

The header links to the shop, wishlist, cart, and profile. Profile and checkout require a signed-in customer.

### Sign-in methods

- Email and password
- Continue with Google

Password reset uses Firebase email. Email-and-password accounts can request a verification email. Google accounts are already verified by Google.

### What you need

A current browser, an internet connection, and a Firebase-enabled VAAHAY site. The marketplace data is stored in Supabase. Card and UPI checkout are not connected to a payment provider.

## B. Customer guide

### Create an account

1. Open **Create an account** from `/login`, or go to `/register`.
2. Enter your name, email, and password, and confirm the password.
3. Submit **Register**.
4. Open `/verify-email` if you are asked to verify the address. Use **Resend verification email** if the message does not arrive.

A new account is a customer. The form does not offer vendor, admin, or super admin.

### Sign in with email

1. Open `/login`.
2. Enter the email and password.
3. Select **Login**.

Customers return to the shop, or to the page they were trying to open, such as checkout. A vendor account goes to the seller dashboard if the store is approved, or to `/seller/status` if it is not. A super admin goes to `/admin`.

### Sign in with Google

Select **Continue with Google** on the sign-in, registration, seller, or super admin screen. If the browser blocks the popup, allow popups or continue in the same tab.

A Google account that has never been linked becomes a customer. It does not become a seller or super admin.

### Reset a password

1. Open **Forgot password?** on the sign-in page, or go to `/forgot-password`.
2. Enter the account email and select **Send reset link**.
3. Open the link in the email.
4. If the link opens `/reset-password` with a reset code, choose a new password.

The same reset is available from `/admin/forgot-password` for a super admin email.

### Browse, search, and filter

- Home shows published banners, categories, and a limited set of approved products.
- **Shop** lists approved products. Use the search box and the category, price, and sort controls on that page.
- **Categories** opens the category list. Choosing a category filters the shop.
- If nothing matches, the page shows an empty state. It does not invent products.

### Product details

Open a product card. The page shows the name, category badge, price, discount (when compare price is set), stock, images, seller name, description, and customer reviews (including verified seller replies) stored for that product. Products without reviews show no fabricated rating. If there is no image, a plain placeholder block is shown.

### Wishlist

Select **Wishlist** on a product card or product detail page, and open `/wishlist` to review saved items. Signed-in customers sync their wishlist to the database per account so wishlists stay isolated across users.

### Cart

Select **Add to cart** on a product. Open the cart icon or `/cart` to change a quantity or remove a line. Line prices refresh from current server-side product prices, and totals on the cart are estimates. The server calculates the final order total when you place the order.

Guests can keep a cart in the browser. After sign-in, valid guest items are merged into the account cart and cleared from guest storage.

### Addresses

Open `/addresses` while signed in as a customer to add, edit, or remove saved delivery addresses (including recipient name, phone, address line, city, state, postal code, and default flag). Checkout automatically selects your default address or lets you choose another saved address or enter a new one.

### Checkout

1. Sign in as a customer.
2. Open `/checkout`.
3. Choose a saved address or enter a new one.
4. Choose a payment method.
5. Select **Place order**.

In local development, simulated payment options may appear. They do not charge a card. In production, only **Cash on delivery** is offered. The order is confirmed and the payment stays **pending** until the cash is collected. Card and UPI are not connected, and the app will not mark those methods as paid.

The confirmation page shows the order number and the real payment wording for the method you used. Select **View My Orders** or **Order details**.

### Orders and tracking

Open `/orders` for your orders. Open an order to see `/orders/{id}` and the status of the order and its items. Item status is updated by the seller who owns that item, or by a super admin for platform-owned items.

### Notifications

Open the profile menu or `/notifications`. Notifications are loaded for the signed-in account.

### Reviews

On a product page, a signed-in customer can submit a star rating and a comment when the server accepts the review. The server checks that the customer is allowed to review that product. Vendors and super admins cannot post customer reviews.

### Profile and sign-out

Open `/profile` to update the name and phone stored on the marketplace profile. Sign out from the header menu. Signing out clears the signed-in session. The next person does not see the previous account’s cart or profile.

### Customer troubleshooting

- **Cannot sign in:** check the email and password, or use Google. If Firebase is not configured, the sign-in page says so.
- **Google window closes:** allow popups, or try again so the site can continue in the same tab.
- **Verification email missing:** use **Resend verification email** on `/verify-email`.
- **Checkout says the cart is empty:** wait until the cart finishes loading, then add a product again.
- **Order stays unpaid:** cash on delivery is unpaid until collection. Card payment cannot succeed until a provider is connected.

## C. Vendor guide

### Register

1. Open `/become-seller` or `/seller/register`.
2. Enter your name, email, phone, and password, or use **Continue with Google**.
3. Continue through **business details** and **KYC**.
4. Submit the application.

The store is created with status **PENDING**. Google sign-in on the seller login page does not create a store and does not approve one.

### Sign in and approval

Open `/seller/login`. After sign-in:

- **PENDING** or **REJECTED** opens `/seller/status`.
- **APPROVED** opens `/vendor`.

The seller dashboard is blocked until the store is approved. A super admin approves or rejects the application under **Applications**.

### Dashboard

`/vendor` loads database-backed metrics for your store: sales chart, recent orders, top products, low-stock alerts, order counts, and net earnings from your approved store activity.

### Products

In `/vendor/products`, use **Add Product** to create a product with name, price, category, stock, description, uploaded images, and status (**Draft** or **Submit for review**). Products do not appear in the public shop until a super admin approves them.

Edit or delete your own products from `/vendor/products` (deletion requires confirmation). Changing an approved product’s price or stock sends it back for review. You cannot view, edit, or delete another seller’s products.

### Inventory

`/vendor/inventory` shows stock for your products. You cannot change another store’s stock.

### Orders

`/vendor/orders` lists orders that contain your items. Open a row, or open `/vendor/orders/{order id}`, to see those items.

Move your own item forward with the status action on that row. The usual steps are placed, confirmed, processing, packed, shipped, and delivered. You cannot update another seller’s item. The server rejects that request even if the order id is changed.

### Notifications

`/vendor/notifications` shows notifications for the signed-in seller.

### Screens that are not available

These menu items open an empty notice. They do not show sample revenue, customers, or payouts:

- Store
- Customers
- Reviews
- Coupons
- Earnings
- Payouts
- Analytics
- Settings

Use **Dashboard**, **Products**, **Inventory**, **Orders**, and **Notifications** for the live seller tools.

### Seller troubleshooting

- **Still on the status page:** the store is pending or rejected. Wait for a super admin decision.
- **Product missing from the shop:** it is still in review, rejected, or out of stock.
- **Image upload failed:** use a JPEG, PNG, WebP, or GIF under 5 MB. Only an approved seller or a super admin can upload.
- **Cannot update an item:** the item belongs to another store, or its current status has no next step.

## D. Super admin guide

### Sign in

Open `/admin/login`. Use the super admin email with a password or **Continue with Google**. The account must already be a super admin in the database. A customer or seller who uses this page is signed out and told the account is not a super admin.

### Dashboard

`/admin` loads marketplace counts from the database. Zeros mean there are no matching records.

### Sellers

- **Applications** lists stores waiting for a decision. Open an application to approve or reject it.
- **All Vendors** lists stores and opens a vendor detail page.

### Products

- **Products** lists marketplace products. Open a pending product to approve or reject it, or toggle **Feature** to mark products as featured in the database.
- Platform-owned products are products tied to the VAAHAY platform vendor, not to an outside store. Create and manage those from the admin product tools (including image upload).
- Vendor products stay with that vendor. Approving or featuring a vendor product does not transfer ownership or allow editing the vendor’s product details.

### Categories, banners, reviews, coupons, and content

- **Categories** and **Banners** support full create, edit, status toggle, image upload (banners), and confirmed deletion in the database.
- **Reviews** lets super admins filter and moderate customer reviews (**Pending**, **Approved**, **Rejected**, or **Flagged**).
- **Coupons** lets super admins create, edit, activate/deactivate, and delete marketplace discount coupons with expiry dates and usage limits.
- **Content** does not save. Homepage and about copy are part of the site, not this form. The buttons are disabled.

### Orders and inventory

- **All Orders** shows marketplace orders and every vendor’s items on each order. Open an order for item owners, statuses, customer info, and payment status.
- Process item-status changes only where the screen allows it for VAAHAY platform-owned items. External vendor items are monitor-only (`View only`) and fulfilled by their owning vendor.
- **Inventory** follows the same ownership rule: platform-owned stock is editable; external vendor stock is read-only.

### Customers, finance, and reports

- **All Customers** shows customer profiles with search by name, phone, or email. Passwords and tokens are never shown.
- **Commissions** and **Withdrawals** read the stored commission and payout records (`REQUESTED`, `APPROVED`, `PROCESSING`, `PAID`, `REJECTED`). A recorded refund is a ledger entry; it does not call a payment provider.
- **Analytics** and **Notifications** read live database records for the signed-in super admin.
- **Reports** (`/admin/reports`) generates live database-backed Sales, Orders, Vendor, Customer, Commission, Payout, and Product reports with date, vendor, and country filters, and supports **Export CSV**.

### Settings

`/admin/settings` is visible and the fields are disabled. It does not change commission rates, tax, or payment providers.

### Super admin troubleshooting

- **Access denied:** the Firebase user is valid, but the profile role is not super admin.
- **Customer email is blank:** the profile has no email yet. Apply the Firebase profile migration and sign that person in once so the email can be stored.
- **Refund did not return money:** the refund action records the ledger only.

## E. Separate admin guide

Not applicable. The database roles are customer, vendor, and super admin. Do not create a public account and expect an admin role.

## F. Security and account safety

- Use a unique password of at least 6 characters. A longer password is safer.
- Do not share the password or the Firebase reset link.
- Google sign-in uses the Google account that you choose in the popup. Sign out of the browser if you share a computer.
- A role stored in the browser is not accepted. The server reads the role from the profile after it verifies the Firebase token.
- If a sign-in looks unexpected, sign out and reset the password.
- Report a suspicious account to the address on the contact page.

## G. Troubleshooting

| Problem | What to do |
| --- | --- |
| Cannot sign in | Check the email, password, and that Email/Password and Google are enabled in Firebase |
| Google popup blocked | Allow popups for the site, then try **Continue with Google** again |
| Email verification | Open the Firebase mail, or resend it from `/verify-email` |
| Vendor awaiting approval | Stay on `/seller/status` until a super admin approves the store |
| Product awaiting approval | The product stays out of the shop until it is approved |
| Image upload failure | Check the file type, the 5 MB limit, and that the account is an approved seller or super admin |
| Out of stock | The product cannot be added when stock is gone |
| Order not appearing | Refresh **My Orders**. Sellers only see orders that contain their items |
| Payment pending or failed | Cash on delivery stays pending until collection. Simulated failure leaves the order unpaid. No card charge is made |
| Unauthorized access | Sign in with the correct role. Changing the address bar does not grant access |
| Slow page | The home page loads banners, categories, and products separately. A failed section shows an error for that section only |
| Lost connection | Retry the action. If the order page did not confirm an order number, check **My Orders** before placing it again |

## H. Feature availability

Implemented and backed by the database:

- Customer registration, email sign-in, Google sign-in, password reset, profile, wishlist, cart, addresses (create/edit/delete), orders, reviews, and notifications
- Seller registration, approval status, live dashboard metrics, products (add/edit/delete + image upload), inventory, own order items, and notifications
- Super admin dashboard, vendor review, product review & featuring, platform product CRUD, categories, banners, reviews moderation, coupons CRUD, multi-vendor order monitoring & platform item processing, customers, commissions, withdrawals, analytics, live reports with CSV export, and notifications
- Contact form delivery to super admin notifications

Not a live payment capture:

- Card, UPI, net banking, and wallet charges
- Automatic refunds through a payment provider

Visible but not saved:

- Admin **Content**
- Admin **Settings**
- Seller Store, Customers, Reviews, Coupons, Earnings, Payouts, Analytics, and Settings

There is no separate shipping-policy, returns, terms, or privacy page yet. Do not treat marketing copy on the home page as a legal policy.

## I. Administrator deployment appendix

These names are configuration keys. Do not put real values in this guide or in Git.

### Browser

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `VITE_API_URL`
- `VITE_SITE_URL`
- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`

### Server

- `SUPABASE_URL`
- `SUPABASE_SECRET_KEY`
- `FIREBASE_PROJECT_ID`
- `FIREBASE_CLIENT_EMAIL`
- `FIREBASE_PRIVATE_KEY`
- `PORT`
- `CLIENT_URL` (comma-separated browser origins)
- `SITE_URL` (public site origin for the sitemap)
- `PAYMENTS_MODE` (`off` disables simulated payments in development; production always disables them)
- `NODE_ENV=production` on the live API

Never expose `SUPABASE_SECRET_KEY`, `FIREBASE_PRIVATE_KEY`, or `FIREBASE_CLIENT_EMAIL` through a `VITE_` variable.

### Firebase

Enable Authentication → Email/Password and Google. Add authorized domains as hostnames only: `localhost`, the production host, and preview hosts if needed. For password reset, set the action URL to `https://your-domain/reset-password` if the reset page on the site should collect the new password.

### Supabase

Apply the SQL files in `server/migrations` in order (`001` through `007_security_and_rls_hardening.sql`) in the Supabase SQL editor. Migration `007` hardens row-level security policies, prevents role self-escalation, restricts stock RPCs to `service_role`, and adds query performance indexes. Take a backup before applying SQL to a database that already has customers or orders.

Keep the service-role key on the API only. The API bypasses row-level security, so the API must keep checking the Firebase token, the profile role, and resource ownership.

### Automated verification & release steps

1. Back up the database.
2. Apply any new SQL migrations (`001`–`007`) that have not been applied.
3. Set the environment variables on the frontend host and the API host.
4. Run automated verification: `npm test`, `npm run test:e2e`, and `npm run lint`.
5. Build the frontend with `npm run build`.
6. Start the API with `node server/server.js` under `NODE_ENV=production`.
7. Open `/api/health` and confirm it reports that the API is running.
8. Confirm `/api/payments/config` returns `"demo": false` in production.
9. Confirm sign-in, a public product page, `/api/sitemap.xml`, and an unauthorized call to `/api/admin/customers` without a token (`401`).

Do not run `npm run seed`, `seed:demo`, `seed:reset`, or `seed:clean` during a production release.

### Logs

API errors are printed as `[VAAHAY]` or route tags such as `[auth]` and `[payments]`. They should not include passwords or private keys. Health is `GET /api/health`.

### Cleanup of old demo rows

`npm run seed:clean` deletes only records identified by the seed script, and it refuses to run in production. Do not use `seed:reset` against a live database. It is built to delete business rows and is refused unless a separate destructive confirmation variable is set.

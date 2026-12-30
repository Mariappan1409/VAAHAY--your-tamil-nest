# VAAHAY production readiness report

This report describes the repository as inspected and the changes made in this pass. It does not claim a finished production launch. Firebase credentials, the public domain, a payment provider, and a reachable Supabase database are still required.

## 1. Architecture discovered

- Frontend: React 19, Vite 8, Tailwind 4, React Router. Public pages are client-rendered.
- API: Express. Entry point `server/server.js`.
- Database and file storage: Supabase PostgreSQL and Supabase Storage, using the service-role key on the server only.
- Authentication: Firebase Authentication in the browser and Firebase Admin token checks on the API. Marketplace role, vendor status, orders, and products stay in `profiles` and the related tables.
- Roles in the database: `customer`, `vendor`, `super_admin`. There is no separate `admin` role. `/admin` is the super admin area.
- Hosting files present: `firebase.json` for static hosting of `dist`. No `vercel.json` or Render file is in the repository.
- Payments: no card or UPI provider is integrated. Checkout can simulate a result in development. Production refuses that simulation.

## 2. Original demo implementations identified

- Checkout offered “Demo Payment Success”, “Failed”, and “Cancelled”, and the API marked a simulated confirm as `PAID`.
- Cash on delivery was stored as a successful demo payment.
- Admin refunds were stored with a demo gateway label even though no provider was called.
- Contact said the form did not submit, while the button still looked active.
- Admin Content and Settings looked editable and did not save.
- Several seller screens (store, customers, reviews, coupons, earnings, payouts, analytics, settings) are explicit unavailable screens. They do not load sample revenue.
- `src/data/vendor.js` still contains old mock copy, but the application screens do not import it.
- Seed scripts can still create demo accounts. They are not imported at API startup. `npm run seed` refuses. `seed:demo` and `seed:clean` refuse unless `VAAHAY_ALLOW_DEMO=1` and `NODE_ENV` is not production.
- The seed script still contains demo account instructions. Those commands are not part of the running site.

## 3. Changes implemented

- Production cannot confirm a simulated card payment. `NODE_ENV=production` forces `demoPaymentsAllowed()` to false even if `PAYMENTS_MODE=demo`.
- Production cash on delivery confirms the order and leaves `payment_status` as `PENDING`. Development can still simulate a paid result.
- `GET /api/payments/config` tells the checkout page whether simulation is on. The checkout copy matches that mode.
- Payment history for an order is limited to that order’s customer or a super admin.
- Image upload is limited to an approved-role check: vendors may upload to `products` and `vendors`; only a super admin may upload to `categories` and `banners`.
- Admin refund wording now says the ledger was recorded and no provider was called.
- Contact `POST /api/contact` validates the message and notifies super admins. It is rate limited.
- Admin Content and Settings controls are disabled and say they do not save.
- Seller order detail `/vendor/orders/:orderId` opens the real seller order screen instead of the unavailable-screen component.
- Security headers and a small in-memory rate limit were added. CORS accepts a comma-separated `CLIENT_URL` list.
- Public SEO tags, `noindex` on private routes, `public/robots.txt`, and `GET /api/sitemap.xml` were added.
- User guide: `docs/VAAHAY_USER_GUIDE.md`.

## 4. Authentication improvements

Firebase remains the only sign-in provider. Email, Google, password reset, verification, logout, and `onAuthStateChanged` are already wired. The API verifies the bearer token and loads the role from `profiles`. A new Google user stays a customer. This pass did not add a second auth system.

The current `.env` used by the API does not include the Firebase Admin variables. Sign-in cannot succeed until those values, the browser Firebase values, and migration `006_firebase_uid.sql` are in place.

## 5. Authorization and RLS changes

- Unauthenticated `GET /api/admin/customers` returned **401** in this run.
- Upload buckets are now role-checked.
- Payment reads are ownership-checked.
- Service-role access still bypasses Supabase RLS. Authorization for API requests depends on the Express checks. RLS policies were not executed against a live database in this pass because Supabase could not be resolved.
- `robots.txt` is not treated as access control.

## 6. Multi-vendor ownership verification

The existing order and product routes already scope vendor changes to that vendor’s items and platform-owned items to the super admin path. This pass did not change commission rates or those ownership rules. Seller order detail now uses the same seller order page, which calls the seller order API.

A live cross-vendor request was not sent, because creating orders requires the database and a signed-in vendor.

## 7. SEO improvements

- Default title, description, and Open Graph tags are in `index.html`.
- Page changes update the title, description, canonical URL, robots directive, and Open Graph tags.
- Private account, seller, and super admin routes are marked `noindex, nofollow`.
- Approved products can emit Product structured data from the loaded name, price, stock, image, and real review rows. No rating is added when reviews did not load.
- `public/robots.txt` disallows dashboards, cart, checkout, and account routes.
- `GET /api/sitemap.xml` lists the public pages and approved products. It returns **503** until `SITE_URL` is set, which is the result observed here.

The shop is still a client-rendered React app. A crawler that does not run JavaScript will not see product text in the first HTML response. Prerendering or SSR was not added.

There are no shipping, returns, terms, or privacy routes to optimize.

## 8. Performance improvements

No new catalog query was added to the homepage. Font CSS already requests `display=swap`. The sitemap response is cacheable for five minutes and only includes approved products, capped at 5,000.

The main public JavaScript chunk after `npm run build` is about 253 KB (about 78 KB gzipped). Firebase and the shop shell are in that chunk. It was not split further in this pass.

## 9. Deployment configuration requirements

- Set every variable listed in `.env.example` on the correct host. Do not put server secrets in `VITE_` variables.
- Set `NODE_ENV=production` on the API.
- Set `CLIENT_URL` to the real browser origins.
- Set `SITE_URL` and `VITE_SITE_URL` to the public origin, including `https://`, with no path.
- Build with `npm run build` and serve `dist` over HTTPS.
- Point the API at the same Supabase project and apply migrations through `006_firebase_uid.sql` after a backup.
- Do not run seed commands on production.

## 10. Tests executed and actual results

| Check | Result |
| --- | --- |
| `npm run build` | Passed |
| `demoPaymentsAllowed()` with `NODE_ENV=production` and `PAYMENTS_MODE=demo` | Returned false |
| `GET /api/health` | 200, `VAAHAY API is running` |
| `GET /api/payments/config` on the local API | 200, `demo: true` because this process is not production |
| `GET /api/sitemap.xml` without `SITE_URL` | 503 |
| `POST /api/contact` with an empty body | 400, `Enter your name.` |
| `GET /api/admin/customers` without a token | 401 |
| `GET /api/products?limit=1` | **500.** The API log shows `ENOTFOUND` for the Supabase host. This is a network/DNS failure, not a successful catalog test |
| ESLint on the touched files | Failed. New checkout warning was removed by defaulting payment to cash on delivery. Remaining failures include browser-config `process is not defined` on server files, and older React hook warnings in product and seller order screens |
| Unit, integration, role, and browser checkout tests | Not run. There is no project test runner, and Supabase was unreachable |
| `npm audit` | Not used as a pass/fail gate. Known dependency advisories were not cleared in this pass |

## 11. Known limitations

- Card and UPI cannot be captured. Production checkout is cash on delivery with payment pending.
- Refunds are ledger records only.
- Admin Content and Settings do not persist.
- Several seller finance and store screens are unavailable on purpose.
- Legal policy pages do not exist.
- Public pages are client-rendered.
- Rate limiting is in-memory and resets when the API process restarts. It will not be shared across multiple API instances.
- Content-Security-Policy is not set, because a strict policy would need the production Firebase, font, and API hosts.

## 12. External configuration still required

- Firebase web config and Admin service-account values.
- Firebase Email/Password, Google, and authorized domains.
- Supabase URL, service-role key, migration `006`, and storage bucket policies.
- A reachable database. This environment could not resolve the configured Supabase host.
- `SITE_URL` for the sitemap.
- A real payment provider before any non-COD method can be marked paid.
- Google Search Console after the domain exists. The production domain is not recorded in this repository.

## 13. Security issues requiring further action

- **High:** Supabase RLS was not re-tested while the service-role API is the data path. A direct browser Supabase key, if used later, would not understand Firebase users.
- **High:** No payment provider signature check exists, because no provider is connected. Do not point a future confirm route at the simulated confirm handler.
- **Medium:** In-memory rate limits are not a substitute for edge or gateway limits.
- **Medium:** Password policy is still Firebase’s minimum of 6 characters.
- **Medium:** Dependency audit findings were not patched here.
- **Low:** `src/data/vendor.js` still contains unused mock text. It is not on the runtime import path.

## 14. Production launch checklist

- [ ] Database backup taken
- [ ] Migrations through `006_firebase_uid.sql` applied
- [ ] Firebase providers and authorized domains enabled
- [ ] Browser and server environment variables set
- [ ] `NODE_ENV=production` on the API
- [ ] `GET /api/payments/config` returns `demo: false`
- [ ] `SITE_URL` set and `/api/sitemap.xml` returns XML
- [ ] Customer, seller, and super admin sign-in tested with real Firebase users
- [ ] Seller approval and product approval tested
- [ ] Cash-on-delivery order stays `PENDING` for payment
- [ ] A customer token cannot open `/api/admin`
- [ ] A seller token cannot update another seller’s order item
- [ ] HTTPS enabled on the site and API
- [ ] Seed commands not run

**Launch status:** not ready. Authentication configuration, database connectivity, sitemap origin, and a decision about cash-on-delivery versus a real payment provider are still open.

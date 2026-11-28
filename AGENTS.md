# AGENTS.md

Read this handoff before editing, migrating, or deploying. This is the canonical agent guide for **VISH GARAGE / rc-catalog**, an RC product storefront and admin CMS. It is unrelated to the Tableau-to-Luzmo project.

## 1. Where to start

- GitHub: https://github.com/prakash0491/rc-catalog. The local Windows checkout is commonly at Desktop/rc-catalog. Check git status and recent commits first.
- Stack: Next.js App Router / React / TypeScript / Tailwind, Vercel, Neon PostgreSQL with Prisma 6, Cloudinary, Razorpay test checkout, Vitest and Testing Library. Exact versions are in package.json.
- Before shipping code, run npm run typecheck, npm run lint, npm test, and npm run build. The unit suite does not require real service credentials. npm run build generates the Prisma client via prebuild.
- Keep the guest-first storefront. Do not restore customer sign-in or checkout accounts without a product decision. Product content and orders are data, not deployment configuration.
- Never put passwords, connection strings, app or payment keys, cookies, private entrance URLs, backup contents, or customer data in Git, logs, screenshots, chat, or deployment archives. Use .env.example for names/placeholders only.

## 2. Deployment and database map

Snapshot verified 2026-11-28 UTC. Recheck deployment assignments before changing them.

| Purpose | URL | Last verified deployment |
| --- | --- | --- |
| Private development | https://rc-catalog-dev.vercel.app | Commit 4668f38; manually pinned to deployment DqiEmLZjDJniae6u7Rx1Rt9Wh2bs; Vercel sign-in required |
| Public demo | https://rc-catalog-preview.vercel.app | Commit 17274a8; deployment 2PeFiNAF6CZiCjBHgwgwEgqRe68E; no Vercel sign-in for storefront; admin password required |
| Actual production | Not launched | Do not treat either test URL as production |

Both links use the Vercel project prakashs-projects-ac14c3f3/rc-catalog-preview. The public demo is the project's assigned default domain. The private dev URL is a separate, manually assigned alias. They can serve **different code builds but share the same test database and admin account**. A catalog, settings, or credential change in the database can affect both without a redeploy. Keep the unrelated Vercel project rc_garage untouched.

The shared test database is neondb in Neon project rc_car. Its branch is technically named production, but the owner designated that existing branch as **dev only**. Confirm the exact branch and endpoint before any write. A backup branch named backup-dev-before-security-20261128 was created before the security migration; do not use it as an app database. The owner plans to create an isolated production database when ready. No live credentials, customer data, or real orders belong on the current preview/dev setup.

### Release workflow

- Git pushes to main do not trigger a build: vercel.json disables automatic deployment from main. Do not remove the hold without an agreed deploy plan.
- Verify the linked Vercel project and its assigned domains; build from tracked source only (e.g. a git archive), never upload the whole local checkout. Do not include .env.preview, .env.local, or local handoff files.
- Stage in the existing demo project: npx vercel@latest deploy --prod --skip-domain --scope prakashs-projects-ac14c3f3 --yes. Vercel's technical Production target here is **not** the real production environment.
- For the current public demo behavior, add --env ADMIN_DIRECT_DEMO_ENTRY=1 to that staged deployment. This is a deployment-level setting; it is not enabled globally. Leave it unset on dev or a future real production deployment.
- Smoke test the staged build before switching traffic. For **private dev only**, set the dev alias to the verified build; it does not follow future builds. For **public demo only**, confirm the project's only assigned domain is the demo, then promote the verified deployment. Recheck both URLs after changing one. Do not move both by default.
- Verify storefront access, admin sign-in and signed-out boundaries, cart and PIN quotes, plus the changed feature. Test payment lifecycle in Razorpay Test Mode before enabling payments in real production. Do not submit an actual payment or order simply to smoke-test a release.
- The legacy Cloudflare Worker rc-catalog-preview and deployment tooling were retired; do not resurrect or deploy there. Earlier rc_garage build failure for missing Prisma porterBooking types was resolved in the modern build flow by generating Prisma before Next builds.

## 3. Admin, settings and operational notes

- The demo's temporary entry point is /admin on the exact rc-catalog-preview.vercel.app host. It leads to /admin/login and grants an entrance cookie, **not** an authenticated session. Other hosts retain the private-entry requirement. Direct entry is off by default and must be absent in real production. Existing admin authentication, rate limiting and same-origin checks still apply.
- Normal sign-in: POST /admin/api/login accepts form data and redirects (303). src/lib/auth/admin.ts normalizes email and verifies bcrypt; session.ts and jwt.ts issue a 12-hour HttpOnly JWT and validate the database session version. Password changes should increment Admin.sessionVersion to invalidate prior sessions. The private entrance cookie is separate from the auth cookie.
- Local test credentials are managed in gitignored .env.preview with DEV_ADMIN_EMAIL and DEV_ADMIN_PASSWORD; the database stores the canonical login email and a bcrypt hash, not a plaintext password. The file is not read by the deployed app. To apply a credential change, update only the verified test Admin row and verify sign-in on the intended URL. Never run catalog seeding to change a password.
- A previous login mismatch was caused by an unquoted hash character in .env.preview: dotenv interpreted everything after it as a comment. Quote passwords containing such characters, parse with dotenv, and verify the exact intended value without printing it. Clear old Chrome autofill before reproducing a login failure.
- Admin role checks are separate from Vercel protection. Public storefront access does not grant access to the CMS. Keeping demo and dev data separate would require separate database targets, not just different URL labels.
- The demo's Admin Security and Forgot Password pages currently show disabled placeholders. Authenticator enrollment is deferred; email codes are not implemented or sent. Unpublished email-code work was discarded, with no schema change applied. The owner will configure an email sender later. Do not hardcode an inbox, enable incomplete recovery, or assume dev and demo have identical admin UI.
- Admin > Settings controls social URLs, WhatsApp, business details, SEO and delivery PIN fees, backed by BusinessSettings. Use complete social URLs and a WhatsApp number including the country code. src/lib/public-content.ts supplies storefront values and fallbacks. The settings form shows a dismissible confirmation only after the API confirms success, and shows an error otherwise. These settings changes do not require a redeploy.
- Demo stock was raised to a minimum of 10 units across 38 current product records, including those previously out of stock; higher values were preserved and stale stock flags corrected. This was a test-data edit, not a permanent inventory rule. Recheck current counts in the database. Never treat demo prices, stock or delivery settings as real launch data.

## 4. Architecture and invariants

- src/app houses storefront pages, separate admin auth/protected groups, and route handlers. src/components houses UI. src/lib holds commerce, auth, catalog and delivery logic; scripts houses imports; prisma houses schema and migrations; tests holds verification. README.md and SECURITY.md add setup and security checks.
- Request flow: browser -> Next middleware -> server page/route handler -> service module -> Prisma -> Neon. src/lib/prisma.ts creates a lazy module-level PrismaClient using PrismaNeon for Neon hosts and PrismaPg otherwise. Import the shared prisma client in app code, not a competing client. Keep database/payment modules server-only.
- Protect customer privacy and history: public product queries exclude drafts, soft-deleted and inactive products/categories. Order items preserve immutable purchase snapshots. Do not rewrite old order lines to match current product data.
- Guest carts use rc_guest_session. Middleware strips the old customer session from carts and returns 410 for legacy customer auth/wishlist/order APIs. Existing legacy files are not permission to re-enable them.
- Delivery uses src/lib/configured-delivery.ts. Saved PIN rows in Admin Settings are expressed in rupees, one per line; they override the environment fallback when configured. DELIVERY_FEES_PAISE uses integer paise. An unknown PIN returns no quote; known test example: 560001 returned 4900 paise at verification. A zero-fee configured PIN is valid.
- Checkout: add product to guest cart -> quote PIN -> create idempotent order and Razorpay order -> open Razorpay Checkout -> verify payment or process the signed capture webhook -> finalize and decrement stock atomically. Preserve duplicate-event safety, signature checks on the raw webhook body, and server-side validation of prices, amounts, currency and payment identity. A captured mismatch or stock conflict can require manual refund; never silently mark it unpaid or auto-refund it. Admin dispatch records a Porter booking reference and moves eligible paid orders to SHIPPED.
- Razorpay is **test-only** in src/lib/razorpay.ts and rejects live keys. Standard UPI gateway pricing is pay-as-you-go; verify merchant terms before launch. Do not enable live modes as part of a demo fix.
- Security hardening: preserve database rate limits, session version checks, expiry, CSRF/same-origin checks, bounded request bodies and image uploads, and headers. For normal admin form pages, keep Referrer-Policy: same-origin. Using no-referrer there previously caused Chrome form POSTs to send Origin: null and fail with INVALID_ORIGIN. Keep no-referrer on the private entrance redirect; do not weaken the Origin check to work around this.
- Use explicit Zod validation and API envelopes from src/lib/api-utils.ts. Keep catalog money in rupees, payment amounts in paise, timestamps in UTC, and secrets out of client code.

## 5. Local setup, migrations and production blockers

- For local work: npm ci, fill an ignored env from .env.example, then npm run db:generate and npm run dev. On Windows use npm.cmd / npx.cmd when PowerShell script execution is restricted. Start with a disposable or verified test database, not production.
- Runtime uses the pooled DATABASE_URL. Use a verified direct Neon connection for migrations; prisma.config.ts reads DATABASE_URL, so ensure the migration process points it at the direct URL without persisting or exposing secret values. Verify the migration ledger and take a backup before targeting existing data. Use npm run db:migrate for authoring on a disposable dev branch and npm run db:deploy to apply committed migrations to the approved branch.
- The checked-in migration chain assumes earlier tables exist; there is no initial full-schema baseline. Do not blindly run it against an empty database or mark migrations as applied to silence errors. Rehearse bootstrapping separately and reconcile schema and migration history first. The shared test branch already has 202611280001_security_hardening applied (Admin.sessionVersion and SecurityRateLimit).
- npm run db:seed is destructive to catalog data: it recreates categories, products, offers and business settings. Use it only for an approved disposable or initial catalog. SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD are optional seed inputs, not the deployed login source.
- Important configuration: DATABASE_URL, direct connection for migrations, NEXT_PUBLIC_SITE_URL (build-time public origin), distinct ADMIN_JWT_SECRET and CUSTOMER_JWT_SECRET, ADMIN_ENTRY_TOKEN, RATE_LIMIT_SECRET, Razorpay test key ID/secret and webhook secret, Cloudinary credentials. The optional demo entry flag is not a credential. Consult .env.example and the source for exact variable names; verify configuration by names only when possible.
- Before real production: isolate the database and admin credentials; use real pricing/stock and delivery coverage; disable the demo admin shortcut and verify private entry; configure/admin-test the chosen recovery mechanism; rotate test secrets; complete Razorpay merchant activation/KYC and intentionally enable and verify live payments only in production, with signed webhooks and settlement/refund checks; review backups, migration history, observability and rollback. Plan an end-to-end Razorpay sandbox payment and webhook check first; prior deployment smoke tests did not submit a payment.
- Cloudinary assets, Vercel, Neon and Razorpay are separate systems. A healthy build or storefront response alone does not verify uploads, payment settlement or every admin interaction. Name what was actually tested in a handoff.

## 6. Recent change history

| Commit | Change |
| --- | --- |
| f2f9634 | Storefront and admin/checkout updates; Prisma generation before build |
| 51e24eb | Authentication/checkout/upload hardening and security runbook |
| 3ee7ba2 | Retired Cloudflare deployment tooling |
| b5d5f3b | Fixed native form Origin handling while retaining same-origin enforcement |
| 4668f38 | Added success/error feedback to admin settings |
| 9b088a8 | Made demo recovery and credential-change UI visible but disabled |
| 17274a8 | Made /admin a direct sign-in entry on the opted-in public demo host only |

As of the latest code release, typecheck, lint, 252 tests and a Vercel build passed. The public demo's /admin entry, password sign-in and signed-out boundary were verified; the private dev URL still requires Vercel authentication. If reporting a later state, check current aliases and tests rather than treating this snapshot as permanent.

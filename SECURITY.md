# Security and release checks

The current storefront is a development/preview environment. Run security and checkout checks there (or in a disposable environment), not against customer data. Do not enable Razorpay live keys unless that release is separately approved.

## Application protections

- Admin JWTs expire after 12 hours. Route handlers and the admin layout also verify the current database session version; changing or recovering a password invalidates earlier sessions. The private entrance still gates production admin access. Its 24-hour cookie contains a derivative rather than the private URL token. This entrance is an extra layer, not a substitute for authentication.
- Admin, cart, and checkout browser writes require a matching Origin. Razorpay webhooks instead authenticate the bounded raw bytes with a signature. Previously settled payment verification also checks the provider payment ID and handles a refund-required order separately.
- Admin login and recovery, cart writes, and checkout have PostgreSQL-backed rate limits. Vercel deployments use the platform-supplied IP header; other hosts without a configured trusted IP source use a shared bucket. Store keyed identifiers, not raw addresses, and schedule periodic deletion of expired rate-limit rows with the database operator.
- Admin/API and checkout responses have no-store directives; baseline response headers disallow framing and object embeds. Uploads cap request and file sizes, validate the file signature, and do not return provider errors to the browser.
- The pinned transitive overrides in package.json resolve registry-reported advisories without upgrading the Next.js or Prisma major versions. Recheck the overrides during dependency updates.

## Before applying this change to a deployed environment

The temporary `ADMIN_DIRECT_DEMO_ENTRY=1` option makes `/admin` an entry point to sign-in on `rc-catalog-preview.vercel.app` only. Authentication and login rate limits still apply. Do not set it for the real production deployment.

The temporary `vercel.json` Git deployment hold prevents pushes to `main` from automatically deploying this migration-dependent change. It does not change the active deployment. Remove the hold only after the target environments have the migration and secrets and the development smoke tests pass.

1. Back up the database and confirm the intended environment. Apply the additive security migration on the target database before deploying the code. It adds the admin session version and rate-limit table. A fresh database needs the project's baseline/bootstrap process first; do not use the catalogue seed on an existing database.
2. Set an independent random RATE_LIMIT_SECRET and ADMIN_JWT_SECRET (32 bytes minimum), and an independent, URL-safe ADMIN_ENTRY_TOKEN (at least 32 characters). Keep keys out of logs, URLs shared in chat, and Git. Existing admin sessions and entrance cookies require re-entry after deployment. Coordinate any OTP encryption key rotation separately because existing enrollments are encrypted with that key.
3. In staging, verify the private entrance, login, logout, authenticator enrollment/recovery, upload, cart, PIN quote, and Razorpay test flow including payment and webhook reconciliation. Verify platform firewall rules separately; application limits are not an edge denial-of-service protection.
4. Run typecheck, lint, tests, a production build, and npm audit. Treat a clean dependency scan as one check, not a guarantee.

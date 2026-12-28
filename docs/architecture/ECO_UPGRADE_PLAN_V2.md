# ECO upgrade plan V2 (implementation checklist)

Phase 2 of the V2 upgrade. It follows from the [audit](ECO_AUDIT_V2.md). The outcome of every row, with
its verification, is in the status table of [ECO_SYSTEM_DESIGN_V2.md](ECO_SYSTEM_DESIGN_V2.md).

**Priorities.** P0: security and data integrity. P1: performance and reliability. P2: scalability and
monitoring. P3: user interface.

**Rules for the work**

- Keep the architecture: a layered Express backend, PostgreSQL first, Redis optional.
- No new infrastructure is needed to run ECO after the upgrade. Redis, tracing and Prometheus are options.
- No database migration unless a feature cannot work without one.
- Everything is built and tested in a separate copy with a throwaway database, never against live data.
- Production settings (Render, Netlify, Neon) are only documented; a person switches them on.

"Status" is the state at the start of the work: *missing*, *partly* or *present*.

## P0 — Security and data integrity

| # | Feature | Status | Files | Dependencies | Approach | Testing |
|---|---|---|---|---|---|---|
| 14 | Argon2id | missing | `utils/password.js` (new), `auth`, `oauth`, `privacy` services, `scripts/setAdmin.js`, `config/env.js` | none (Node's `crypto.argon2`, Node 24.7 or newer) | One module hashes, verifies both formats and says when a hash is old. Old hashes are replaced at the next sign-in. Rolled out in two steps so no server meets a hash it cannot read. | Unit tests for both formats, sign-in upgrade against a real database |
| 15 | API keys | present | `apps/backend/scripts/checkSecrets.js` (new), CI | none | Scan all tracked files for key patterns before every merge | Run on the repository and on planted samples |
| 16 | RBAC | partly | `routes/redisMonitor.routes.js`, `oauth.controller.js` | none | Administrators only, also for product photos; remove the unused handler | A test calls every admin route as guest, customer and administrator |
| 17 | SQL injection | partly | `middleware/idempotency.js`, scripts, `eslint.config.js` | none | Tagged templates, lint rule against `…Unsafe` | Injection strings against a real database, lint |
| 18 | Rate limiting | partly | `lib/rateLimiter/*`, `middleware/loginThrottle.js`, `utils/visitorAddress.js` (new), `config/env.js` | none | The same rules in memory when Redis is not configured; the visitor's address only counts when it is certain | The existing limiter tests against both stores |
| 19 | Secure cookies | partly | `utils/cookies.js` (new), `authenticate`, `auth.controller`, `cartSession`, `apps/web/netlify.toml` | none | One module, lifetimes from the token settings, no tokens in addresses, `/api` through the shop's own address | Header checks for every cookie, a guest's cart and a sign-in after a reload in a browser |
| 25 | Idempotency keys | present | `middleware/idempotency.js` | none | Refuse a key that was used for another address | Two servers, one key, one order |
| — | Sign-in redirect | missing | `utils/returnUrl.js` (new), `oauth.controller.js` | none | Allow-list for the return address, checked twice | Good and bad addresses, web and app |
| — | Uploads | partly | `utils/images.js` (new), `fileUpload`, `avatarUpload`, `upload.service.js` | `sharp` moves from development to production | Decide by the bytes, re-encode as WebP, no SVG | Real pictures, renamed files, huge pictures |

## P1 — Performance and reliability

| # | Feature | Status | Files | Dependencies | Approach | Testing |
|---|---|---|---|---|---|---|
| 1 | Redis caching | partly | `lib/cache/*`, `product`, `order`, `payment` services | none | Bounded in-memory fallback, one catalogue snapshot, invalidation after stock changes | Query counts, stale-data tests, Redis stopped while serving |
| 4 | WebP | partly | see uploads, one shop picture | `sharp` | see uploads | Format and size before and after |
| 5 | Pagination | partly | wishlist route, service, validator | none | Optional `page` and `limit` | Route tests |
| 6 | N+1 queries | partly | `payment`, `order`, `notification`, `wishlist` services | none | Batching | Query counts before and after |
| 7 | Brotli | missing | `app.js`, `gateway.app.js` | `compression` 1.7.5 → 1.8.2 | Brotli for clients that accept it, gzip for the rest | `Content-Encoding` and sizes |
| 24 | Circuit breakers | missing | `utils/upstream.js` | none | Breaker in the existing helper; every outside call goes through it | Failing fake services |
| 27 | Structured logging | partly | `lib/logger.js`, `lib/requestContext.js` (new), `app.js` | none | Request id on every line, deep redaction, no query values | Log lines captured in tests |
| 29 | API timeouts | partly | all outside calls, `lib/prisma.js` | none | One helper, limits from settings | Services that never answer |
| 30 | Integration tests | missing | `tests/integration/*` (new) | none | Real PostgreSQL, refuses any database that is not local | Repeated runs |
| 31 | Rollbacks, CI | missing | `.github/workflows/ci.yml`, `scripts/release.js`, `scripts/lib/release.js` (new) | none | Checks on every push, a release with a check afterwards and a way back, a runbook | The steps against a pretend Render, the checks against a real backend |

## P2 — Scalability and monitoring

| # | Feature | Status | Files | Dependencies | Approach | Testing |
|---|---|---|---|---|---|---|
| 20 | Horizontal scaling | partly | clean-up jobs, start-up warnings | none | Clean-ups that may run on several servers at once; shared state only in PostgreSQL and Redis | Two servers on one database |
| 21 | Job queues | partly | `lib/jobQueue.js`, `workers/*`, `worker.js` (new) | none | Dead-letter queue, separate worker process, scheduled clean-ups | Jobs that fail for good, a worker next to a server |
| 22 | Stateless servers | partly | see 20 | none | see 20 | see 20 |
| 23 | Load balancing | partly | `health` controller and service, `server.js` | none | Live and ready checks, draining | Stop a server under load |
| 26 | Backups | missing | `scripts/backupDatabase.js`, `scripts/restoreDrill.js`, `scripts/lib/backup.js` (new), runbook | none (`pg_dump`) | Backup, retention and restore test | Backup and restore of the throwaway database |
| 28 | OpenTelemetry | missing | `telemetry.js` (new) | OpenTelemetry packages, `@prisma/instrumentation` | Off unless an exporter is configured | Spans received by a local collector |
| 32 | p95 latency | missing | `lib/latency.js`, `lib/metrics.js` (new), admin page *Performance* | `@prometheus-io/client` | Histogram per route, p50/p95/p99 in the admin, Prometheus and Grafana files | Known delays measured |

## P3 — User interface

| # | Feature | Status | Files | Dependencies | Approach | Testing |
|---|---|---|---|---|---|---|
| 2 | Debouncing | partly | shop: product list and its filters | none | Keep the search; cancel outdated requests of the list | A slow older answer in a test, and in a browser |
| 3 | Lazy loading | partly | shop and admin components | none | `loading` and `decoding` on the remaining images | Search for images without them |
| 8 | Skeletons | partly | shop and admin, every page | none | Placeholders with the size of the content | Slow network in a browser, layout shift measured |
| 9 | Optimistic UI | partly | shop: wishlist and addresses | none | Update at once, roll back on failure | Failing server in a test |
| 10 | Layout shifts | partly | the images of 3 | none | Reserved space | Layout shift measured in a browser |
| 11 | Responsive layouts | present | what the measurement finds | none | Measure every page at five widths | Browser run |
| 12 | Empty states | partly | what the check finds | none | Text plus an action | Browser run with an empty account |
| 13 | Page transitions | missing | shop and admin layouts | none | Short fade, off with reduced motion | Browser run in both modes |

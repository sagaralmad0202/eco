# ECO project audit (before the V2 upgrade)

Audit date: 25 December 2026. Code audited: commit `f64dcb8f` on `main`.
Everything below was checked in the code or by running it. Nothing was changed during the audit.
Rows 2, 8, 9 and 13 were corrected later, when the work showed more than the audit had seen. What else
came to light is listed under [Found during the work](#found-during-the-work).

This is phase 1 of the V2 upgrade. The checklist that follows from it is
[ECO_UPGRADE_PLAN_V2.md](ECO_UPGRADE_PLAN_V2.md), the result is described in
[ECO_SYSTEM_DESIGN_V2.md](ECO_SYSTEM_DESIGN_V2.md). The earlier design documents
([SYSTEM_DESIGN.md](SYSTEM_DESIGN.md), [PRODUCTION_READINESS.md](PRODUCTION_READINESS.md),
[ERROR_HANDLING.md](ERROR_HANDLING.md)) stay as they are.

## What ECO is made of

| Part | Technology | Where it runs |
|---|---|---|
| Shop (`apps/web`) | React 19, Vite 8, Redux Toolkit, Tailwind 4, axios | static files |
| Admin (`apps/admin`) | React 19, Vite 8, TanStack Query 5, Tailwind 4 | Netlify, which passes `/api` on to the backend |
| Mobile app (`apps/mobile`) | Expo 58, React Native 0.88, TypeScript | iOS and Android |
| Backend (`apps/backend`) | Node.js, Express 4, Prisma 6, zod | Render web service |
| Database | PostgreSQL on Neon, 22 migrations | Neon |
| Cache and rate limits | Redis (ioredis), optional | not required to start |
| Background jobs | pg-boss (a queue inside PostgreSQL) | inside the backend process |
| Outside services | Razorpay, Cloudinary, S3-compatible storage, SMTP, Google/Facebook/X sign-in, Gemini | — |

The backend is layered: `routes` → `middleware` → `controllers` → `services` → `lib` (Prisma, Redis,
queue, storage, mail). An optional API gateway (`src/gateway`) can sit in front of it.

## Findings

### Performance

| Category | Existing implementation | Gap | Proposed solution |
|---|---|---|---|
| 1. Redis caching | A cache-aside layer (`lib/cache`) with TTLs, jitter, single flight and pattern invalidation. Redis errors fall back to the database. | Without Redis nothing is cached at all: every product list and every filter panel loads the whole catalogue from the database again. Orders, cancellations and expired reservations change stock without clearing the product caches (a product page can show old stock for 10 minutes). `CACHE_ENABLED` is read but never declared. | Bounded in-memory fallback inside the same cache API, one shared catalogue snapshot, invalidation on every stock change, declare the setting. |
| 2. Search debouncing | Shop search waits and cancels old requests (`useSearchSuggestions`, `useApiRequest`), admin search waits 350 ms and TanStack Query cancels, mobile waits 350 ms. | None in the search box. The product list is different: every change of a filter started a request of its own, and a late answer to an older filter could replace the newer products. | Keep the search; cancel outdated requests of the list. |
| 3. Image lazy loading | Product cards, galleries and home sections choose `lazy`/`eager` and a fetch priority. | About 15 images have no `loading` attribute (cart, checkout, order pages, account, two home sections, admin photos). | Add `loading`, `decoding` and dimensions. |
| 4. WebP | Cloudinary delivers `f_auto,q_auto`; local originals have WebP copies. | Uploaded pictures are stored exactly as sent (up to 10 MB, any format). One 416 KB JPEG ships with the shop. | Convert uploads to WebP on the server; convert that file. |
| 5. API pagination | Products, orders, reviews, notifications and every admin list take a validated `page` and `limit` and return the total. | The wishlist always returns everything. | Optional `page`/`limit` with totals; old clients keep working. |
| 6. N+1 queries | Admin lists read with joins (`lib/adminReads`). | Two queries per item when paid items leave the cart, three count queries per person when a notification is sent, the wishlist is listed twice per click, expired reservations are released one by one without a limit. | Batch them and prove it by counting queries. |
| 7. Brotli | gzip through `compression` 1.7.5 in the backend and the gateway. | No Brotli. | `compression` 1.8, which adds Brotli and keeps gzip as the fallback. |

### UI/UX

| Category | Existing implementation | Gap | Proposed solution |
|---|---|---|---|
| 8. Skeleton loaders | In all three apps. Profile, wishlist and addresses in the shop have their own. | The order history shows a line of text and an order a spinner. While a page loads for the first time, most show the outline of the home page. The admin has one grey outline for every page. | An outline for each kind of page, with the size of its content. |
| 9. Optimistic UI | Cart, notifications and notification settings change at once and roll back. | A heart changes at once only on its own button. The wishlist page and deleting an address wait for the server. | The same pattern for the whole wishlist and for addresses. |
| 10. Layout shifts | Product images sit in boxes with a fixed ratio. | The images listed under 3 have no reserved size. | Width and height, or a ratio box. |
| 11. Responsive layouts | Both web apps are built mobile first. | Never measured. | Measure horizontal overflow at five widths on every page and fix what is found. |
| 12. Empty states | Present for cart, wishlist, orders, notifications and all admin lists. | Checked page by page during the work. | Fill the gaps, with an action where it helps. |
| 13. Page transitions | The admin site fades its pages in. The shop only animates the theme switch. | Pages of the shop change abruptly. | A short fade that is off when the visitor asks for less motion. |

### Security

| Category | Existing implementation | Gap | Proposed solution |
|---|---|---|---|
| 14. Password hashing | bcrypt, cost 12, in pure JavaScript (blocks the event loop). Reset and session tokens are stored as SHA-256. | No Argon2id. | Argon2id from Node's own `crypto`, old hashes stay valid and are upgraded at the next sign-in. |
| 15. API keys | All private keys are read from the environment on the server. Git history was searched: no secret found. | Nothing stops a key from being committed later. | A secret scan in CI. |
| 16. RBAC | Two roles, checked on the server; the account is read again on every request. | The Redis tools also open for every signed-in user when `NODE_ENV` is `development`. An unused handler trusts an email address from the request body. Every signed-in customer can store product photos. | Administrators only; delete the handler; a test that walks through every admin route as a guest and as a customer. |
| 17. SQL injection | Prisma and tagged templates. | Three `…Unsafe` calls (with bound values, so not exploitable). | Tagged templates and a lint rule against the unsafe functions. |
| 18. Rate limiting | Sliding window and per-account login throttle in Redis, shared by all servers. | Off when there is no Redis. The Redis tools and health checks have no limit. Visitors who come through Netlify look like one. | In-memory fallback, a safe way to find the visitor's address behind a proxy, limits on the missing routes. |
| 19. Cookies | HttpOnly, SameSite=Lax, Secure by setting, Origin check plus custom header against CSRF. | Options repeated in four places, lifetimes written by hand. Every route accepts an access token in the address (`?token=`), which ends up in logs. The shop calls the API at another website's address, where browsers drop these cookies. | One cookie module, lifetimes from the token settings, no tokens in addresses, `/api` through the shop's own address. |
| Sign-in redirect (found in addition) | The page to return to after a social sign-in is taken from the request. | It is not checked, so a prepared link could send a one-time sign-in code to another site. | Allow only the shop's own addresses and the app's own link schemes. |
| Uploads (found in addition) | Size limit and a type check. | The type is what the browser claims; SVG is allowed; the file ending comes from the original name. | Decide by the bytes, no SVG, always re-encode. |

### Scalability

| Category | Existing implementation | Gap | Proposed solution |
|---|---|---|---|
| 20. Horizontal scaling | Sessions, carts, idempotency and jobs are in PostgreSQL; the live connection uses Redis pub/sub when there is one. | Clean-up timers run on every server; pictures go to the local disk when no storage is configured. | Clean-ups that do not disturb each other when several servers run them; warnings at start when a setting only fits a single server. |
| 21. Background jobs | pg-boss with retries, for email only. | Jobs that fail for good are only visible in a table; no separate worker process. | Dead-letter queue, a worker entry point, clean-ups as scheduled jobs. |
| 22. Stateless servers | JWT plus refresh tokens in the database. | See 20. | See 20. |
| 23. Load balancing | One health address that also shows database error texts. | No difference between "alive" and "ready"; a server keeps receiving traffic while it stops. | Separate live and ready checks, draining, keep-alive longer than the balancer's. |
| 24. Circuit breakers | A helper with a time limit exists but no code uses it. | None. | Put the breaker into that helper and use it for every outside service. |
| 25. Idempotency keys | Orders and payments require a key, stored in PostgreSQL; webhooks have their own inbox. | A key reused on another address is not noticed. | Compare the address too. |

### Reliability

| Category | Existing implementation | Gap | Proposed solution |
|---|---|---|---|
| 26. Backups | Neon's own history (6 hours on the free plan). | No backup outside Neon, no tested restore. | Backup and restore-test scripts and a runbook. Nothing is switched on in production without approval. |
| 27. Structured logging | pino, JSON, request ids. | Request ids are missing in service logs, sensitive fields are only hidden one level deep, addresses are logged with their query, two `console.error`. | Request context for every line, deeper redaction, readable levels and times. |
| 28. OpenTelemetry | None. | — | Optional tracing of HTTP, Express, Prisma, Redis and outgoing calls. |
| 29. API timeouts | Requests, Redis and the gateway have limits. | Razorpay, storage, mail and social sign-in calls have none; the database pool uses the defaults. | Limits everywhere through one helper. |
| 30. Integration tests | 750 unit and route tests with a mocked database. | Nothing runs against a real PostgreSQL. The 11 tests for a real Redis are always skipped. | A separate suite for a local, throwaway database; both real servers in CI. |
| 31. Rollbacks | None. No CI. | — | GitHub Actions, a check after each deployment, a rollback runbook. Database changes are never rolled back automatically. |
| 32. p95 latency | None. The product requirements ask for a catalogue p95 of 700 ms or less. | — | Latency histograms per route, p50/p95/p99 in the admin, Prometheus and Grafana configuration. |

## Found during the work

The audit read the code. Building, testing and measuring brought more to light. All of it is repaired in
the V2 upgrade, except where the last column says otherwise.

| Area | What was found | Now |
|---|---|---|
| Database | An empty database could not be built from the migrations: one column and one table had once been added by hand. | Two migrations bring both in line. A test compares the result with the schema in the code. |
| Orders | A payment that arrived while its order was being cancelled, or had just expired, could confirm the cancelled order. | The order stays cancelled and the shop is asked to give the money back. |
| Orders | The queries that repeat (row 6) were one per size when ordering, cancelling and paying and when a visitor's cart is taken over, and one per person when a notification is sent. Lists already read their relations with one joined query. | One statement each, whatever the number. |
| Sessions | Two sign-ins in the same second got the same refresh token, and one of them then failed. | Every token has its own id. |
| Sessions | While the database was away, an expired access token signed the customer out. | "Try again" (503). The session stays. |
| Staying up | After a restart of the database, reads failed until the backend was restarted too. | It connects again by itself. |
| Staying up | A job queue that could not start with the server was never started again. Jobs that had failed for good disappeared after a week. | It tries again. Failed jobs are kept in a queue of their own. |
| Staying up | "The database has no connection left" was answered as a mistake of the visitor (400). | 503 with `Retry-After`. |
| Privacy | A hosted server without a mail account wrote whole emails into its log, with the links for a new password. Error messages of the database contained values, and request headers could be logged. | None of it reaches the log. |
| Shop | A wrong current password renewed the session and was sent twice. The form "Update password" did nothing. | Both work. |
| Shop | The session check gave up before a sleeping server had woken, which looked like being signed out. In browsers that block storage the shop did not start. | It waits, and it starts. |
| Shop | The cart was called empty while it was still loading. The way to the checkout waited a fixed 600 ms. The history ended after 50 orders, the quantity list at 9. "Add to bag" in the wishlist only pretended to. | All repaired. |
| Shop | Small pictures were loaded in full size, and 28 fabric photos weighed 12.3 MB. | Small versions; 3.7 MB as WebP. |
| Shop | Buttons without a name for screen readers, colour dots of 15 px, a closed bag panel that the Tab key could reach, a fallback font narrower than Poppins that made text jump. | All repaired. |
| Admin | Cut titles on tablets, pages that jumped when their data arrived, a customer list 21 px wider than a small phone, photos loaded long before they were visible. | All repaired. |
| Phone app | Sign-in had no time limit, and email addresses went into the device log. | Both repaired, and tried in the iPhone simulator. |
| Libraries | Known security holes in installed packages: backend 18, shop 4, phone app 17. | Backend 7 (all in tools behind Prisma, the job queue and zod), shop 0, phone app 12 (build tools). Newer major versions would remove the rest. |
| Tests | Some admin tests depended on the speed of the computer, some backend tests on the developer's `.env`. The API description named two addresses that do not exist. | They run the same everywhere. A test compares the description with the routes. |

## Test state before the upgrade

| Check | Result |
|---|---|
| Backend tests on the developer's computer | 736 passed, 3 failed, 11 skipped; 4 suites failing (`gateway`, `payment.service`, `publicMediaUrl`, `wishlist.service`) |
| Backend tests in a clean checkout, without `.env` | 735 passed, 4 failed, 11 skipped; 4 suites failing (`csrf`, `gateway`, `payment.service`, `redisClient`) |
| Backend lint | no errors |
| Admin tests, lint, build | 56 passed, clean, builds |
| Shop tests, build | 74 passed, builds |
| Shop lint | 24 errors |

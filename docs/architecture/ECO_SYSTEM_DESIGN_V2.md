# ECO system design V2

How ECO is built after the upgrade of December 2026: 32 improvements in performance, user
interface, security, scalability, reliability, monitoring and testing.

| | |
|---|---|
| State | 28 December 2026, built on commit `f64dcb8f` |
| Before this | [Audit](ECO_AUDIT_V2.md) and [plan](ECO_UPGRADE_PLAN_V2.md) |
| Guides for daily work | [Deployment and rollback](DEPLOYMENT_AND_ROLLBACK.md), [Backup and recovery](BACKUP_AND_RECOVERY.md), [Monitoring](../../apps/backend/docs/MONITORING.md), [Testing](../../apps/backend/docs/TESTING.md) |
| Earlier documents, unchanged | [System design](SYSTEM_DESIGN.md) (the basics, for beginners), [Production readiness](PRODUCTION_READINESS.md), [Error handling](ERROR_HANDLING.md) |

**Contents**

1. [Executive summary](#1-executive-summary)
2. [Existing architecture](#2-existing-architecture)
3. [Updated architecture](#3-updated-architecture)
4. [Architecture diagrams](#4-architecture-diagrams)
5. [The 32 improvements](#5-the-32-improvements)
6. [Security architecture](#6-security-architecture)
7. [Performance improvements](#7-performance-improvements)
8. [Scalability and reliability](#8-scalability-and-reliability)
9. [Observability](#9-observability)
10. [Testing and verification](#10-testing-and-verification)
11. [Deployment guide](#11-deployment-guide)
12. [Implementation status](#12-implementation-status)

---

## 1. Executive summary

**What ECO does.** ECO is an online shop for clothing. Customers browse products, keep a cart and
a wishlist, order, pay through Razorpay and follow their orders, in a web shop or a phone app.
Administrators run products, stock, orders, payments, reviews and customers in a separate admin
site. One backend with one PostgreSQL database serves all three.

**Why the improvements were needed.** The base was good: a layered backend, exact money
calculations, orders that cannot be placed twice, stock that cannot be sold twice. The audit found
gaps around it:

- Without Redis there was no cache and no protection against floods or guessed passwords.
- Calls to other companies had no time limit, and after a restart of the database the shop stayed
  down until somebody restarted the backend.
- Nobody could see how fast the API was, and nothing was checked before a release.
- There was no backup outside the database provider.
- Pages jumped while they loaded, and pictures were far larger than needed.

**What changed.** All 32 points were worked on inside the existing architecture. Nothing was
rewritten, no new server is needed, and Redis, tracing and Prometheus stay optional. 30 points are
complete. Two are built and tested but need a decision and a switch by the owner: scheduled backups
(26) and automatic rollbacks (31).

| Measured | Before | After |
|---|---|---|
| Product list for the next visitor | 127 ms, 4 queries | 3 ms, none |
| Catalogue requests per second, 20 callers at once | 226 | 4,121 |
| Placing an order with 8 sizes | 969 ms, 15 queries | 596 ms, 8 queries |
| Largest layout shift on any shop page and width | 0.76 | 0.04 |
| Files of the built shop | 15.8 MB | 6.7 MB |
| Backend tests | 735 passed, 4 failed, none with a real database | 961 passed, plus 85 with a real database |

These numbers come from a developer's computer with an artificial delay of 50 ms for every question
to the database. They compare the old and the new version under the same conditions. They are not
the speed of the live server; that is in [section 7](#on-the-live-server), with all details.

---

## 2. Existing architecture

The state before the upgrade (commit `f64dcb8f`).

### Frontend

| App | Technology | State and requests |
|---|---|---|
| Shop (`apps/web`) | React 19 with the React Compiler, Vite 8, React Router 7, Tailwind 4 | Redux Toolkit and axios: repeats failed reads, shares equal requests, renews the session |
| Admin (`apps/admin`) | React 19, Vite 8, Tailwind 4 | TanStack Query 5 |
| Phone app (`apps/mobile`) | Expo 58, React Native 0.88, TypeScript | its own small client on `fetch` |

### Backend

`apps/backend`: Node.js and Express 4 in CommonJS, one deployable unit. Every request passes the same
layers:

```text
routes → middleware (limits, sign-in, role, validation) → controllers → services → lib (database, cache, queue, mail, storage)
```

A small API gateway (`src/gateway`) can stand in front of it. Background jobs run in the same process.

### Database

PostgreSQL on Neon, 30 models in `apps/backend/prisma/schema.prisma`, read and written through
Prisma 6. A second Prisma client reads relations with joins for the large lists of the admin site.
Money is `Decimal`. Orders keep a copy of names and prices. Stock is reserved for 15 minutes while
the customer pays.

### API communication

JSON over HTTPS under `/api`. Errors have one form: `{ success: false, message, error: { code, … }, requestId }`.
Creating orders and payments needs an `Idempotency-Key`. News for open pages (notifications, order
status) come over a WebSocket. Razorpay reports payments to a signed webhook.

### Authentication

Passwords as bcrypt hashes. An access token (15 minutes) and a refresh token (7 days, used once,
stored only as a hash) in HttpOnly cookies, or as a bearer token for the phone app. Sign-in with
Google, Facebook or X. Two roles: `CUSTOMER` and `ADMIN`.

### Infrastructure

The backend runs on one free Render service behind Cloudflare, the admin site on Netlify, the
database on Neon. There was no Redis, no CI, no monitoring and no backup outside Neon.

---

## 3. Updated architecture

### What is new, in one table

| Area | Before | Now |
|---|---|---|
| Cache | only with Redis | Redis, or the server's own memory; the catalogue is read once a minute instead of once per request |
| Limits against floods and guessing | only with Redis | Redis, or the server's own memory |
| Other companies (Razorpay, email, storage, sign-in, Gemini) | direct calls | one helper with a time limit and a circuit breaker |
| Database | default limits | time limits, reconnects after a restart, one statement for many rows |
| Background work | in the API process, emails only | the same, or a separate worker; failed jobs are kept |
| Log | JSON, partly without request ids | one line per request, ids everywhere, no personal data |
| Monitoring | one health page | three health pages, p50/p95/p99 in the admin site, Prometheus, traces |
| Release | by hand, unchecked | the same way, with checks on every push; optional release with automatic rollback |
| Backups | the provider's history | the same, plus scripts to back up, to restore and to practise it |

### Frontend and backend

- Shop and admin ask for `/api` on their own address, and Netlify passes it on to the backend. So shop
  and API are one website for a browser, which its cookies need. Live news goes directly to the
  backend, because Netlify does not pass on WebSockets. The phone app talks to the backend directly.
- Both sites show an outline of the page while data is on the way, and change hearts, carts and
  addresses at once, with a way back when the server says no.
- The shop cancels requests nobody waits for any more, and never asks twice for a wrong password.
- The backend answers with Brotli or gzip.
- Every answer carries `X-Request-Id`. The same id stands in every log line of the request and of
  the jobs it started.

### Redis caching

Redis stays optional. With `REDIS_URL`, cache, limits and live news are shared by all servers. Without
it, or while it does not answer, each server uses its own memory: at most 20 million characters,
entries no older than 60 seconds, no personal data. Changes that Redis missed are caught up before
it is read again.

### Database access

- One Prisma client for everything, one with joins for lists.
- Orders, cancellations, payments, cart merges and notifications ask the database a fixed number of
  times, whatever the number of sizes or people.
- Rows are locked in a fixed order, so two orders cannot wait for each other.
- Limits: 5 s to connect, 10 s for a free connection, 9 s for a request. What takes longer is
  answered with 503 and `Retry-After`.

### Background workers and job queues

pg-boss, a queue inside PostgreSQL, stays the only queue. The API server works on it itself. With
`RUN_JOBS=false` it only adds jobs, and `npm run worker` does them in a process of its own. A job
that fails is tried again with growing pauses. One that fails every time is kept in a second queue.

### Load balancing

No server keeps anything that another one would miss, so any server can answer any request.
`/api/health/ready` tells a load balancer where to send requests, and a server that is told to stop
says "no" there first and finishes what it has begun.

### Monitoring and observability

Every server writes JSON lines, measures each request, and can hand its numbers to Prometheus and
its traces to any OpenTelemetry receiver. The admin page *Performance* shows the last 24 hours without
any of these.

---

## 4. Architecture diagrams

### 4.1 High-level system architecture

```mermaid
flowchart TB
  subgraph clients["Clients"]
    SHOP["Shop<br/>React, Redux Toolkit"]
    ADMIN["Admin site<br/>React, TanStack Query"]
    PHONE["Phone app<br/>Expo, React Native"]
  end
  NET["Netlify<br/>files of shop and admin site,<br/>passes /api on"]
  subgraph backend["Backend: Node.js and Express on Render"]
    API["API<br/>routes, middleware, controllers, services"]
    JOBS["Background work<br/>emails, expired orders, clean-up<br/>same process, or npm run worker"]
  end
  PG[("PostgreSQL on Neon<br/>shop data, sessions,<br/>idempotency keys, job queue")]
  REDIS[("Redis, optional<br/>cache, limits, live news")]
  subgraph others["Other companies, each behind a time limit and a circuit breaker"]
    RZP["Razorpay<br/>payments"]
    MAIL["Mail provider<br/>SMTP"]
    STORE["S3-compatible storage<br/>uploaded pictures"]
    LOGIN["Google, Facebook, X<br/>sign-in"]
    AI["Gemini<br/>admin assistant"]
  end
  CDN["Cloudinary<br/>catalogue pictures"]

  SHOP & ADMIN -- "HTTPS" --> NET
  NET -- "/api, signed for the shop" --> API
  SHOP & ADMIN -- "WebSocket: live news" --> API
  PHONE -- "HTTPS /api" --> API
  SHOP & PHONE -. "pictures" .-> CDN
  API --> PG
  API <--> REDIS
  API -- "adds jobs" --> PG
  JOBS -- "takes jobs" --> PG
  JOBS --> MAIL
  JOBS --> REDIS
  API --> RZP & STORE & LOGIN & AI
  RZP -- "signed webhook" --> API
```

### 4.2 Request and response lifecycle

```mermaid
flowchart TB
  REQ["Request"] --> HEAD["Security headers, compression,<br/>request id, log, time measurement"]
  HEAD --> CORS["Allowed website? Cookies, JSON up to 100 KB"]
  CORS --> CSRF{"Change from<br/>a foreign website?"}
  CSRF -- "yes" --> E403["403"]
  CSRF -- "no" --> CLOCK["Clock starts: 9 s, 25 s for orders and payments,<br/>55 s for uploads"]
  CLOCK --> LIMIT{"Over the limit<br/>of this address?"}
  LIMIT -- "yes" --> E429["429 with Retry-After"]
  LIMIT -- "no" --> AUTH{"Signed in, account active,<br/>right role?"}
  AUTH -- "no" --> E401["401 or 403"]
  AUTH -- "yes, or not needed" --> IDEM{"Order or payment:<br/>key seen before?"}
  IDEM -- "yes" --> REPLAY["The first answer again"]
  IDEM -- "no" --> VALID{"Input valid?"}
  VALID -- "no" --> E422["422 with the fields"]
  VALID -- "yes" --> SERVICE["Controller, service"]
  SERVICE --> DATA["Cache, database, other companies"]
  DATA --> OK["Answer, packed with Brotli or gzip"]
  SERVICE -- "error, or time is up" --> ERR["One error form with code and request id"]
  OK --> LINE["One log line, one measured time"]
  ERR --> LINE
```

### 4.3 Redis caching flow

```mermaid
flowchart TB
  READ["Read, for example the product list"] --> UP{"Redis answers?"}
  UP -- "yes" --> LATE["Delete first what Redis missed while it was away"]
  LATE --> R{"In Redis?"}
  UP -- "no, or not set up" --> M{"In this server's memory?"}
  R -- "yes" --> HIT["Answer"]
  M -- "yes" --> HIT
  R -- "no" --> SAME{"Is somebody already<br/>reading the same?"}
  M -- "no" --> SAME
  SAME -- "yes" --> SHARE["Wait for that result"]
  SAME -- "no" --> DB[("PostgreSQL")]
  DB --> VER{"Changed since<br/>the read began?"}
  VER -- "no" --> KEEP["Store: Redis 3 to 30 minutes,<br/>memory at most 60 seconds"]
  VER -- "yes" --> ONLY["Do not store"]
  KEEP --> HIT
  ONLY --> HIT
  SHARE --> HIT
  WRITE["Change: price, stock, product, review"] --> DEL["New version for the group,<br/>delete its keys in Redis and in memory"]
```

### 4.4 Authentication and RBAC flow

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant A as API
  participant L as Limits (Redis or memory)
  participant D as PostgreSQL
  B->>A: POST /api/auth/login
  A->>L: attempts for this address and this account
  alt too many
    A-->>B: 429, try again later
  else
    A->>D: read the account
    A->>A: check the password (Argon2id, or bcrypt for older ones)
    opt the hash is an old one
      A->>D: store it again as Argon2id
    end
    A->>D: store the hash of the refresh token
    A-->>B: two HttpOnly cookies, access 15 min, refresh 7 days
  end
  B->>A: GET /api/admin/orders with the cookie
  A->>A: check the signature and the time of the access token
  opt access token expired
    A->>D: take back the refresh token, give out a new pair
  end
  A->>D: read the account again
  alt not signed in or account blocked
    A-->>B: 401
  else role in the database is not ADMIN
    A-->>B: 403
  else
    A-->>B: 200
  end
```

The role inside the token is never used. A changed role or a blocked account counts from the next
request on.

### 4.5 Background job processing

```mermaid
flowchart TB
  EVENT["Order paid, status changed, password forgotten"] --> NOTE["Notification saved,<br/>open pages told at once"]
  NOTE --> Q[("Queue send-email<br/>pg-boss in PostgreSQL")]
  Q --> W{"Taken by one worker:<br/>API server or npm run worker"}
  W --> SMTP["Mail provider<br/>time limit, circuit breaker"]
  SMTP -- "accepted" --> DONE["Marked as sent, so never sent twice"]
  SMTP -- "failed" --> AGAIN{"Tries left?"}
  AGAIN -- "yes, after a longer pause" --> Q
  AGAIN -- "no" --> F[("Queue send-email-failed")]
  F --> LOOK["npm run jobs:failed<br/>shows them, puts them back with --retry"]
  CLOCK["Clocks: every minute, hour, 6 hours"] --> SWEEP["Release stock of unpaid orders,<br/>delete expired keys and tokens"]
```

### 4.6 Deployment and load-balancing architecture

```mermaid
flowchart TB
  DEV["Push to main"] --> CI["GitHub Actions<br/>lint, tests, builds, real PostgreSQL and Redis"]
  CI -- "all checks pass" --> REL["Release: by hand today,<br/>by GitHub when switched on"]
  REL --> CHECK{"Shop still works?"}
  CHECK -- "no" --> BACK["Back to the version before,<br/>the database stays"]
  CHECK -- "yes" --> LIVE["New version takes over<br/>on the API servers"]
  subgraph run["Running it"]
    V["Visitors"] --> NET["Netlify<br/>shop and admin site"] -- "/api" --> CF["Cloudflare"]
    V -- "phone app, live news" --> CF
    CF --> LB["Load balancer of the host<br/>asks /api/health/ready"]
    LB --> A1["API server 1"]
    LB -. "when needed" .-> A2["API server 2, 3, …"]
    A1 & A2 --> PG[("PostgreSQL<br/>through the Neon pooler")]
    A1 & A2 <--> R[("Redis<br/>needed from 2 servers on")]
    W["Worker, optional"] --> PG
  end
```

Today one API server runs on Render's free plan. The dotted part is prepared and tested with two
servers on one computer, not with a real load balancer.

### 4.7 Monitoring and logging architecture

```mermaid
flowchart TB
  subgraph server["Every API server and worker"]
    LOG["Log: one JSON line per event<br/>request id, no personal data"]
    TIMES["Times of the last 20,000 requests"]
    COUNT["Counters and histograms"]
    SPANS["Steps of a request"]
  end
  LOG --> HOST["Log of the host"]
  TIMES -- "p95 over its target" --> LOG
  TIMES --> PAGE["Admin page Performance<br/>p50, p95, p99 up to 24 h"]
  COUNT -- "/api/metrics, with a token" --> PROM["Prometheus, optional"]
  PROM --> GRAF["Grafana dashboard"]
  PROM --> ALERT["11 alerts"]
  SPANS -- "OTLP over HTTP" --> TRACE["Trace receiver, optional"]
  HEALTH["/api/health, /live, /ready"] --> WHO["Render, load balancer, people"]
```

---
## 5. The 32 improvements

How to read this part:

- **Files** are paths inside `apps/backend`, unless they start with `apps/`, `docs/`, `ops/` or `.github/`.
  Only the main ones are named. "(new)" means created by this work.
- **Settings** are environment variables. `apps/backend/.env.example` describes each one.
- **Status** follows the scale of the task: COMPLETED means built and verified, PARTIALLY COMPLETED
  means that something is left which the last row names.

### Performance

#### 1. Redis caching

| | |
|---|---|
| Problem | Without Redis nothing was cached: every product list and every filter panel read the whole catalogue from the database. Orders changed the stock without clearing the cached product pages, so a page could show old stock for 10 minutes. |
| Before | A cache in Redis with expiry times and one shared read for equal requests. Redis errors fell back to the database. |
| Changed | A small cache in the server's memory for the time without Redis. One shared copy of the catalogue for lists, filters, menu and search box. Every change of stock, price or product clears what shows it. |
| Approach | Cache-aside behind one module, `lib/cache`; the rest of the code does not know where values are kept. |
| How it works | A read looks into the cache, then into the database, and stores the result. Each group of keys has a version that changes with every deletion. A result is only stored when the version is the same as before the read, so an old price cannot slip in after a change. Deletions that Redis missed are caught up before it is read again. Kept for: product page 10 min, lists and filters 3 min, departments 30 min, reviews 15 min, profile 5 min; in memory never longer than 60 s, and never personal data. |
| Files | `src/lib/cache/memoryStore.js` (new), `src/lib/cache/cacheService.js`, `src/services/product.service.js`, `src/services/inventory.service.js` (new), `src/services/admin/*.service.js` |
| Dependencies | none |
| Settings | `REDIS_URL` (optional), `CACHE_ENABLED`, `REDIS_CONNECT_TIMEOUT_MS`, `REDIS_COMMAND_TIMEOUT_MS` |
| Tested | `cacheWithoutRedis.test.js`, `catalogueSnapshot.test.js`, `integration/catalogue.test.js`: second visitor without a query, no old data after a change on this or another server, Redis stopped while serving. Measured: next visitor 127 → 3 ms. A real Redis takes part on GitHub; on the developer's computer a stand-in that speaks the Redis protocol was used. |
| Status | COMPLETED |

#### 2. Search debouncing

| | |
|---|---|
| Problem | The search boxes were fine. In the product list every change of a filter started another request, and a late answer to an older filter could replace the newer products. |
| Before | Search waits until the typing pauses (shop 250 ms, admin and phone app 350 ms) and cancels the request before. |
| Changed | The product list and the filter panel cancel outdated requests as well. |
| Approach | `AbortController`, as in the search box. |
| How it works | Each new choice cancels the running request. The store ignores a cancelled one, so it neither shows an error nor old products. |
| Files | `apps/web/src/pages/SaleCollection.jsx`, `apps/web/src/components/home/SectionFindFavorite.jsx`, `apps/web/src/redux/slices/productsSlice.js`, `apps/web/src/services/productsApi.js` |
| Dependencies | none |
| Settings | none |
| Tested | `shopPages.test.jsx` ("the answer to an earlier filter never replaces the newer one"), `errorUi.test.jsx` for the search box; in a real browser the old request shows up as cancelled. |
| Status | COMPLETED |

#### 3. Image lazy loading

| | |
|---|---|
| Problem | About 15 places had no rule for loading, so the browser fetched their pictures although nobody could see them yet. Some thumbnails used the full-size photo. |
| Before | Product cards, galleries and home sections already chose between early and late loading. |
| Changed | The remaining pictures in cart, checkout, orders, account and admin load when they come near the screen. Small pictures ask for the small stored copy. |
| Approach | The browser's own `loading="lazy"` and `decoding="async"`; the first big picture of a page still loads first. |
| How it works | `Thumb` is the one component for small product pictures. Its box has a fixed size, so nothing moves when the picture arrives. |
| Files | `apps/web/src/components/common/Thumb.jsx` (new), cart, checkout, order and account pages of the shop, `apps/admin/src/components/ProductPhotos.jsx`, `apps/admin/src/components/ui.jsx` |
| Dependencies | none |
| Settings | none |
| Tested | Counted in a browser: photos loaded too early in the admin product list 4 → 0. Data for the first visit of the home page 546 → 429 KB, list 459 → 320 KB (product photos not counted). |
| Status | COMPLETED |

#### 4. WebP image optimization

| | |
|---|---|
| Problem | Uploaded pictures were stored exactly as they came, up to 10 MB. 28 fabric photos of the shop weighed 12.3 MB, a background picture 416 KB. |
| Before | Cloudinary already delivers the catalogue photos in the best format for each browser. |
| Changed | Every upload becomes WebP. The photos that ship with the shop were converted. |
| Approach | `sharp` on the server, quality 82. The content decides what a file is, not its name. Size and effort suit a small server: a photo of 12 megapixels needs 0.1 s of processor time. |
| How it works | A picture is decoded, turned upright, limited to 2,000 px (profile pictures 512 px) and written again, which also removes camera data such as the place. Animated GIFs stay animated. SVG and pictures over 50 million pixels are refused. Fallbacks: JPEG, PNG and GIF are still accepted as input; without the library, uploads answer 503 and the shop goes on. Unpacked, a photo takes about 40 MB. So one is converted after the other, and at most five uploads are open at the same time; the next is asked to wait. |
| Files | `src/utils/images.js` (new), `src/middleware/onePicture.js` (new), `src/services/upload.service.js`, `src/middleware/fileUpload.js`, `src/middleware/avatarUpload.js`, `apps/web/src/assets/fabric/*.webp` |
| Dependencies | `sharp` moved from the development to the production dependencies |
| Settings | none new; `STORAGE_*` decides where pictures are kept |
| Tested | `upload.service.test.js` with real pictures, renamed files and oversized ones; `pictureUpload.test.js` (too large, two at once, many at the same time). Measured: fabric photos 12.3 → 3.7 MB, background 416 → 15 KB. |
| Status | COMPLETED |

#### 5. API pagination

| | |
|---|---|
| Problem | The wishlist always came whole. The shop only ever showed the newest 50 orders. |
| Before | Products, orders, reviews, notifications and all admin lists already took a checked `page` and `limit` and returned the total. |
| Changed | The wishlist takes them too. The order history loads page by page. Lists inside a request have a maximum length. |
| Approach | The existing form: `?page=2&limit=20`, answer with `pagination: { page, limit, total, totalPages }`. |
| How it works | `limit` is at most 50 (admin 100). A wrong value answers 422 with the field. Without the two parameters the wishlist comes whole as before, so older apps keep working. |
| Files | `src/services/wishlist.service.js`, `src/middleware/validators/wishlist.validators.js`, `src/utils/pagination.js`, `apps/web/src/pages/Account.jsx` |
| Dependencies | none |
| Settings | none |
| Tested | `integration/catalogue.test.js` (right size, no product twice, all counted), `integration/account.test.js`, `integration/orders.test.js`, `accountPages.test.jsx` (no order twice) |
| Status | COMPLETED |

#### 6. N+1 queries

| | |
|---|---|
| Problem | Orders, cancellations, payments and taking over a visitor's cart asked the database once or twice per size, notifications several times per person. |
| Before | Lists already read their relations with one joined query. |
| Changed | One statement for all rows. |
| Approach | PostgreSQL's `unnest` with the ids and amounts, through Prisma's tagged templates. Checks such as "enough in stock" are part of the same statement. |
| How it works | See `changeStock` in `inventory.service.js`: it locks the sizes in the order of their ids, changes only those that have enough, and returns what it changed. When one size is missing, the whole order is undone. |
| Files | `src/services/inventory.service.js` (new), `src/services/order.service.js`, `src/services/payment.service.js`, `src/services/cart.service.js`, `src/services/wishlist.service.js`, `src/services/notifications/notification.service.js` |
| Dependencies | none |
| Settings | none |
| Tested | Queries are counted in the integration tests; one item and eight must need the same number. Measured with 8 sizes: ordering 15 → 8, confirming a payment 21 → 5, cancelling 11 → 4. A heart in the wishlist: 8 → 5. |
| Status | COMPLETED |

#### 7. Brotli compression

| | |
|---|---|
| Problem | Answers were packed with gzip only. |
| Before | `compression` 1.7.5 in the backend and in the gateway. |
| Changed | Brotli for clients that accept it, gzip for the rest, nothing for small answers. |
| Approach | The same library in a newer version. |
| How it works | It reads `Accept-Encoding` of the request. Brotli runs at level 4, the library's default for answers that are packed on the fly. |
| Files | `src/app.js`, `src/gateway/gateway.app.js`, `package.json` |
| Dependencies | `compression` 1.7.5 → 1.8.2 |
| Settings | none |
| Tested | `compression.test.js` checks `Content-Encoding` for three kinds of clients. Measured for 50 products: 618,778 bytes plain, 54,280 gzip, 47,905 Brotli (12 % less than gzip). On the live service Cloudflare already re-packs answers with Brotli, so visitors there gain little; the change counts on every other host. |
| Status | COMPLETED |

### UI/UX

#### 8. Skeleton loaders

| | |
|---|---|
| Problem | While a page loaded for the first time, most pages showed the outline of the home page. The order history showed a line of text, an order a spinner. The admin had one grey outline for everything. |
| Before | Profile, wishlist, addresses and product cards had outlines of their own. |
| Changed | Each kind of page has an outline with the size and place of its content. The header shows the real logo at once. |
| Approach | One small building block (`Bone` in the shop, `Blocks` and `Outline` in the admin) and an outline beside each page. |
| How it works | The outline appears while the code or the data of a page is on the way. Screen readers hear "loading" once and nothing of the grey boxes. |
| Files | `apps/web/src/components/skeletons/*` (4 new), `apps/web/src/components/common/Logo.jsx` (new), `apps/admin/src/components/ui.jsx`, `apps/admin/src/components/ListPage.jsx` |
| Dependencies | none |
| Settings | none |
| Tested | `outlines.test.jsx`, `accountPages.test.jsx`; every page looked at in a browser with a slow connection; the layout shift in row 10 measures how well outline and content match. |
| Status | COMPLETED |

#### 9. Optimistic UI

| | |
|---|---|
| Problem | A heart changed at once only on its own button. The wishlist page and deleting an address waited for the server. |
| Before | Cart, notifications and notification settings changed at once and went back after a failure. |
| Changed | The same for the whole wishlist and for deleting addresses. |
| Approach | Redux Toolkit: change first, remember what is on its way, undo only that change when it fails. |
| How it works | All hearts for a product and the wishlist page read the same state. When one of two changes fails, only that one goes back, and a message says why. |
| Files | `apps/web/src/redux/slices/wishlistSlice.js`, `apps/web/src/hooks/useWishlistToggle.js`, `apps/web/src/pages/Account.jsx` |
| Dependencies | none |
| Settings | none |
| Tested | `wishlist.test.js` (5 tests, among them "a refused change takes back only itself"), `accountPages.test.jsx` |
| Status | COMPLETED |

#### 10. Prevent layout shifts

| | |
|---|---|
| Problem | Pages jumped while loading. The worst case was 0.76 (order history); up to 0.1 counts as good. |
| Before | Product pictures had boxes with a fixed ratio. |
| Changed | Room is reserved for everything that comes later, and the fallback font is as wide as the real one. |
| Approach | Measured first, on every page at five widths, then repaired from the worst down. |
| How it works | Outlines have the height of the content (row 8). Pictures have a box. `size-adjust` for the fallback of Poppins keeps line breaks where they are when the font arrives. |
| Files | `apps/web/src/index.css`, `apps/web/index.html`, the pages and outlines of row 8, `apps/admin/src/pages/*` |
| Dependencies | none |
| Settings | none |
| Tested | Measured in a browser: shop at most 0.038 (before 0.758), admin at most 0.014 (before 0.290). |
| Status | COMPLETED |

#### 11. Responsive layouts

| | |
|---|---|
| Problem | Built for all sizes, but never measured. |
| Before | Both web apps are designed for phones first. |
| Changed | What the measurement found: the customer list of the admin was 21 px wider than a small phone, titles were cut on tablets, colour dots were too small to hit. |
| Approach | Every page at 320, 390, 768 (admin 820), 1024 and 1440 px, with a script that reports everything wider than the screen. |
| How it works | Tables become stacked rows on a phone. Titles wrap instead of being cut. The touch area of a colour dot is larger than the dot. |
| Files | `apps/admin/src/components/ui.jsx`, `apps/admin/src/components/ListPage.jsx`, `apps/admin/src/pages/Customers.jsx`, `apps/web/src/components/product/ProductCard.jsx`, `apps/web/src/components/product/QuickViewPanel.jsx` |
| Dependencies | none |
| Settings | none |
| Tested | Measured: no page of shop or admin is wider than the screen at any of the five widths. Chromium only. |
| Status | COMPLETED |

#### 12. Empty states

| | |
|---|---|
| Problem | "Could not be loaded" sometimes looked like "nothing there": the cart was called empty while it was still loading, and so were addresses and the wishlist after a failure. |
| Before | Cart, wishlist, orders, notifications and all admin lists had texts for "empty". |
| Changed | Loading, empty and failed are three different states with a text and an action each. |
| Approach | The empty text appears only when the server has said that there is nothing. |
| How it works | A search without results leads back to all products, an empty order history to the shop. A failure offers "Try again". |
| Files | `apps/web/src/components/shop/ProductGrid.jsx`, `apps/web/src/pages/{Account,Cart,OrderDetail}.jsx`, `apps/web/src/redux/slices/wishlistSlice.js`, `apps/admin/src/components/ui.jsx` |
| Dependencies | none |
| Settings | none |
| Tested | `shopPages.test.jsx`, `accountPages.test.jsx`, `wishlist.test.js`, `outlines.test.jsx` |
| Status | COMPLETED |

#### 13. Smooth page transitions

| | |
|---|---|
| Problem | Pages of the shop changed abruptly, and the first visit to a page waited for its code. |
| Before | The admin site fades its pages in. The shop only animated the change between light and dark. |
| Changed | A short fade in the shop. The code of the pages people open next is fetched ahead. |
| Approach | CSS only; no animation library. |
| How it works | New content fades in for 180 ms. Visitors who asked their device for less motion get none. List, product page and cart are fetched when the page on the screen is complete, and not at all with a data saver or a 2G connection. |
| Files | `apps/web/src/index.css`, `apps/web/src/App.jsx`, `apps/web/src/lib/preloadPages.js` (new) |
| Dependencies | none |
| Settings | none |
| Tested | In a browser with and without reduced motion. Fetching ahead first slowed the home page's largest picture; now it waits, and the picture is there after 2.34 s instead of 2.59 s (slow phone, section 7). |
| Status | COMPLETED |

### Security

#### 14. Argon2id password hashing

| | |
|---|---|
| Problem | bcrypt ran in pure JavaScript and held up the whole server for about 0.3 s per sign-in. |
| Before | bcrypt with cost 12. No plain-text passwords anywhere. |
| Changed | New passwords are hashed with Argon2id. Old hashes stay valid and are replaced at the next sign-in. |
| Approach | `crypto.argon2` of Node itself, with the settings OWASP recommends: 19 MiB of memory, 2 passes, 1 lane, a random salt of 16 bytes. |
| How it works | One module hashes, checks both kinds and says when a hash is due for renewal. It works outside the event loop, so other requests go on. An unknown email address costs the same time as a wrong password. |
| Files | `src/utils/password.js` (new), `src/services/auth.service.js`, `src/services/oauth.service.js`, `src/services/privacy.service.js`, `scripts/setAdmin.js` |
| Dependencies | none; needs Node 24.7 or newer. `bcryptjs` stays for the old hashes. |
| Settings | `PASSWORD_HASHING` (`argon2id` or `bcrypt`). Empty means Argon2id, except on a developer's computer that uses a shared database. |
| Tested | `password.test.js` (also against a hash of the reference implementation), `passwordRenewal.test.js`, `integration/auth.test.js`. Measured: 16 ms instead of 290 ms per password. |
| Status | COMPLETED. Goes live in two steps, see [section 11](#11-deployment-guide). |

#### 15. Secure API keys

| | |
|---|---|
| Problem | Nothing stopped a key from being committed by accident, and the repository is public. |
| Before | All private keys are read from the environment on the server. The history of the repository was searched: no secret was found. |
| Changed | A check of all files for keys and passwords, in CI and by hand. |
| Approach | A script of its own without packages, so no other company sees the files. |
| How it works | It knows the form of 13 kinds of keys (Google, Razorpay, Neon, Brevo, Render, GitHub and others), addresses with a password, and filled-in private settings in `.env` files. It reports file, line and kind, never the value. |
| Files | `scripts/checkSecrets.js` (new), `.github/workflows/ci.yml` (new) |
| Dependencies | none |
| Settings | none. The front ends only contain public values (`VITE_*`, `EXPO_PUBLIC_*`): addresses, public sign-in ids, contact data. |
| Tested | `checkSecrets.test.js` with planted samples; run on this repository: nothing found in 962 files |
| Status | COMPLETED |

#### 16. RBAC (role-based access control)

| | |
|---|---|
| Problem | The Redis tools were open to every signed-in user when the server ran in development mode. An unused handler believed an email address from the request. Every customer could store product photos. |
| Before | Two roles, `CUSTOMER` and `ADMIN`, checked on the server for every admin address. |
| Changed | The Redis tools and product photos are for administrators only; customers can only change their own picture. The handler is gone. A test knows the rule of every address. |
| Approach | The rule belongs to the router (`requireRole("ADMIN")`), so a new admin address cannot forget it. |
| How it works | Every request reads the account again. The role in the token does not count. What belongs to somebody else answers 404, as if it did not exist. |
| Files | `src/middleware/authenticate.js`, `src/routes/redisMonitor.routes.js`, `src/controllers/redisMonitor.controller.js`, `src/controllers/oauth.controller.js`, `src/controllers/upload.controller.js` |
| Dependencies | none |
| Settings | none |
| Tested | `integration/access.test.js` reads all addresses from the running app and calls them as visitor, customer and administrator. An address without a written rule fails the test. |
| Status | COMPLETED |

#### 17. SQL injection prevention

| | |
|---|---|
| Problem | Three calls used Prisma's "unsafe" functions. They passed values separately, so they could not be exploited, but the next change might. |
| Before | Prisma everywhere, raw SQL as tagged templates, input checked with zod. |
| Changed | No unsafe calls any more, and a lint rule that forbids them. |
| Approach | `` $queryRaw`…` `` turns every value into a parameter. |
| How it works | Values never become part of the SQL text. Sorting and filters come from fixed lists. |
| Files | `src/middleware/idempotency.js`, `scripts/dbprobe.js`, `eslint.config.js` |
| Dependencies | none |
| Settings | none |
| Tested | `integration/catalogue.test.js` ("words that look like SQL are only words"), lint |
| Status | COMPLETED |

#### 18. Rate limiting

| | |
|---|---|
| Problem | Without Redis there were no limits at all, also not for guessing passwords. Behind Netlify, all visitors of the shop would have looked like one. |
| Before | A sliding window per address of the API and a lock per account, both in Redis. |
| Changed | The same rules in the server's memory when there is no Redis. The visitor's address is only believed when a known proxy vouches for it. Limits for the Redis tools. More room for what is rightly done often: product photos, messages from Razorpay, renewing a session. |
| Approach | One interface, two stores. Randomised tests compare them. |
| How it works | For requests through the shop's address, Netlify names the visitor's address and signs that; the backend checks the signature. Per minute: 100 reads, 30 changes, 5 sign-in requests, 5 orders or payments, for each user, or for the network address when nobody is signed in. Sign-up, sign-in and password mails have longer limits on top. After 5 wrong passwords an account is locked for 15 minutes. With Redis the count is shared by all servers. When Redis fails, sensitive addresses answer 503 and the others go on. |
| Files | `src/lib/rateLimiter/memoryStore.js` (new), `src/lib/rateLimiter/limiter.js`, `src/lib/rateLimiter/policies.js`, `src/middleware/rateLimiter.js`, `src/middleware/loginThrottle.js`, `src/config/proxies.js` (new), `src/utils/visitorAddress.js` (new) |
| Dependencies | none (`ipaddr.js` was there with Express) |
| Settings | `RATE_LIMIT_ENABLED` (on by default on a hosted server), `RATE_LIMIT_*`, `LOGIN_*`, `TRUST_PROXY`, `NETLIFY_PROXY_SECRET` (new) |
| Tested | `memoryRateLimiter.test.js` (600 random requests and 1,500 random sign-ins give the same answers as the scripts for Redis), `proxies.test.js`, `visitorAddress.test.js`, `redis.integration.test.js` (CI). Two visitors through an imitation of Netlify: one used up the sign-in limit, the other one could go on. |
| Status | COMPLETED |

#### 19. Secure cookies

| | |
|---|---|
| Problem | Cookie options stood in four places. Every address accepted an access token in the URL, which ends up in logs. The shop was built to call the API at another website's address, and browsers do not keep SameSite cookies there: a guest's cart stayed empty, and a sign-in was gone after a reload. |
| Before | HttpOnly and SameSite=Lax, Secure by setting, protection against requests from other websites. |
| Changed | One module for all cookies. Each lives as long as the token in it. No tokens in addresses. The shop asks for `/api` on its own address, as the admin site did before. |
| Approach | HttpOnly, Secure, SameSite=Lax. Against CSRF: the `Origin` must be allowed, and a custom header is required. |
| How it works | The refresh cookie only travels to `/api/auth`. Secure is on by default on every hosted server. |
| Files | `src/utils/cookies.js` (new), `src/utils/duration.js` (new), `src/middleware/authenticate.js`, `src/middleware/cartSession.js`, `src/controllers/auth.controller.js`, `apps/web/netlify.toml`, `apps/web/public/_redirects` (deleted: it would win over `netlify.toml`) |
| Dependencies | none |
| Settings | `COOKIE_SECURE`, `JWT_ACCESS_EXPIRES_IN`, `JWT_REFRESH_EXPIRES_IN` |
| Tested | `cookies.test.js`, `integration/auth.test.js` ("another website cannot use a visitor's session"). In a browser, with the built shop: on two websites cart and sign-in are lost, through the shop's own address both stay. |
| Status | COMPLETED |

Two more security points came up in the audit and are repaired as well:

- **Return address after a social sign-in** (`src/utils/returnUrl.js`, new): only the shop's own pages and
  the phone app are allowed, checked at the start and at the end. Tested in `returnUrl.test.js`.
- **Uploads** (`src/utils/images.js`, new): the content decides, SVG is refused, every picture is written
  again. See row 4.

### Scalability

#### 20. Horizontal scaling

| | |
|---|---|
| Problem | Clean-up timers ran on every server at once, and settings that only fit one server went unnoticed. |
| Before | Sessions, carts, idempotency keys and jobs were already in PostgreSQL. |
| Changed | Several servers can clean up without disturbing each other. A server says at the start what is missing for a second one. |
| Approach | Shared state only in PostgreSQL and Redis; no elected leader. |
| How it works | Releasing an expired order succeeds only once, whoever tries. Live news go through Redis to all servers. Without `REDIS_URL` or storage keys the log warns: "works per server". |
| Files | `src/lib/reservationSweep.js`, `src/services/order.service.js`, `src/config/env.js`, `src/server.js` |
| Dependencies | none |
| Settings | `REDIS_URL`, `STORAGE_*` |
| Tested | `integration/twoServers.test.js`: two real servers and a worker on one database (sign-in, cart, one click on both servers, the last piece sold once) |
| Status | COMPLETED |

#### 21. Background job queues

| | |
|---|---|
| Problem | Jobs that failed for good disappeared after two weeks at the latest. A queue that could not start with the server never started. |
| Before | pg-boss, a queue inside PostgreSQL, for emails. |
| Changed | A second queue for failed jobs with a command to look at them, a worker process, and a start that is tried again. |
| Approach | Keep pg-boss: it needs no further server and is as safe as the database. |
| How it works | See [diagram 4.5](#45-background-job-processing). A failed job is tried again with growing pauses (emails 5 times), then kept in `<name>-failed`. A job belongs to one worker at a time; an email that was sent is marked, so a repetition does not send it twice. Pictures are still converted during the upload, because the answer needs the result. |
| Files | `src/lib/jobQueue.js`, `src/lib/backgroundWork.js` (new), `src/worker.js` (new), `src/workers/emailWorker.js`, `scripts/failedJobs.js` (new) |
| Dependencies | none |
| Settings | `RUN_JOBS`, `SERVICE_NAME` |
| Tested | `emailQueue.test.js`, `integration/jobs.test.js`, `integration/twoServers.test.js` |
| Status | COMPLETED |

#### 22. Stateless servers

| | |
|---|---|
| Problem | Uploaded pictures go to the server's own disk when no storage is set up, and other servers cannot see them. |
| Before | No session in memory: a signed access token, and refresh tokens in PostgreSQL. |
| Changed | What is only kept per server is now written down, limited and harmless: cache (60 s), limits, measured times. |
| Approach | Memory is only a copy or a counter, never the only place of something important. |
| How it works | Any server can answer any request, and can be stopped at any time. |
| Files | `src/config/env.js` (list of what works per server), `src/lib/cache/memoryStore.js`, `src/lib/rateLimiter/memoryStore.js` |
| Dependencies | none |
| Settings | `STORAGE_*` for uploads, `REDIS_URL` for shared limits |
| Tested | `env.test.js` ("a server without Redis starts and says what then works per server"), `integration/twoServers.test.js` |
| Status | COMPLETED |

#### 23. Load balancing

| | |
|---|---|
| Problem | One health page for everything. A server that was about to stop still got requests. |
| Before | `/api/health`, which also showed error texts of the database. |
| Changed | Separate answers for "alive" and "ready", an orderly end, and connections that stay open longer than those of the load balancer. |
| Approach | The usual three signals: live, ready, stopping. |
| How it works | On a stop signal `/api/health/ready` says 503, the server finishes its requests, ends jobs and closes the database, at most 25 s later. Connections stay open for 65 s. The recommended architecture stands in [Deployment and rollback](DEPLOYMENT_AND_ROLLBACK.md#more-than-one-server). |
| Files | `src/controllers/health.controller.js`, `src/services/health.service.js`, `src/lib/lifecycle.js` (new), `src/server.js` |
| Dependencies | none |
| Settings | `SHUTDOWN_DELAY_SECONDS`; the health check path in the settings of the host |
| Tested | `integration/twoServers.test.js` ("a server that is told to stop finishes what it is doing, and says no to new visitors"). Not tested with a real load balancer. |
| Status | COMPLETED. The path in Render has to be set by the owner. |

#### 24. Circuit breakers

| | |
|---|---|
| Problem | When another company did not answer, every customer waited for it. |
| Before | A helper with a time limit existed, but no code used it. |
| Changed | All calls to Razorpay, email, storage, social sign-in and Gemini go through it, and it has a circuit breaker. |
| Approach | One file of our own (150 lines with its comments) instead of a library, because every call needs the same helper for time limits anyway. |
| How it works | After 5 failures in a row a service is left alone for 30 s, and callers get 503 `UPSTREAM_UNAVAILABLE` with `Retry-After` at once. Then one call tries again. A refusal, such as a declined card, is no failure. Each server decides for itself. |
| Files | `src/utils/upstream.js`, `src/lib/razorpay.js` (new), `src/lib/mailer.js`, `src/lib/storage.js`, `src/lib/oauth.providers.js`, `src/lib/gemini.js` |
| Dependencies | none |
| Settings | none |
| Tested | `upstream.test.js` with services that fail, refuse, hang and recover |
| Status | COMPLETED |

#### 25. Idempotency keys

| | |
|---|---|
| Problem | A key that was used again for another address got the old answer. |
| Before | Orders and payments already required a key, stored in PostgreSQL for 24 hours. Razorpay's messages have an inbox of their own. |
| Changed | A key belongs to one address and one content; anything else is refused. |
| Approach | The unique row in the database is lock and memory at once. |
| How it works | The first request claims the key and stores its answer. A repetition gets the same answer. One that arrives meanwhile waits up to 8 s for it. After a crash the key is free again after a minute. |
| Files | `src/middleware/idempotency.js` |
| Dependencies | none |
| Settings | none |
| Tested | `idempotency.test.js`, `idempotencyFlow.test.js`, `integration/orders.test.js`, `integration/payments.test.js`, `integration/twoServers.test.js` ("one click that reaches both servers makes one order") |
| Status | COMPLETED |

### Reliability

#### 26. Automated backups

| | |
|---|---|
| Problem | The only copy outside the running database was Neon's own history, 6 hours on the free plan. No restore had ever been tried. |
| Before | Nothing of our own. |
| Changed | Scripts for a backup, for a restore and for practising it, and a runbook. |
| Approach | PostgreSQL's own `pg_dump` and `pg_restore`. |
| How it works | `npm run db:backup` reads the database as it is at one moment while the shop goes on, writes the file and the number of rows of each table beside it, and keeps 7 daily, 4 weekly and 6 monthly files. `npm run db:restore` puts one into a new, empty database, refuses any other, and compares every table. `npm run db:restore-drill` does the same on this computer and deletes the result again. |
| Files | `scripts/backupDatabase.js`, `scripts/restoreBackup.js`, `scripts/restoreDrill.js`, `scripts/lib/backup.js` (new), `docs/architecture/BACKUP_AND_RECOVERY.md` (new) |
| Dependencies | none in the project; PostgreSQL's client programs on the computer that makes the backup |
| Settings | `DIRECT_URL`, `BACKUP_DIR`, `RESTORE_URL`, `RESTORE_DRILL_URL`, `PG_BIN` |
| Tested | `backup.test.js`, `integration/backup.test.js`: 31 tables with 3,267 rows of test data saved and restored; damaged files are noticed. On 28 December 2026 the live database was saved (4,437 rows, 40 s) and completely restored on the owner's computer. That showed two mistakes that test data had not: the check of Neon's certificate failed, and PostgreSQL 18.6 refused a setting that 17.12 adds. Both are repaired. |
| Status | PARTIALLY COMPLETED. Missing: a second copy in a private place, and a schedule. Both are the owner's decision. The settings of the live database were not touched. |

#### 27. Structured logging

| | |
|---|---|
| Problem | Lines of the services had no request id, secrets were hidden only one level deep, addresses were logged with their query, and errors of the database contained values. |
| Before | JSON lines with pino, a request id in the answer. |
| Changed | Every line says when, how serious, which server and for which request or job. No personal data. |
| Approach | `AsyncLocalStorage` carries the request id, so no function has to pass it on. |
| How it works | One line per request with method, address pattern, status, duration and the time spent waiting for others. Passwords, tokens and cookies are blanked by name, email addresses by their form, wherever they appear. The database's own messages come without values. |
| Files | `src/lib/logger.js`, `src/lib/requestContext.js` (new), `src/middleware/requestLog.js` (new), `src/lib/databaseLog.js` (new), `src/utils/safeUrl.js` (new) |
| Dependencies | none (`pino`, `pino-http` were there) |
| Settings | `LOG_LEVEL`, `SERVICE_NAME` |
| Tested | `requestLog.test.js` (8 tests, among them "secrets do not reach the log, wherever they are"), `integration/tracing.test.js` |
| Status | COMPLETED |

#### 28. OpenTelemetry

| | |
|---|---|
| Problem | Nobody could see which step of a slow request took the time. |
| Before | Nothing. |
| Changed | Optional traces from the request over its queries and other companies to the email it caused. |
| Approach | The official packages, with their own set-up instead of the "auto" bundle, so that nothing personal is recorded. |
| How it works | Off until an address for the traces is set. HTTP requests and Prisma queries are recorded by the libraries, calls to other companies by `callUpstream`, jobs by the queue. The trace id travels with a job and through the gateway, and stands in the log. SQL comes without values. Not recorded: single Redis commands. |
| Files | `src/telemetry.js` (new), `src/lib/tracing.js` (new), `src/lib/jobQueue.js`, `src/gateway/middleware/proxy.js` |
| Dependencies | `@opentelemetry/` `api`, `context-async-hooks`, `core`, `exporter-trace-otlp-http`, `instrumentation`, `instrumentation-http`, `resources`, `sdk-trace`; `@prisma/instrumentation` |
| Settings | `OTEL_EXPORTER_OTLP_ENDPOINT`, `OTEL_EXPORTER_OTLP_HEADERS`, `OTEL_TRACES_SAMPLER_ARG`; see [Monitoring](../../apps/backend/docs/MONITORING.md) |
| Tested | `integration/tracing.test.js` with a receiver of its own: one trace from the request to the email, no private data, nobody notices a receiver that is away. Not tested with a commercial service. |
| Status | COMPLETED |

#### 29. API timeouts

| | |
|---|---|
| Problem | Razorpay, storage, mail and sign-in calls could hang for ever. After a restart of the database every request failed until somebody restarted the backend. The phone app's sign-in never gave up. |
| Before | Limits for requests (9 s), for Redis and in the gateway; Prisma's own limits for the database (5 s to connect, 10 s for a free connection), which stay. |
| Changed | A limit for everything that waits, and clear answers when one is reached. |
| Approach | The outer limit is always the longer one, so the visitor gets an answer instead of a broken connection. |
| How it works | Razorpay 15 s, storage 30 s, sign-in providers 8 s, Gemini 40 s, email 60 s (in the background). Requests: 9 s; orders, payments and whatever checks a password 25 s; uploads 55 s. The shop gives up a little later than that and repeats reads three times. Too late means 503 with `Retry-After`, never a hanging page. While a sleeping server starts, its host refuses requests or lets them wait, and Netlify ends them after 26 s; shop, admin site and phone app then ask again, with pauses, for a minute or two. Whether somebody is signed in is asked for up to four minutes, and the admin site never takes "no answer" for "signed out". After a restart of the database the server connects again by itself. |
| Files | `src/utils/upstream.js`, `src/lib/prisma.js`, `src/lib/reconnect.js` (new), `src/config/env.js`, `src/middleware/requestTimeout.js`, `src/middleware/errorHandler.js`, `apps/web/src/services/authApi.js`, `apps/web/src/services/http/retry.js`, `apps/admin/src/lib/api.js`, `apps/admin/src/lib/auth.jsx`, `apps/mobile/src/services/timed-fetch.ts` (new) |
| Dependencies | none |
| Settings | `REQUEST_TIMEOUT_MS`, `PAYMENT_REQUEST_TIMEOUT_MS`, `UPLOAD_REQUEST_TIMEOUT_MS` (all there before) |
| Tested | `upstream.test.js`, `errorHandling.test.js`, `integration/timeouts.test.js`, `integration/restart.test.js` (the database restarts during the test), `apiClient.test.js`, `lib.test.js`. In a browser, and with the phone app in the iPhone simulator, against a server that sleeps as the live one did on 28 December: it refuses the first request, starts for 50 s, and in the browser an imitated Netlify ends requests after 26 s. Everything appeared within 56 s and without an error message; customer and administrator stayed signed in. |
| Status | COMPLETED |

### Monitoring, testing and deployment

#### 30. Integration tests

| | |
|---|---|
| Problem | All 750 tests used a pretend database. |
| Before | Unit and route tests with mocks. |
| Changed | 85 tests that send real requests to the real app with a real PostgreSQL. |
| Approach | Built from the migrations, so they also prove that the migrations are complete. |
| How it works | The tests only accept a database on this computer with `test` in its name, because they empty it. They cover sign-in, rights, orders, payments, stock, cart, jobs, two servers, restarts, backups, metrics and traces. |
| Files | `tests/integration/*` (new), `jest.integration.config.js` (new), `docs/TESTING.md` (new) |
| Dependencies | none |
| Settings | `TEST_DATABASE_URL`, `TEST_REDIS_URL`, `PG_BIN` |
| Tested | Run many times, in any order and in four parallel groups; results in [section 10](#10-testing-and-verification) |
| Status | COMPLETED |

#### 31. Automated rollbacks

| | |
|---|---|
| Problem | No pipeline. Every release was a click without any check before or after it. |
| Before | "Manual Deploy" in Render. |
| Changed | Checks on every push. A release script that checks the live backend and goes back when it broke something. |
| Approach | Render's own rollback to the build before. **The database is never rolled back.** |
| How it works | After all checks passed, GitHub starts the release, waits for it, and asks for products, a product, departments, sign-in rules and protective headers. If something fails that worked before, the version before comes back. The steps are drawn in [Deployment and rollback](DEPLOYMENT_AND_ROLLBACK.md#c-github-releases-checks-and-goes-back). |
| Files | `.github/workflows/ci.yml` (new), `scripts/release.js` (new), `scripts/lib/release.js` (new), `docs/architecture/DEPLOYMENT_AND_ROLLBACK.md` (new) |
| Dependencies | none; the script uses no packages, so none can read the key |
| Settings | in GitHub: `RELEASE_API_URL`, `RENDER_SERVICE_ID`, secret `RENDER_API_KEY` |
| Tested | `release.test.js` (15 cases against a pretend Render); its checks against a real backend |
| Status | PARTIALLY COMPLETED. The release job is off until the owner sets the three values and switches Render's own releases off. It has never released to the live service. |

#### 32. Monitor p95 API latency

| | |
|---|---|
| Problem | Nobody knew how fast the API was. The product requirements ask for 95 % of catalogue answers within 700 ms. |
| Before | Nothing. |
| Changed | Times of every request by address: p50, p95 and p99 in the admin site, in the log and for Prometheus. |
| Approach | The targets come from the product requirements: suggestions 400 ms, reads 700 ms, changes 800 ms. Waiting for other companies is taken off and shown separately. |
| How it works | The last 20,000 requests are kept in memory for the admin page *Performance*. An address with at least 20 requests in 15 minutes and a p95 over its target is reported in the log, once. Prometheus gets a histogram; a dashboard and 11 alerts are included. |
| Files | `src/lib/latency.js`, `src/lib/metrics.js`, `src/middleware/requestMetrics.js`, `src/services/admin/performance.service.js`, `src/controllers/metrics.controller.js`, `apps/admin/src/pages/Performance.jsx`, `ops/monitoring/*` (all new) |
| Dependencies | `@prometheus-io/client` |
| Settings | `METRICS_TOKEN` (without it there is no `/api/metrics`) |
| Tested | `latency.test.js`, `integration/metrics.test.js`, `performance.test.jsx`. Alerts and dashboard: only their syntax; there is no Prometheus server yet. |
| Status | COMPLETED |

---

## 6. Security architecture

### Password hashing

| | |
|---|---|
| New passwords | Argon2id: 19 MiB of memory, 2 passes, 1 lane, 16 bytes of random salt, 32 bytes of hash |
| Older passwords | bcrypt with cost 12; replaced by Argon2id at the owner's next sign-in |
| Stored as | one text that names the method and its settings, so both kinds can live side by side |
| Unknown email address | the same work as for a wrong password, and the same answer |
| Links for a new password and for confirming an address | 32 random bytes, used once, valid for 30 minutes and 24 hours; the table keeps only their hash |

### API key management

- Private keys are read from the environment, on the server only: `src/config/env.js` checks them at the
  start and names what is missing, never what is wrong inside a value.
- The apps contain addresses and public ids only. Payments are started by the server; the browser
  gets Razorpay's public key id.
- Card numbers and CVV never reach ECO. The card goes from the customer's device to Razorpay, which
  keeps it as a token. ECO stores the id of the Razorpay customer and shows brand, last four digits,
  name and expiry.
- `npm run check:secrets` looks through all files, on every push and by hand. A key that was pushed once
  has to be replaced at its provider: deleting the line does not take it out of the history.

### RBAC

| Who | May |
|---|---|
| Visitor | see products and reviews, keep a cart, sign up, sign in |
| `CUSTOMER` | the same, and their own profile, addresses, wishlist, orders, payments, saved cards, reviews and notifications. Ordering and paying need a confirmed email address |
| `ADMIN` | the same, and everything under `/api/admin` |

- The server decides, on every request, with the role from the database. The front ends only hide
  what would be refused.
- The user's id always comes from the session, never from the request.
- Somebody else's order, address or notification answers 404, so nobody learns that it exists.
- `tests/integration/access.test.js` holds the rule of every address and fails for a new one without a rule.

### SQL injection prevention

All queries go through Prisma or through tagged templates, which send values apart from the SQL text.
The lint rule `no-restricted-properties` refuses `$queryRawUnsafe` and `$executeRawUnsafe`. Input is
checked with zod before it reaches a service: types, lengths, ranges, and fixed lists for sorting and
filters.

### Rate limiting

| Requests | Limit | When Redis is set up but does not answer |
|---|---|---|
| Reads | 100 per minute | go on |
| Changes | 30 per minute | go on |
| Sign-in, sign-up, passwords | 5 per minute | refused with 503 |
| Orders, payments, profile pictures, data export | 5 per minute | refused with 503 |
| Product photos | 30 per minute | refused with 503 |
| Messages from Razorpay, renewing a session | 100 per minute | refused with 503 |
| Sign-in, on top | 10 per address in 15 minutes | refused with 503 |
| Sign-up, on top | 20 per address and hour | refused with 503 |
| "Forgot password" and new verification mails, on top | 5 per address and hour | refused with 503 |
| Wrong passwords for one account | 5 in 15 minutes, then 15 minutes of pause | refused with 503 |

The limits per minute count for each user and each address of the API, or for the visitor's network
address when nobody is signed in. That address is only taken from a proxy that is known: on Render the
backend trusts Cloudflare's published ranges and the host's private network, and nobody else. Requests
through the shop's address carry a signature of Netlify, made with `NETLIFY_PROXY_SECRET`. Details: [Rate limiting](../../apps/backend/docs/RATE_LIMITING.md).

### Secure cookies

| Cookie | Sent to | Lives | Flags |
|---|---|---|---|
| `accessToken` | the whole API | 15 minutes | HttpOnly, Secure, SameSite=Lax |
| `refreshToken` | `/api/auth` only | 7 days, used once | HttpOnly, Secure, SameSite=Lax |
| `cart_session` | the whole API | 30 days; names a cart, not a person | HttpOnly, Secure, SameSite=Lax |

`SameSite=Lax` works only while shop and API are one website for the browser. That is why Netlify passes
`/api` on, and why the shop must not call the API at its `onrender.com` address. With a domain of
one's own, `www.` and `api.` are one website, too.

Against requests from other websites (CSRF) there are two locks: the `Origin` must be on the list of
allowed websites, and changes need a header that only scripts of those websites can set. Razorpay's
webhook is the one exception; its signature is checked instead.

### Security considerations

- **Signing out** ends the session at once, but an access token that somebody copied before stays
  valid until it expires, at most 15 minutes. A blocked account is refused at once.
- **Emails in the queue** hold their links until the job is deleted. Whoever can read the database could
  use a reset link within its 30 minutes.
- **The log** contains ids of users and orders, no names, email addresses, passwords or tokens.
- **Libraries:** `npm audit` reports nothing for the shop and the admin site, and 7 packages for the
  backend. Four belong to Prisma's command line, which builds and migrates but answers no requests.
  `pg-boss` brings a parser for timetables that ECO does not use. `zod` can use much memory for very
  long lists; requests are limited to 100 KB, and lists have a maximum length. All of them need a new
  major version, which was left out on purpose to change as little as possible.
- **Protective headers** are set by `helmet` on the API, and by the settings of the host for the admin
  site and the shop.

---

## 7. Performance improvements

### How it was measured

Old version (`f64dcb8f`) and new version side by side on one computer (Apple silicon, 10 cores), each
with its own copy of the same test shop: 69 products, 966 sizes. Every question to the database takes
an extra 50 ms, about what it takes between two regions. No Redis, because the live shop has none
today. Each number is the median of several runs.

**These numbers compare two versions. They do not say how fast the live shop is**: that depends on its
server, its database and the visitor's connection, and can be read on the admin page *Performance*.
A first look at it is [further down](#on-the-live-server).

### Caching strategy

| Data | In Redis | In memory (without Redis) | Cleared by |
|---|---|---|---|
| Lists, filters | 3 min | 60 s | changes of a product, category, price or review, and when a size sells out or comes back |
| Product page | 10 min | 60 s | changes of the product, its stock or its reviews |
| Departments | 30 min | 60 s | changes of categories and products |
| Reviews | 15 min | 60 s | new, changed and hidden reviews |
| Profile | 5 min | never | changes of the profile |
| Orders, payments, cart | never | never | |

Without shared Redis, another server shows a change after two minutes at the latest.

### Queries and response times

| Action | Queries before → after | Median before → after |
|---|---|---|
| Product list, first visitor | 4 → 4 | 244 → 242 ms |
| Product list, next visitor | 4 → 0 | 127 → 3 ms |
| Another page of the list | 4 → 2 | 149 → 62 ms |
| Filters | 2 → 0 | 94 → 8 ms |
| Departments | 2 → 0 | 84 → 2 ms |
| Product page, first visitor | 2 → 2 | 116 → 108 ms |
| Product page, next visitor | 2 → 0 | 113 → 4 ms |
| Heart in the wishlist | 8 → 5 | 825 → 557 ms |
| Order with 1 size | 8 → 8 | 916 → 920 ms |
| Order with 8 sizes | 15 → 8 | 969 → 596 ms |
| Confirmed payment, 8 sizes | 21 → 5 | 1,769 → 860 ms |
| Order placed and cancelled, 8 sizes | 11 → 4 (cancelling) | 2,251 → 1,461 ms |
| My orders | 3 → 3 | 222 → 174 ms |

Not changed, and measured the same within a few milliseconds: cart, wishlist, one order, reviews,
search suggestions.

### Under load

20 callers at once for 10 seconds, a mix of catalogue requests:

| | Before | After |
|---|---|---|
| Requests per second | 226 | 4,121 |
| p50 / p95 / p99 | 104 / 159 / 235 ms | 4 / 6 / 9 ms |
| Failed requests | 0 | 0 |

### Processor and memory

The live backend runs on a free server with a tenth of a processor and 512 MB of memory, so both count.
Measured here with PostgreSQL on the same computer and at most 256 MB for JavaScript, half of what that
server has:

| Processor time | Before | After |
|---|---|---|
| Product list, 24 products | 22 ms | 3 ms |
| Product page | 1.5 ms | 0.4 ms |
| Checking a password | 290 ms | 16 ms |
| Start of the backend | 537 ms | 350 ms |

| Memory in use | Before | After |
|---|---|---|
| Doing nothing | 106 MB | 111 MB |
| 20 callers of the catalogue at once | 182 MB, 740 answers in 3 s | 245 MB, 1,805 answers in 3 s |
| Highest in the whole run: then 20 sign-ins at once, then 10 photos of 48 megapixels at once | 376 MB | 411 MB |

Photos need more memory than before because they are converted. The waiting line for them (improvement 4)
keeps that small: without it, the same run needed 784 MB. The numbers are from macOS and can differ on
Linux.

How that feels on a server so small was tried with an imitation: this computer, held back to 6 ms of
processor time in every 100 ms, with 35 ms for each question to the database. With that share the old
version answers a list of 24 products about as slowly as the live server does (0.85 s; live 0.89 s
without the way there).

| On the imitated small server | Before | After |
|---|---|---|
| Start until the first answer | 11 to 14 s | 7 to 14 s |
| Product list, 24 products | 0.8 to 1.4 s | 0.6 s, then at most 0.3 s |
| 5 visitors open the list at the same moment | 5 to 6 s | 0.2 to 1.9 s |
| Signing in with an old password hash | 7 to 8 s | 6 to 7 s, once |
| Signing in with a new password hash | - | 0.3 to 0.6 s |
| 3 sign-ins at the same moment, old hashes | all refused after 9 s | all signed in after 23 s |
| Upload of a photo of 12 megapixels | 1 to 2 s, stored as it came | 5 to 7 s, the worst case 12 s |

### On the live server

Six requests each on 28 December 2026, an hour and a half before and minutes after the release, from the same
place. The time until the answer begins, the way there included:

| | Before | After |
|---|---|---|
| Nearly no work: the way there | 0.3 s | 0.3 s |
| List of 24 products | 1.2 s (1.1 to 1.5) | 0.4 s (0.3 to 1.5) |
| List of 50 products | 1.4 s (1.2 to 1.8) | 0.4 s (0.3 to 1.2) |

Without Redis the server keeps a list for a minute. The first visitor after that still waits about as long as
before. These are few requests by one visitor; the page *Performance* will show the real ones.

### Pagination

Every list that can grow is paged: products, reviews, orders, notifications and all admin lists, at
most 50 rows (admin 100) per answer. The wishlist is paged on request.

### Images

| | Before | After |
|---|---|---|
| 28 fabric photos | 12.3 MB | 3.7 MB |
| Background of the error message | 416 KB | 15 KB |
| Built shop, all files | 15.8 MB | 6.7 MB |
| Uploads | stored as they came, up to 10 MB | WebP, at most 2,000 px (profile 512 px) |

### Compression

| Answer | Plain | gzip | Brotli |
|---|---|---|---|
| 12 products | 148,726 bytes | 13,889 | 12,366 |
| 50 products | 618,778 bytes | 54,280 | 47,905 |
| Filters | 5,032 bytes | 1,417 | 1,357 |

### Frontend

A slow phone: 390 px wide, processor four times slower, 1.6 Mbit/s, 150 ms delay, without product
photos, median of 3 visits.

| Page | Largest element visible | Data | Requests |
|---|---|---|---|
| Home | 2.59 → 2.34 s | 546 → 429 KB | 80 → 68 |
| Product list | 2.56 → 2.43 s | 459 → 320 KB | 48 → 40 |
| Product page | 2.22 → 2.19 s | 475 → 473 KB | 55 → 49 |

The target of the product requirements is 2.5 s. The JavaScript for the first page is 211 KB packed,
as before (target: at most 250 KB).

Largest layout shift on any page and width: shop 0.758 → 0.038, admin 0.290 → 0.014 (target: at most 0.1).

---

## 8. Scalability and reliability

### Stateless architecture and horizontal scaling

| What | Where it lives | With several servers |
|---|---|---|
| Sessions, carts, orders, stock, idempotency keys | PostgreSQL | shared |
| Background jobs | PostgreSQL (pg-boss) | each job is done by one server |
| Cache, limits, live news | Redis | shared; without Redis per server |
| Uploaded pictures | S3-compatible storage | shared; without its keys on the server's own disk |
| Measured times for the admin page | memory | per server; Prometheus adds them up |

So a second server needs `REDIS_URL` and `STORAGE_*`, and nothing else. The log says at every start
what is missing. How many connections to the database each server opens, and what a load balancer has
to be told, stands in [Deployment and rollback](DEPLOYMENT_AND_ROLLBACK.md#more-than-one-server).

### Load balancing

| Address | Says no when | For |
|---|---|---|
| `/api/health/live` | the process hangs | deciding on a restart, and Render's health check |
| `/api/health/ready` | the database is away, or the server is about to stop | the load balancer |
| `/api/health` | the database is away | people; shows every part |

A server that is told to stop first says "not ready", waits `SHUTDOWN_DELAY_SECONDS`, finishes its
requests and jobs, and closes the database. After 25 more seconds it ends in any case.

### Job processing

| Job | Tries after the first | Pause before the next one | Afterwards |
|---|---|---|---|
| Emails about orders and other news | 5 more | 60 s, doubled each time | kept in `send-email-failed` |
| Emails with a link: new password, confirm the address | 3 more | 30 s, doubled each time | kept in `send-email-failed` |

One try may take 15 minutes. A job whose server was stopped in the middle is given to another one after
that time. `npm run jobs:failed` shows what was given up, `npm run jobs:failed -- --retry` puts it back.

Every server that does background work also has three clocks: they release the stock of unpaid orders
(every minute) and delete expired idempotency keys (every hour) and tokens (every 6 hours). They may
run at the same time on several servers.

### Circuit breakers and timeouts

| Service | Gives up after | When it is paused |
|---|---|---|
| Razorpay | 15 s | the order stays, the customer is asked to pay again |
| Email | 60 s | the job is tried again later |
| Picture storage | 30 s | the upload is refused with a clear message |
| Google, Facebook, X | 8 s | sign-in with a password still works |
| Gemini | 40 s | the assistant says so, the admin site goes on |

A service is paused for 30 s after 5 failures in a row. Then one request tries it again.

| Limit around a request | Time |
|---|---|
| Shop waits for an answer | 10 s; orders, payments and passwords 30 s; uploads 60 s |
| Backend answers at the latest after | 9 s; orders, payments and passwords 25 s; uploads 55 s |
| Redis | 1 s, then the cache of the server is used |
| Database connection | 5 s to connect, 10 s for a free one, 30 s for the transaction of an order |

### Idempotency

An `Idempotency-Key` is required for placing an order and for creating and confirming a payment. The
row in PostgreSQL is lock and memory at once and lives for 24 hours. Beyond that, the database itself
refuses duplicates: one row per Razorpay order, per Razorpay payment and per message from Razorpay.

### Backups

| | Today | With the schedule switched on |
|---|---|---|
| Lost at most (RPO) | nothing within the 6 hours of Neon's history; later, everything since the one backup of 28 December 2026 | 24 hours |
| Kept | 6 hours | 7 days, 4 weeks, 6 months |
| Restore practised | with test data, and with the backup of 28 December 2026 | once a month |

The commands, the schedule and what to do when data is lost: [Backup and recovery](BACKUP_AND_RECOVERY.md).
**The settings of the live database were not changed.**

### Rollbacks

- The backend goes back to the build before, by hand in Render or by the release job.
- Shop and admin go back in Netlify with one click.
- The database is never rolled back by a machine. Changes to it come first and are made so that the
  old version of the code still works with them ("expand, then contract").

---

## 9. Observability

### Structured logging

One line per request, in JSON:

```json
{"level":"info","time":"2026-12-28T04:26:25.001Z","service":"eco-api","version":"4cab2f2","instance":"srv-1","requestId":"879ec972-…","userId":"7c1f0c9e-…","method":"GET","route":"/api/orders/:id","url":"/api/orders/8b1d…","status":200,"durationMs":44,"msg":"request completed"}
```

- `requestId` is the same in all lines of a request, in the answer (`X-Request-Id`), in the error the
  visitor sees, and in the lines of the jobs that the request started.
- Failures of the server are `error`, refused requests `warn`, everything else `info`. Health checks
  that went well leave no line.
- `outsideMs` appears when a request waited for another company, and says how long.
- Passwords, tokens, cookies and email addresses are blanked before a line is written.

### OpenTelemetry

Off until `OTEL_EXPORTER_OTLP_ENDPOINT` is set. Then a trace shows a request with its queries, its calls to
other companies, and the job it left behind. Set-up and how to try it on your own computer:
[Monitoring](../../apps/backend/docs/MONITORING.md#traces).

### API latency: p50, p95, p99

| Requests | Target for p95 |
|---|---|
| Search suggestions | 400 ms |
| Reads | 700 ms |
| Changes | 800 ms |

The targets come from the [product requirements](../product/Ecommerce_Future_Product_and_Technical_Requirements.md),
13.1. Time spent waiting for other companies is taken off and shown separately. Three places show the numbers:

1. **Admin site → Performance**: every address with p50, p95 and p99 for the last 15 minutes up to 24
   hours, the other companies, and the state of the server. Works without any further service.
2. **The log**: a warning when an address with at least 20 requests in 15 minutes misses its target.
3. **Prometheus**: `GET /api/metrics` with the token. `ops/monitoring` holds its configuration, a Grafana
   dashboard and 11 alerts.

### Error tracking

There is no separate service for errors. The admin page and `eco_request_duration_seconds` count failed
requests by address, `EcoManyErrors` raises an alert above 2 %, and the request id leads from the message
a visitor saw to all its log lines.

### Health checks

See [section 8](#load-balancing). `/api/health` also says what is degraded: limits without their Redis, a
job queue that stopped, another company that is paused.

---

## 10. Testing and verification

How to run everything yourself: [Testing](../../apps/backend/docs/TESTING.md). These are the results of
28 December 2026 on one computer (macOS, Node 26.13, PostgreSQL 18). The pipeline on GitHub repeats
them for every push, on Linux, with Node 24.7 and 26, PostgreSQL 17 and a real Redis 7.4; everything
passed there too.

### Results

| Part | Check | Before | Now |
|---|---|---|---|
| Backend | lint | no findings | no findings |
| Backend | unit tests | 735 passed, 4 failed, 11 skipped | 961 passed, 0 failed, 11 skipped |
| Backend | integration tests with a real PostgreSQL | none | 85 passed |
| Backend | the same with a real Redis, and the 11 skipped tests (on GitHub) | none | 85 and 11 passed |
| Backend | started with `NODE_ENV=production` and test values | not tried | starts, answers, refuses foreign websites, stops in order |
| Shop | lint | 24 findings | no findings |
| Shop | tests | 74 passed | 101 passed |
| Admin | lint, tests | no findings, 56 passed | no findings, 74 passed |
| Shop, admin | production build | works | works |
| Phone app | types | no errors | no errors |
| Phone app | used in the iPhone simulator: home, shop, product, wishlist, bag, checkout page, orders, sign-in and sign-out | not tried | works |
| All | search for keys and passwords | none | nothing found in 962 files |

The 11 skipped tests need Redis, so they run on GitHub.

### Unit and integration tests

Unit tests replace the database and other companies. Integration tests start the real app on a real,
empty database that was built from the migrations. They cover:

- **Authentication:** sign-up, sign-in, renewed and ended sessions, old and new password hashes, forged tokens.
- **Authorization:** every address of the API as visitor, customer and administrator.
- **Orders, payments and stock:** one order per click, the last piece sold once, a payment confirmed by
  the shop and by Razorpay at the same moment, a refund for an order that was cancelled.
- **Database:** no repeated queries, all or nothing, restarts, too few connections.
- **Operation:** two servers and a worker, failed jobs, health checks, backup and restore, metrics, traces.

### Security validation

| What was tried | Result |
|---|---|
| Admin addresses as visitor and as customer | 401 and 403 |
| Another customer's order, address or notification | 404 |
| A token that was changed or signed with another key | 401 |
| A change started by another website with the visitor's cookies | 403 |
| Product photos as a customer | 403 |
| Guessing a password | the account is locked after 5 tries, wherever they come from |
| A visitor who invents a network address, or a signature of Netlify | not believed |
| Search words and parameters that look like SQL | treated as text |
| A web page or an SVG that calls itself a picture | refused |
| A payment message with a wrong signature | refused |
| Passwords, tokens and email addresses in the log and in traces | none found |

### Performance tests

Queries, response times, load, pictures and page loading: [section 7](#7-performance-improvements).
Layout shift and width were measured for 20 shop pages and 20 admin pages at five widths each. Twelve
flows ran in a real browser, among them a changed password, a refused change that goes back, and a
quantity changed just before the checkout.

### Build results

| | Before | Now |
|---|---|---|
| Shop, all files | 15.8 MB | 6.7 MB |
| Shop, JavaScript for the first page (gzip) | 211 KB in 14 files | 211 KB in 9 files |

### Checked on the live server

As a visitor, minutes after the release of 28 December 2026:

| What | Result |
|---|---|
| Version | `/api/health/live` names the released commit |
| Health | database connected, job queue running, limits and cache in the server's memory |
| Product lists, one product, departments | answer, compressed |
| Who is signed in, admin addresses, Redis tools | 401 |
| `/api/metrics` | 404, because no password for it is set |
| Unknown addresses and products | 404, without inner details |
| Protective headers | present, and the software is not named |
| Limits for each visitor | whoever comes directly and whoever comes through Netlify is counted separately; an invented address in `X-Forwarded-For` changes nothing |
| Admin site | opens and shows the sign-in page |
| Admin site, signed in (by the owner) | the list of orders and the page *Performance* work |
| Database | both migrations of this release ran; saved, and restored on the owner's computer |

### What was not verified

- **On the live server: signing in as a customer, placing an order, payments, uploads and emails** with this
  version.
- **A real load balancer, Prometheus and Grafana themselves** (their settings and alert rules are checked on
  GitHub) **and a commercial trace receiver.**
- **The automatic release and a rollback on Render**, only against a pretend one. The release of 28 December
  was done by hand.
- **A restore at Neon itself.** The backup of the live database was restored on the owner's computer only.
- **The phone app on a real phone and on Android** after this work; it was tried in the iPhone simulator only,
  up to the checkout page.
- **Netlify's signature**, only an imitation that signs as Netlify describes it.
- **Browsers other than Chromium.**

---

## 11. Deployment guide

The long version, with every way to release and to go back, is
[Deployment and rollback](DEPLOYMENT_AND_ROLLBACK.md). This is the short one.

### Required environment variables

For the backend, in the settings of the host. **Never write values into the repository.**
`apps/backend/.env.example` describes all of them, also the optional ones.

| Variable | Needed for |
|---|---|
| `NODE_ENV` | `production` on the live server |
| `DATABASE_URL`, `DIRECT_URL` | the database: pooled address for the app, direct address for migrations and backups |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | sessions; two different random texts, for example from `openssl rand -hex 32` |
| `CLIENT_ORIGIN`, `ADMIN_ORIGIN`, `PUBLIC_API_ORIGIN` | the addresses of shop, admin site and API |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | emails |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | payments |
| `COOKIE_SECURE` | nothing on a hosted server: `true` is the default there |

With `NODE_ENV=production` the backend refuses to start without the database, the session secrets, email or
Razorpay, or with `COOKIE_SECURE=false`, and says why. It cannot notice missing addresses: then browsers are
refused, and links in emails are wrong.

New with this version, all optional:

| Variable | Without it |
|---|---|
| `PASSWORD_HASHING` | Argon2id |
| `NETLIFY_PROXY_SECRET` | visitors of the shop on Netlify who are not signed in share one limit. The same value belongs into the shop's Netlify site |
| `RUN_JOBS` | the API server does the background jobs itself |
| `SHUTDOWN_DELAY_SECONDS` | `0`: a server that is told to stop takes no new requests at once |
| `SERVICE_NAME` | `eco-api`, or `eco-worker` for the worker |
| `METRICS_TOKEN` | no `/api/metrics` |
| `OTEL_EXPORTER_OTLP_ENDPOINT`, `OTEL_EXPORTER_OTLP_HEADERS`, `OTEL_TRACES_SAMPLER_ARG` | no traces |
| `BACKUP_DIR`, `RESTORE_URL`, `RESTORE_DRILL_URL`, `PG_BIN` | only for the backup commands |
| `TEST_DATABASE_URL`, `TEST_REDIS_URL` | only for tests |
| `RELEASE_API_URL`, `RENDER_SERVICE_ID`, `RENDER_API_KEY` | in GitHub, not on the server: no automatic release |

### Redis

Optional with one server, needed from two on. CI tests with version 7.4.

- **Render:** create a *Key Value* in the same region as the backend and put its *Internal URL* into `REDIS_URL`.
- **Own computer:** `docker compose -f compose.redis.yml up -d` in `apps/backend`.

Nothing else is to be set up. Orders, payments and sessions never depend on it: when Redis loses its
data, the cache fills again and the limits start from zero. Eviction policy: `noeviction`, for the
reason given in [Rate limiting](../../apps/backend/docs/RATE_LIMITING.md).

### Database

1. Create a PostgreSQL database. (The tests here ran on version 18, CI uses 17.) On Neon, use the pooled address for
   `DATABASE_URL` and the direct one for `DIRECT_URL`.
2. Build the tables: `npm run db:deploy` in `apps/backend`. It runs only migrations that have not run yet.
3. Create the administrator: `npm run admin:set`.

### Worker

Not needed: the API server does the jobs. For a separate one, set `RUN_JOBS=false` on the API servers
and start `npm run worker` from the same code with the same variables.

### Steps of a production release

1. All checks on GitHub are green.
2. **Database first.** Look at what will run (`npx prisma migrate status`) and make a backup. Render runs new
   migrations itself before the new version starts; elsewhere: `npm run db:deploy`.
3. New settings at the host.
4. **Backend.** Render → the service → *Manual Deploy* → *Deploy latest commit*.
5. **Shop and admin.** Netlify builds the admin site by itself after a push. For the shop this has to be set up
   once: [Putting the shop online](DEPLOYMENT_AND_ROLLBACK.md#putting-the-shop-online).
6. **Look.** `npm run release:check` in `apps/backend` asks the live backend for products, a product,
   departments, sign-in rules and protective headers. Then open the admin page *Performance*.

This version needs two releases because of the passwords: in the first one, set
`PASSWORD_HASHING=bcrypt`. It reads both kinds and still writes the old one. When it runs well, remove
the setting. From then on, going back leads to a version that can read Argon2id as well.

### Going back

1. **Backend:** Render → *Deploys* → the version before → *Rollback*. It is live again in a few minutes.
   Afterwards Render does not release by itself until that is switched on again.
2. **Shop and admin:** Netlify → *Deploys* → the version before → *Publish deploy*.
3. **Database:** stays as it is. The version before works with the new tables, because changes only add.
4. **Data was damaged:** [When data is lost](BACKUP_AND_RECOVERY.md#when-data-is-lost).

---

## 12. Implementation status

COMPLETED: built, and verified as the last column says. PARTIALLY COMPLETED: built and tested, but
something is missing that needs a decision by the owner. The backend and the admin site are live since
28 December 2026 (commit `762d7697`). The shop has no public site yet, and the phone app gets its changes with the
next build.

| # | Feature | Category | Status | Files changed | Verification |
|---|---|---|---|---|---|
| 1 | Redis caching | Performance | COMPLETED | `lib/cache/*`, `product.service.js`, `inventory.service.js` | unit and integration tests, on GitHub with a real Redis; measured 127 → 3 ms |
| 2 | Search debouncing | Performance | COMPLETED | `SaleCollection.jsx`, `productsSlice.js`, `productsApi.js` | tests, browser |
| 3 | Image lazy loading | Performance | COMPLETED | `Thumb.jsx`, cart, checkout, order, account, admin photos | counted in a browser |
| 4 | WebP image optimization | Performance | COMPLETED | `utils/images.js`, `onePicture.js`, `upload.service.js`, 29 pictures | tests with real pictures; 12.3 → 3.7 MB |
| 5 | API pagination | Performance | COMPLETED | `wishlist.service.js`, validators, `Account.jsx` | integration tests |
| 6 | N+1 queries | Performance | COMPLETED | `inventory`, `order`, `payment`, `cart`, `wishlist`, `notification` services | queries counted in tests |
| 7 | Brotli compression | Performance | COMPLETED | `app.js`, `gateway.app.js` | test of the encoding; measured |
| 8 | Skeleton loaders | UI/UX | COMPLETED | `components/skeletons/*`, admin `ui.jsx`, `ListPage.jsx` | tests, browser |
| 9 | Optimistic UI | UI/UX | COMPLETED | `wishlistSlice.js`, `useWishlistToggle.js`, `Account.jsx` | tests with refused changes |
| 10 | Prevent layout shifts | UI/UX | COMPLETED | `index.css`, outlines, pages | measured at 5 widths: at most 0.038 |
| 11 | Responsive layouts | UI/UX | COMPLETED | admin lists and titles, `ProductCard.jsx` | measured at 5 widths: nothing too wide |
| 12 | Empty states | UI/UX | COMPLETED | `ProductGrid.jsx`, `Account.jsx`, `Cart.jsx`, `OrderDetail.jsx` | tests |
| 13 | Smooth page transitions | UI/UX | COMPLETED | `index.css`, `App.jsx`, `preloadPages.js` | browser, also with reduced motion |
| 14 | Argon2id password hashing | Security | COMPLETED | `utils/password.js`, `auth.service.js`, `setAdmin.js` | unit and integration tests; measured |
| 15 | Secure API keys | Security | COMPLETED | `scripts/checkSecrets.js`, `ci.yml` | tests; 962 files searched, nothing found |
| 16 | RBAC | Security | COMPLETED | `redisMonitor.routes.js`, `oauth.controller.js`, `upload.controller.js` | a test calls all addresses in every role |
| 17 | SQL injection prevention | Security | COMPLETED | `idempotency.js`, `dbprobe.js`, `eslint.config.js` | integration test, lint rule |
| 18 | Rate limiting | Security | COMPLETED | `lib/rateLimiter/*`, `loginThrottle.js`, `config/proxies.js`, `visitorAddress.js` | random comparison of both stores; 11 tests with a real Redis on GitHub; Netlify only imitated |
| 19 | Secure cookies | Security | COMPLETED | `utils/cookies.js`, `authenticate.js`, `cartSession.js`, `web/netlify.toml` | unit and integration tests, browser |
| 20 | Horizontal scaling | Scalability | COMPLETED | `reservationSweep.js`, `config/env.js` | two servers and a worker on one database |
| 21 | Background job queues | Scalability | COMPLETED | `jobQueue.js`, `worker.js`, `failedJobs.js` | integration tests |
| 22 | Stateless servers | Scalability | COMPLETED | `config/env.js`, memory stores | two servers on one database |
| 23 | Load balancing | Scalability | COMPLETED | `health.controller.js`, `lifecycle.js`, `server.js` | a stop with requests under way tested; no real load balancer |
| 24 | Circuit breakers | Scalability | COMPLETED | `utils/upstream.js`, `razorpay.js`, `mailer.js`, `storage.js` | tests with failing services |
| 25 | Idempotency keys | Scalability | COMPLETED | `middleware/idempotency.js` | the same click on two servers |
| 26 | Automated backups | Reliability | PARTIALLY COMPLETED | `scripts/backupDatabase.js`, `restoreBackup.js`, `restoreDrill.js` | the live database saved, and restored on the owner's computer; second copy and schedule missing |
| 27 | Structured logging | Reliability | COMPLETED | `lib/logger.js`, `requestContext.js`, `requestLog.js` | tests search the log for secrets |
| 28 | OpenTelemetry | Reliability | COMPLETED | `telemetry.js`, `lib/tracing.js` | a receiver in the tests; no commercial service |
| 29 | API timeouts | Reliability | COMPLETED | `utils/upstream.js`, `reconnect.js`, `requestTimeout.js`, `timed-fetch.ts` | tests, database restarted meanwhile, sleeping server imitated |
| 30 | Integration tests | Reliability | COMPLETED | `tests/integration/*` | 85 tests |
| 31 | Automated rollbacks | Reliability | PARTIALLY COMPLETED | `ci.yml`, `scripts/release.js` | against a pretend Render; not switched on |
| 32 | Monitor p95 API latency | Reliability | COMPLETED | `lib/latency.js`, `lib/metrics.js`, `Performance.jsx`, `ops/monitoring/*` | unit, integration and page tests; no Prometheus server yet |

### What is left for the owner

| What | Why it was not done |
|---|---|
| Decide where a second copy of the backups is kept, and schedule them | they contain customers' data |
| Switch the release job on (GitHub and Render) | changes the live infrastructure |
| Put the shop online | needs a new site at Netlify and a secret; see [the steps](DEPLOYMENT_AND_ROLLBACK.md#putting-the-shop-online) |
| Create a Redis at the host | costs money or a further service; the shop works without it |
| Choose a paid plan for the backend | costs money; the free server sleeps after 15 minutes without visitors, and the next one waits about a minute, sometimes three |
| Set `/api/health/live` as the health check in Render | changes the live infrastructure |
| Prometheus and a receiver for traces | need a server or a paid service; the admin page works without them |

---

## Appendix: everything that changed

Compared with commit `f64dcb8f`: 142 files created, 201 changed, 3 deleted.

### Files created

| Folder | Files |
|---|---|
| the project's root | `ECO_IMPLEMENTATION_SUMMARY.md` |
| `.github/workflows` | `ci.yml` |
| `apps/admin/src` | `outlines.test.jsx`, `performance.test.jsx`, `testSetup.js` |
| `apps/admin/src/pages` | `Performance.jsx` |
| `apps/backend` | `jest.integration.config.js` |
| `apps/backend/docs` | `MONITORING.md`, `TESTING.md` |
| `apps/backend/prisma/migrations/20260811235900_add_product_image` | `migration.sql` |
| `apps/backend/prisma/migrations/20261225120000_add_contact_messages` | `migration.sql` |
| `apps/backend/scripts` | `backupDatabase.js`, `checkSecrets.js`, `failedJobs.js`, `release.js`, `restoreBackup.js`, `restoreDrill.js` |
| `apps/backend/scripts/lib` | `backup.js`, `release.js` |
| `apps/backend/src` | `telemetry.js`, `worker.js` |
| `apps/backend/src/config` | `proxies.js` |
| `apps/backend/src/controllers` | `metrics.controller.js` |
| `apps/backend/src/lib` | `backgroundWork.js`, `connectDatabase.js`, `databaseLog.js`, `latency.js`, `lifecycle.js`, `metrics.js`, `razorpay.js`, `reconnect.js`, `requestContext.js`, `tracing.js` |
| `apps/backend/src/lib/cache` | `memoryStore.js` |
| `apps/backend/src/lib/rateLimiter` | `memoryStore.js` |
| `apps/backend/src/middleware` | `onePicture.js`, `requestLog.js`, `requestMetrics.js` |
| `apps/backend/src/middleware/validators` | `redisMonitor.validators.js` |
| `apps/backend/src/services` | `inventory.service.js`, `metrics.service.js` |
| `apps/backend/src/services/admin` | `performance.service.js` |
| `apps/backend/src/utils` | `cookies.js`, `duration.js`, `images.js`, `monitoring.js`, `password.js`, `returnUrl.js`, `safeUrl.js`, `visitorAddress.js` |
| `apps/backend/tests` | `backup.test.js`, `cacheWithoutRedis.test.js`, `catalogueSnapshot.test.js`, `checkSecrets.test.js`, `compression.test.js`, `cookies.test.js`, `env.test.js`, `latency.test.js`, `memoryRateLimiter.test.js`, `password.test.js`, `passwordRenewal.test.js`, `pictureUpload.test.js`, `proxies.test.js`, `redisMonitorAccess.test.js`, `release.test.js`, `requestLog.test.js`, `returnUrl.test.js`, `upstream.test.js`, `visitorAddress.test.js` |
| `apps/backend/tests/integration` | `access.test.js`, `account.test.js`, `auth.test.js`, `backup.test.js`, `cart.test.js`, `catalogue.test.js`, `database.js`, `globalSetup.js`, `jobs.test.js`, `metrics.test.js`, `migrations.test.js`, `orders.test.js`, `payments.test.js`, `restart.test.js`, `setup.js`, `timeouts.test.js`, `tracing.test.js`, `twoServers.test.js` |
| `apps/backend/tests/integration/helpers` | `app.js`, `data.js`, `server.js` |
| `apps/mobile/src/services` | `timed-fetch.ts` |
| `apps/web/src/assets` | `error-notice-bg.webp` |
| `apps/web/src/assets/fabric` | 28 photos as WebP |
| `apps/web/src/components/cart` | `QuantitySelect.jsx` |
| `apps/web/src/components/common` | `Logo.jsx`, `Thumb.jsx` |
| `apps/web/src/components/skeletons` | `AccountSkeletons.jsx`, `Bone.jsx`, `CheckoutSkeleton.jsx`, `RouteSkeleton.jsx` |
| `apps/web/src/lib` | `preloadPages.js` |
| `apps/web/src/redux/__tests__` | `session.test.js`, `wishlist.test.js` |
| `apps/web/src/services/__tests__` | `accountPages.test.jsx`, `redisMonitorStream.test.js`, `shopPages.test.jsx` |
| `apps/web/src/utils` | `theme.js` |
| `docs/architecture` | `BACKUP_AND_RECOVERY.md`, `DEPLOYMENT_AND_ROLLBACK.md`, `ECO_AUDIT_V2.md`, `ECO_SYSTEM_DESIGN_V2.md`, `ECO_UPGRADE_PLAN_V2.md` |
| `ops/monitoring` | `alerts.yml`, `grafana-dashboard.json`, `prometheus.yml` |

### Files changed

| Folder | Files |
|---|---|
| the project's root | `README.md` |
| `apps/admin` | `vitest.config.js` |
| `apps/admin/src` | `App.jsx`, `assistant.test.jsx`, `auth.test.jsx`, `notificationCenter.test.jsx`, `productPhotos.test.jsx` |
| `apps/admin/src/components` | `Layout.jsx`, `ListPage.jsx`, `ProductPhotos.jsx`, `charts.jsx`, `ui.jsx` |
| `apps/admin/src/components/notifications` | `NotificationBell.jsx` |
| `apps/admin/src/lib` | `api.js`, `auth.jsx`, `format.js`, `lib.test.js`, `notifications.js`, `pages.js`, `useApi.js` |
| `apps/admin/src/pages` | `Account.jsx`, `Categories.jsx`, `CustomerDetails.jsx`, `Customers.jsx`, `Dashboard.jsx`, `OrderDetails.jsx`, `Orders.jsx`, `ProductEditor.jsx`, `Products.jsx`, `Reviews.jsx`, `SalesReport.jsx`, `Stock.jsx` |
| `apps/backend` | `.env.example`, `eslint.config.js`, `package-lock.json`, `package.json` |
| `apps/backend/docs` | `API_GATEWAY.md`, `AUTH_API.md`, `CART_WISHLIST_API.md`, `DATABASE_SETUP.md`, `OAUTH_SETUP.md`, `RATE_LIMITING.md`, `TECH_STACK.md` |
| `apps/backend/scripts` | `dbprobe.js`, `migrateImagesToCloudinary.js`, `setAdmin.js` |
| `apps/backend/src` | `app.js`, `server.js` |
| `apps/backend/src/config` | `env.js` |
| `apps/backend/src/controllers` | `admin.controller.js`, `auth.controller.js`, `health.controller.js`, `oauth.controller.js`, `privacy.controller.js`, `redisMonitor.controller.js`, `upload.controller.js`, `wishlist.controller.js` |
| `apps/backend/src/docs` | `openapi.yaml` |
| `apps/backend/src/gateway` | `gateway.app.js`, `gateway.server.js` |
| `apps/backend/src/gateway/middleware` | `proxy.js` |
| `apps/backend/src/lib` | `adminReads.js`, `gemini.js`, `idempotencyCleanup.js`, `jobQueue.js`, `logger.js`, `mailer.js`, `oauth.providers.js`, `prisma.js`, `redis.js`, `reservationSweep.js`, `storage.js`, `tokenCleanup.js` |
| `apps/backend/src/lib/cache` | `cacheEventEmitter.js`, `cacheInspector.js`, `cacheService.js` |
| `apps/backend/src/lib/rateLimiter` | `keys.js`, `limiter.js`, `loginAttempts.lua`, `policies.js`, `response.js` |
| `apps/backend/src/middleware` | `authenticate.js`, `avatarUpload.js`, `cartSession.js`, `errorHandler.js`, `fileUpload.js`, `idempotency.js`, `loginThrottle.js`, `rateLimiter.js`, `requestId.js`, `requestTimeout.js` |
| `apps/backend/src/middleware/validators` | `admin.validators.js`, `product.validators.js`, `wishlist.validators.js` |
| `apps/backend/src/routes` | `admin.routes.js`, `index.js`, `redisMonitor.routes.js`, `wishlist.routes.js` |
| `apps/backend/src/services` | `auth.service.js`, `cart.service.js`, `health.service.js`, `oauth.service.js`, `order.service.js`, `payment.service.js`, `privacy.service.js`, `product.service.js`, `savedCard.service.js`, `upload.service.js`, `wishlist.service.js` |
| `apps/backend/src/services/admin` | `categories.service.js`, `orders.service.js`, `products.service.js`, `stock.service.js` |
| `apps/backend/src/services/notifications` | `notification.service.js` |
| `apps/backend/src/utils` | `jwt.js`, `pagination.js`, `upstream.js` |
| `apps/backend/src/workers` | `emailWorker.js` |
| `apps/backend/tests` | `admin.routes.test.js`, `assistant.test.js`, `emailQueue.test.js`, `errorHandling.test.js`, `gateway.test.js`, `idempotency.test.js`, `idempotencyFlow.test.js`, `inventoryReservation.test.js`, `oauth.test.js`, `order.service.test.js`, `payment.service.test.js`, `privacy.service.test.js`, `product.service.test.js`, `product.validators.test.js`, `redis.integration.test.js`, `redisClient.test.js`, `setAdmin.test.js`, `setup.js`, `slidingWindowRateLimiter.test.js`, `upload.service.test.js`, `wishlist.service.test.js`, `wishlist.validators.test.js` |
| `apps/backend/tests/helpers` | `notificationStore.js` |
| `apps/mobile` | `package-lock.json` |
| `apps/mobile/src/constants` | `brand.ts` |
| `apps/mobile/src/services` | `api-client.ts`, `auth-api.ts` |
| `apps/web` | `index.html`, `netlify.toml`, `package-lock.json`, `vite.config.js` |
| `apps/web/src` | `App.jsx`, `index.css`, `main.jsx` |
| `apps/web/src/components/auth` | `ProtectedRoute.jsx` |
| `apps/web/src/components/cart` | `SideCart.jsx`, `cartToast.jsx` |
| `apps/web/src/components/common` | `PromoBanner.jsx`, `RailNotice.jsx` |
| `apps/web/src/components/dev` | `ReduxStateInspector.jsx` |
| `apps/web/src/components/home` | `HeroSection.jsx`, `SectionFindFavorite.jsx`, `SectionSliderProductCard.jsx`, `SectionSpecialOffer.jsx`, `SectionStartExploring.jsx` |
| `apps/web/src/components/layout` | `Footer.jsx`, `Header.jsx` |
| `apps/web/src/components/product` | `ProductCard.jsx`, `ProductGallery.jsx`, `QuickViewPanel.jsx` |
| `apps/web/src/components/shop` | `ProductGrid.jsx`, `ShopFilters.jsx` |
| `apps/web/src/components/skeletons` | `CartSkeleton.jsx`, `HeaderSkeleton.jsx`, `ProductCardSkeleton.jsx`, `ShopSkeleton.jsx` |
| `apps/web/src/hooks` | `useCart.js`, `useWishlistToggle.js` |
| `apps/web/src/pages` | `Account.jsx`, `Cart.jsx`, `Checkout.jsx`, `Contact.jsx`, `OrderDetail.jsx`, `SaleCollection.jsx`, `SignUp.jsx` |
| `apps/web/src/pages/admin/RedisMonitor` | `AnalyticsTab.jsx`, `CacheManagementTab.jsx`, `LiveActivityTab.jsx`, `OverviewTab.jsx`, `index.jsx` |
| `apps/web/src/redux` | `store.js` |
| `apps/web/src/redux/slices` | `authSlice.js`, `productsSlice.js`, `uiSlice.js`, `wishlistSlice.js` |
| `apps/web/src/services` | `api.js`, `authApi.js`, `productsApi.js`, `redisMonitorApi.js` |
| `apps/web/src/services/http` | `errors.js`, `retry.js` |
| `apps/web/src/services/http/__tests__` | `apiClient.test.js` |
| `apps/web/src/utils` | `productAdapter.js` |

Deleted: `apps/web/public/_redirects`, `apps/web/src/assets/error-notice-bg.jpg`, `apps/web/src/context/CartContext.jsx`.

### Packages

Only the backend has new packages. Shop, admin and phone app have none; the lock files of shop and phone app
only got repaired versions of what they already used.

| Package | Change | For |
|---|---|---|
| `@opentelemetry/` `api`, `context-async-hooks`, `core`, `exporter-trace-otlp-http`, `instrumentation`, `instrumentation-http`, `resources`, `sdk-trace` | new | 28 |
| `@prisma/instrumentation` 6.19.3 | new | 28 |
| `@prometheus-io/client` 0.16.1 | new | 32 |
| `compression` | 1.7.5 → 1.8.2 | 7, Brotli |
| `express` | 4.21.1 → 4.22.3 | published security holes |
| `nodemailer` | 6.9.15 → 10.6.7 | published security holes |
| `sharp` | from the development to the production packages | 4 |
| `prisma` | from the development to the production packages | migrations on the server |
| Node.js | `>=18` → `>=24.7.0 <27` | 14, Argon2id |

### Database migrations

| Migration | What it does |
|---|---|
| `20260811235900_add_product_image` | adds a column that was once added by hand and missing in the history. Changes nothing where it exists |
| `20261225120000_add_contact_messages` | the same for a table |

Both ran on the live database with the release of 28 December 2026.

No table or column was removed or renamed.

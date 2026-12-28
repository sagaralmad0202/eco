# ECO upgrade: summary for the technical lead

28 December 2026. Details: [System design V2](docs/architecture/ECO_SYSTEM_DESIGN_V2.md).

**All 32 planned improvements were worked on: 30 are complete, 2 are built and tested but wait for a
decision. The backend and the admin site are live since 28 December 2026.** The shop has no public site yet, and
the phone app gets its changes with the next build. The existing architecture stayed: one Express backend,
PostgreSQL, the shop, the admin site and the phone app. No new server is required, and nothing was rewritten.

## What got better

| Measured on one computer, old and new version side by side | Before | After |
|---|---|---|
| Product list for the next visitor | 127 ms, 4 queries | 3 ms, none |
| Order with 8 sizes | 969 ms, 15 queries | 596 ms, 8 queries |
| Confirming a payment with 8 sizes | 1,769 ms, 21 queries | 860 ms, 5 queries |
| Catalogue under load (20 callers) | 226 requests/s, p95 159 ms | 4,121 requests/s, p95 6 ms |
| Largest layout shift in the shop | 0.76 | 0.04 (good is up to 0.1) |
| Processor time for one product list | 22 ms | 3 ms |
| Files of the built shop | 15.8 MB | 6.7 MB |
| Backend tests | 735 passed, 4 failed | 961 passed, and 85 new ones with a real database |

These numbers compare two versions under the same conditions. On the live server, which has a tenth of a
processor, a list of 24 products began to arrive after 0.4 s instead of 1.2 s (median of six requests, 0.3 s of it
for the way there). The server keeps a list for a minute; the first visitor after that still waits about a second.

## The changes that matter most

**Security**
- Limits against password guessing and floods now also work without Redis.
- Passwords are stored with Argon2id. Old ones are converted at the next sign-in.
- A social sign-in can only return to our own pages, and uploads are checked by content and stored as new pictures.
- A test calls every address of the API as visitor, customer and administrator. Another one looks for keys in all files.

**Reliability**
- Every call to Razorpay, email, storage, sign-in providers and Gemini has a time limit and a circuit breaker.
- The backend reconnects by itself after the database restarted. Before, it stayed down until somebody restarted it.
- Failed background jobs are kept and can be repeated. Orders and payments are protected against double clicks across servers.
- Shop, admin site and phone app wait for a sleeping server and show no error meanwhile.
- Backup, restore and a recovery guide exist. The live database was saved and completely restored on a computer
  of the owner.

**Operation**
- p50, p95 and p99 of every address in the admin site, plus metrics, alerts and a dashboard for Prometheus and Grafana.
- One request id from the visitor's error message through the log to the background job.
- Checks for every push on GitHub, and a release that checks the live backend and goes back when it broke (built, still off).

**Shop and admin site**
- The shop asks for `/api` on its own address. Before, a guest's cart and a sign-in would have been lost after
  a reload, because shop and backend were two websites for the browser.
- Pages keep their shape while loading, changes show at once, and nothing is wider than the screen from 320 to 1440 px.

## Decisions we need

| Decision | Why it is open |
|---|---|
| Where to keep a second copy of the backups, and who schedules them | the first one was made by hand; they contain customers' data (point 26) |
| Switch automatic release and rollback on | changes GitHub and Render (point 31) |
| Put the shop online at Netlify | needs a new site and a secret; the steps are in [Deployment and rollback](docs/architecture/DEPLOYMENT_AND_ROLLBACK.md#putting-the-shop-online) |
| A paid plan for the backend | the free server sleeps after 15 minutes without visitors, and the next one waits about a minute, sometimes three |
| Redis at the host | optional with one server, required from two on |
| A server for Prometheus, a service for traces | optional; the admin page works without them |

## Risks of the release

| Risk | How it is handled |
|---|---|
| The old version cannot read Argon2id, so going back would lock people out | two releases: the first reads both kinds and still writes the old one (`PASSWORD_HASHING=bcrypt`); the setting is removed after some days |
| Database migrations | the two of this release ran on the live database with it; they only recorded what it already had. Render runs new ones while it deploys, so look at them before a deployment |
| The backend goes live by hand in Render | the steps are in [Deployment and rollback](docs/architecture/DEPLOYMENT_AND_ROLLBACK.md) |

## Not verified

On the live server: signing in as a customer, placing an order, payments, uploads and emails with this version
(what a visitor can reach was checked there, and the owner signed in to the admin site). And in general: a real
load balancer, the automatic release and a rollback on Render, a restore at Neon itself, Netlify's signature (only
imitated), the phone app on a real phone and on Android (only in the iPhone simulator), and browsers other than
Chromium.

## Where to read more

| | |
|---|---|
| Architecture, all 32 points, status table | [System design V2](docs/architecture/ECO_SYSTEM_DESIGN_V2.md) |
| State before, and the plan | [Audit](docs/architecture/ECO_AUDIT_V2.md), [plan](docs/architecture/ECO_UPGRADE_PLAN_V2.md) |
| Releases and going back | [Deployment and rollback](docs/architecture/DEPLOYMENT_AND_ROLLBACK.md) |
| Losing and restoring data | [Backup and recovery](docs/architecture/BACKUP_AND_RECOVERY.md) |
| Log, times, alerts, traces | [Monitoring](apps/backend/docs/MONITORING.md) |
| Running the tests | [Testing](apps/backend/docs/TESTING.md) |

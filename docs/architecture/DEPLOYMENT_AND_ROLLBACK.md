# Deployment and rollback

How a new version of eco gets live, how it is checked, how to go back, and what is
needed to run on more than one server. Losing data is another matter:
[Backup and recovery](BACKUP_AND_RECOVERY.md).

**A new version misbehaves right now?** Go to [Going back](#going-back).

## What runs where

| Part | Runs on | Gets live | Going back |
|---|---|---|---|
| API, background jobs, live news (`apps/backend`) | Render, one free web service | **by hand**: *Manual Deploy* → *Deploy latest commit* | the deployment before, in a few minutes |
| Admin (`apps/admin`) | Netlify | a push to `main` | an earlier deploy, at once |
| Shop (`apps/web`) | prepared for Netlify, but this version has no address yet: [Putting the shop online](#putting-the-shop-online) | then like the admin | then like the admin |
| Phone app (`apps/mobile`) | the customer's phone | no store build is set up yet (there is no `eas.json`) | - |
| Database | Neon | with the backend: Render runs [new migrations](#changes-to-the-database) before the new version starts | never automatically |

## The order of a release

1. **Database first, and only additions.** See [Changes to the database](#changes-to-the-database).
2. **The backend.** The old shop, admin and phone app must still work with it: add
   fields and addresses, do not rename or remove them.
3. **Shop and admin.** A push starts Netlify at once, while the backend waits for a
   person (way A below) or for the checks (B and C). When a page needs a new address of
   the API, push the backend first, and the page when the backend is live.
4. **Clean up** what nothing uses any more, in a later release.

## Checks before a release

`.github/workflows/ci.yml` runs on every push to `main` and every pull request:

| Job | What it checks |
|---|---|
| Backend, on the oldest and the newest allowed Node | keys and passwords in the files, lint, unit tests |
| Backend with PostgreSQL and Redis | all migrations on an empty database, that they build the schema the code expects, the integration tests, rate limits on a real Redis, backup and restore |
| Shop, Admin | lint, tests, build |
| Mobile | types |
| Monitoring rules | alerts, Prometheus settings, dashboard |
| Release | off until it is [switched on](#c-github-releases-checks-and-goes-back) |

## Three ways to release the backend

| | A: by hand in Render | B: Render, after the checks | C: GitHub releases |
|---|---|---|---|
| Starts with | *Manual Deploy* → *Deploy latest commit* | a push whose checks passed | a push whose checks passed |
| Broken tests stop the release | only if somebody looks first | yes | yes |
| The live backend is checked afterwards | by hand | by hand | yes |
| Going back | by hand | by hand | by itself |
| Needs | nothing (as it is today) | one setting in Render | a Render key in GitHub |

A push alone does not change the live backend today: in December 2026 five pushes in a
row had not become live, because nobody had deployed them by hand. To see which version
runs, open the *Deploys* page in Render, or `/api/health/live`, which names it.

B is the smallest useful step. C is the goal. Do not mix B and C: Render would wait for
GitHub and GitHub for Render. The release script recognises this and says so.

### B: Render waits for the checks

Render → the service → *Settings* → *Auto-Deploy* → **After CI Checks Pass**. Leave the
variable `RELEASE_API_URL` in GitHub empty.

### C: GitHub releases, checks and goes back

1. Render → the service → *Settings*: set *Health Check Path* to `/api/health/live`,
   and *Auto-Deploy* to **Off**.
2. Render → *Account Settings* → *API Keys* → *Create API key*: choose the workspace,
   then *Clear all*, and allow only two things: to *read* services, and to *run* deploys.
   Such a key can release and go back, but cannot read the passwords in the service's
   settings or change them.
3. GitHub → *Settings* → *Environments* → `production`: allow deployments only from
   `main`, and add the key as environment **secret** `RENDER_API_KEY`.
4. GitHub → *Settings* → *Secrets and variables* → *Actions* → *Variables*:

   | Variable | Value |
   |---|---|
   | `RELEASE_API_URL` | address of the API, `https://<service>.onrender.com/api` |
   | `RENDER_SERVICE_ID` | `srv-…`, part of the address of the service's page in Render |

With only `RELEASE_API_URL`, the job waits up to 20 minutes for the new version, which
somebody has to deploy in Render meanwhile, and checks it. It cannot go back.

After all checks have passed, `apps/backend/scripts/release.js` does this:

```mermaid
flowchart TD
  P["Push to main"] --> T["All checks"]
  T -- "one fails" --> X["Nothing is released"]
  T -- "all pass" --> D{"Did apps/backend change<br/>since the live version?"}
  D -- "no" --> N["Nothing to release"]
  D -- "yes" --> B["Check the live version, remember what already fails"]
  B --> S["Render builds and starts the new version"]
  S -- "build or start fails" --> K["Render keeps the old version. Job is red"]
  S -- "live" --> C["Check again: database, products, departments,<br/>sign-in needed, protective headers"]
  C -- "all fine" --> OK["Done"]
  C -- "something fails that worked before" --> R["Back to the deployment before, check again. Job is red"]
  C -- "it failed before too" --> H["No rollback: an older version would not help. Job is red"]
```

The checks only read. What fails is asked three times, so one lost answer does not
undo a release. The job itself never touches the database. Nothing is installed in it,
so no package can read the key.

By hand, at any time, without changing anything:

```bash
cd apps/backend && RELEASE_API_URL=https://<service>.onrender.com/api npm run release:check
```

## Going back

### The backend, on Render

1. Render → the service → *Deploys* → **Rollback** beside the last version that worked.
   It takes the finished build and the settings of that time, so there is no new build.
2. Check: `npm run release:check`, or open `/api/health` in a browser.
3. Repair the cause, push, and release it. With way B, Render has switched
   *Auto-Deploy* off after a rollback in the dashboard: switch it on again. (After a
   rollback by GitHub nothing is switched off, so the next push is released, also if it
   still has the mistake.)

Limits: Render keeps few builds, and on a free service only for 7 days. When the
button is missing, undo the change in Git instead, which builds again:

```bash
git revert <commit> && git push
```

### Shop and admin, on Netlify

*Deploys* → the last good one → **Publish deploy**. It is live at once. The next push
replaces it, unless you also choose **Lock to stop auto publishing**.

### The database

**Never automatically, and hardly ever at all.** Because only additions are made
before a release, the old code works with the new tables, and nothing has to be undone.
If a migration has damaged data, that is a case for
[Backup and recovery](BACKUP_AND_RECOVERY.md).

## Changes to the database

The tables change with `npm run db:deploy`, which only runs migrations that have not
run yet. Never use `migrate dev`, `migrate reset` or `db push` with the live database.

**A migration on `main` runs with the next deployment, and nobody is asked again.** On
28 December 2026 two of them ran on the live database one minute before the new version
started. So Render does it while it deploys (to be seen in the service under *Settings* →
*Build Command*).

| Wish | In this release | In a later one, when no old code runs any more |
|---|---|---|
| New table or column | add it, a column empty or with a default | - |
| Rename a column | add the new one, write both, copy the old values | read only the new one, then drop the old one |
| Remove a column | stop using it | drop it |
| A column must have a value | fill the gaps, the code always writes it | `SET NOT NULL` |
| New index on a big table | `CREATE INDEX CONCURRENTLY` in a migration of its own | - |

Before a deployment with a migration: note the time (Neon can
[turn back to it](BACKUP_AND_RECOVERY.md#b-turn-the-database-back)), make a backup, and
look at what will run:

```bash
cd apps/backend && npx prisma migrate status
```

## The release of December 2026

This version has two things that need care:

- **Passwords are stored with Argon2id.** The version before cannot read that. If it
  came back, everybody who signed in meanwhile would have to reset their password. So
  the first release reads both kinds and still writes the old one (bcrypt). Argon2id is
  switched on later, when the version to go back to can read it.
- **Two migrations** (`20260811235900_add_product_image`,
  `20261225120000_add_contact_messages`) bring the folder in line with what the live
  database already has. They create nothing there that exists, and the backend also runs
  before they have.

So, in this order:

1. Render → the service → *Environment*: add `PASSWORD_HASHING` with the value `bcrypt`.
2. Push. Netlify builds the admin site at once. Until the backend follows, its page
   *Performance* says that the server is older; all others work (tried with both versions).
3. When the checks on GitHub have passed: *Manual Deploy* → *Deploy latest commit*.
4. `npm run release:check` in `apps/backend`, and a look at the admin site.
5. After some days without trouble, remove `PASSWORD_HASHING`.

The backend went live on 28 December 2026, and the two migrations ran with it. Step 5 is
still to come.

## Putting the shop online

A browser keeps the shop's cookies only when shop and API are one website for it. With the
shop on `….netlify.app` and the API on `….onrender.com` they are two: a guest's cart stays
empty and a sign-in is gone after a reload (tried in Chromium). So the shop asks for `/api`
on its own address, and Netlify passes that on to the backend, as it does for the admin.

1. **A secret.** Make a random text with `openssl rand -hex 32`. Put it into Render → the
   service → *Environment* as `NETLIFY_PROXY_SECRET`, and never into a file.
2. **The site.** Netlify → *Add new project* → *Import an existing project* → GitHub → this
   repository, base directory `apps/web`. The rest is in `apps/web/netlify.toml`. Before the
   first deploy, add the variable `NETLIFY_PROXY_SECRET` with the same text. If you limit it
   to some scopes, *Runtime* must be one of them.
3. **The address.** In Render, put the shop's address first in `CLIENT_ORIGIN`, such as
   `https://<shop>.netlify.app`. Emails link to the first one.
4. **Look.** Put something into the cart without signing in, and reload: it is still there.
   Sign in, and reload: still signed in. Render's log has no line with
   `netlify_signature_refused`.

**Why the secret?** Behind Netlify all visitors come from Netlify's addresses. Netlify names
the real one and signs the request. With the same secret the backend can check that, and
every visitor has limits of their own. Without it, or with a different one, the shop works,
but all visitors who are not signed in share one limit of 100 reads a minute.

**Who sells, on the invoice.** Add `VITE_SELLER_NAME`, `VITE_SELLER_ADDRESS` (`|` starts a new
line) and `VITE_SELLER_GSTIN` in Netlify, and `VITE_SELLER_PAN` if it should be shown, then
deploy again: they are built into the shop. A line without a value is left off the invoice.
This repository is public, so never put them into a file that is in Git. The phone app has
the same settings as `EXPO_PUBLIC_SELLER_*`.

**On another host** the same two rules are needed: `/api/*` to the backend, everything else to
`index.html`. For the visitors' addresses, see `TRUST_PROXY` in
[Rate limiting](../../apps/backend/docs/RATE_LIMITING.md).

**With a domain of your own** it gets simpler: `www.<domain>` for the shop and `api.<domain>` for
the backend are one website for a browser. Then the shop can ask the backend directly
(`VITE_API_BASE_URL=https://api.<domain>/api` in `apps/web/netlify.toml`), without the `/api`
rule and without the secret.

## Settings of the live backend

Render → the service → *Environment*. `apps/backend/.env.example` describes each one.

| Setting | Value | Without it |
|---|---|---|
| `DATABASE_URL`, `DIRECT_URL` | Neon: the pooled and the direct address | does not start |
| `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET` | two different long random texts | does not start |
| `CLIENT_ORIGIN`, `ADMIN_ORIGIN`, `PUBLIC_API_ORIGIN` | addresses of the shop (the main one first), the admin and the API | browsers are refused, links in emails are wrong |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | the mail provider. The free plan blocks ports 25, 465 and 587: use 2525 | no emails; does not start with `NODE_ENV=production` |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` | from Razorpay | no payments; does not start with `NODE_ENV=production` |
| `STORAGE_*` | the S3-compatible storage for uploaded pictures | uploads are lost with every release |
| `RATE_LIMIT_ENABLED` | `true` | no protection against guessing passwords and floods |
| `REDIS_URL` | *Internal URL* of a Render Key Value | limits, cache and live news work per server |
| `COOKIE_SECURE` | `true`, the default on a hosted server | with `false` it does not start with `NODE_ENV=production` |
| `NETLIFY_PROXY_SECRET` | the same text as in the shop's Netlify site, at least 32 characters | all visitors of the shop share one rate limit |
| `METRICS_TOKEN` | at least 32 random characters | `/api/metrics` stays closed |
| `NODE_ENV` | `production`, **as the last one** | errors show inner details, any `localhost` page may call the API |

Leave `TRUST_PROXY` empty: on Render the backend then trusts exactly Cloudflare and
Render, which is needed to see the visitor's address.

`NODE_ENV=production` has two side effects: sign-in from Expo Go and from a shop running on
a developer's computer stops working against this server, and `npm install` leaves out the
tools for development.

## More than one server

The API keeps nothing in its own memory that another server would miss, so requests can
go to any of them and nothing has to be "sticky":

| What | Where it is kept |
|---|---|
| Who is signed in | in a signed token; sessions in PostgreSQL |
| Rate limits, failed sign-ins, cache | Redis (without it: per server) |
| Live news | published through Redis to all servers |
| Repeated requests (idempotency keys), payments, stock | PostgreSQL |
| Background jobs and their timetable | PostgreSQL: each job is taken by exactly one server |
| Uploaded pictures | the S3-compatible storage (without its keys: per server) |

The log says at every start what is still missing for a second server.

```mermaid
flowchart LR
  V["Browser, phone app"] --> CF["Cloudflare"] --> LB["Load balancer (Render)"]
  LB --> A1["API 1<br/>RUN_JOBS=false"]
  LB --> A2["API 2<br/>RUN_JOBS=false"]
  A1 & A2 --> P[("Neon pooler<br/>PostgreSQL")]
  A1 & A2 <--> R[("Redis")]
  W["Worker<br/>npm run worker"] --> P
  W --> R
```

**On Render** several instances need a paid plan. Render brings the load balancer, so
nothing else is to be set up: choose the number under *Scaling*, and set `REDIS_URL` and the
storage settings first. A separate worker is optional; without one, the API servers do the
jobs as today.

**Elsewhere**, a load balancer needs these settings:

| Setting | Value | Why |
|---|---|---|
| Health check | `GET /api/health/ready`, every 5 to 10 s; out after 2 failures | says no when the database is away or the server is about to stop |
| Restart check | `GET /api/health/live` | says no only when a restart helps |
| `SHUTDOWN_DELAY_SECONDS` | longer than two health checks, such as `25` | the server still answers while the load balancer takes it out |
| Method | fewest open requests, or in turn | nothing is kept per server |
| WebSocket | pass on `Upgrade` for `/api/notifications/live` | live news |
| Idle connections | at most 60 s | the server closes them after 65 s, and must not be the first |
| `TRUST_PROXY` | the addresses of the load balancer | otherwise all visitors share one rate limit |

**Connections to the database.** Each server opens up to 2 × (2 × processor cores + 1)
connections for the API and up to 10 for the jobs. Before adding servers, multiply, and
compare with the limit of the Neon plan. `?connection_limit=5` at the end of
`DATABASE_URL` lowers the first number.

Two servers have been tested together on one database (`tests/integration/twoServers.test.js`),
and with Redis in CI. A real load balancer has not been tested.

## After a release

1. The admin page *Performance*: no address of the API is marked as too slow, no errors.
2. Render → *Logs*, search for `"level":"error"`. Every line has the number of its request.
3. `npm run jobs:failed` in `apps/backend`: emails and other jobs that could not be done.

## Known limits

- The free service sleeps after 15 minutes without visitors, and starting it takes "about one
  minute", says Render. Seen on the live admin site on 28 December: 48 s, 52 s, and once
  3 minutes and 22 s. Render either lets requests wait meanwhile, or refuses the first one at
  once (429, not as JSON, with the header `x-render-routing: hibernate-rate-limited`), and
  that wakes nothing. Netlify stops waiting after 26 seconds (504), but the server goes on
  starting. Shop, admin and phone app know these answers: they show placeholders and ask again
  for a minute or two, and shop and admin ask for up to four minutes who is signed in. Then
  they say that the server is not ready, with a button to try again. How soon after a refusal
  Render lets the next request in is not known yet. Only a paid plan ends this.
- The free server has a tenth of a processor. Imitated on a developer's computer with the
  same small share, a sign-in with an old password hash takes about 7 s, with a new one
  less than 1 s, and a photo of 12 megapixels 5 to 7 s. So whatever checks a password may
  take 25 s instead of 9 s.
- What goes through Netlify ends after 26 s.
- Netlify's signature was tested with a small imitation that signs as Netlify describes it,
  not with Netlify itself.
- The pipeline ran on GitHub for the first time on 28 December. It found two tests that
  depended on the number of processor cores; with these repaired, all checks pass. Its last
  job, the release, is off and has not run.
- `scripts/release.js` was tested with a pretend Render, and its checks with a real
  backend. It has not released to the live service yet: the release of 28 December was done
  by hand.

## Sources

- Render: [deploys](https://render.com/docs/deploys), [rollbacks](https://render.com/docs/rollbacks),
  [health checks](https://render.com/docs/health-checks), [scaling](https://render.com/docs/scaling),
  [free plan](https://render.com/docs/free), [API](https://api-docs.render.com/reference/rollback-deploy),
  [permissions of a key](https://render.com/docs/api-keys)
- Netlify: [manage deploys](https://docs.netlify.com/deploy/manage-deploys/manage-deploys-overview/),
  [passing requests on, signatures, 26 s](https://docs.netlify.com/manage/routing/redirects/rewrites-proxies/),
  [the visitor's address](https://answers.netlify.com/t/is-the-client-ip-header-going-to-be-supported-long-term/11203)
- Express: [behind proxies](https://expressjs.com/en/guide/behind-proxies)

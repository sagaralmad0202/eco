# Testing

| Where | Command | What it needs | What it covers |
|---|---|---|---|
| `apps/backend` | `npm test` | nothing | every part on its own: rules, validation, sign-in, payments, limits, jobs, emails |
| `apps/backend` | `npm run test:integration` | an empty PostgreSQL on this computer | the whole API with a real database |
| `apps/backend` | `npm run lint`, `npm run check:secrets` | nothing | code style, forbidden raw SQL, keys and passwords in files |
| `apps/web`, `apps/admin` | `npm test`, `npm run lint`, `npm run build` | nothing | shop and admin pages with a pretend API |
| `apps/mobile` | `npx tsc --noEmit` | nothing | types only; the phone app has no tests yet |

The same commands run on GitHub for every push and pull request
(`.github/workflows/ci.yml`).

`npm test` never reads `.env`, so it cannot reach the real database, and it gives the
same result on every computer.

## Integration tests

They start from an empty database, build it from the migrations, and send real requests
to the real app. **They delete everything in their database.** So they only accept one on
this computer with `test` in its name, and refuse any other address.

With a PostgreSQL that is installed already:

```bash
createdb eco_test
```

```bash
cd apps/backend && TEST_DATABASE_URL="postgresql://<user>@127.0.0.1:5432/eco_test" npm run test:integration
```

Or with Docker, where the address is the default and can be left out:

```bash
docker run --rm -d --name eco-test-db -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=eco_test -p 5432:5432 postgres:17
```

| Variable | Meaning |
|---|---|
| `TEST_DATABASE_URL` | default `postgresql://postgres:postgres@127.0.0.1:5432/eco_test` |
| `TEST_REDIS_URL` | a Redis on this computer, for example `redis://127.0.0.1:6379/15`. **It is emptied.** Without it the tests use a stand-in |
| `PG_BIN` | the folder of `pg_dump` and `pg_restore`, when they are not in the `PATH` (Mac installer: `/Library/PostgreSQL/<version>/bin`). Without them the backup tests are skipped |

One file: `npm run test:integration -- orders`. All of them take about half a minute one
after the other. Several databases (`eco_test`, `eco_test_b`, …) allow several runs at the
same time.

| File | What it proves |
|---|---|
| `auth` | sign-up, sign-in, renewed sessions, old bcrypt passwords, blocked accounts, forged tokens, requests from other websites |
| `access` | **every** address of the API, read from the app itself: what visitors, customers and admins may do. A new address fails here until its rule is written down |
| `catalogue` | pages of products, search, no repeated queries, the cache and when it is emptied, words that look like SQL |
| `cart`, `account` | the visitor's cart moves along, stock limits, wishlist, notifications |
| `orders` | the last piece is sold once, one order per click, coupons, cancelling and expiry |
| `payments` | a confirmation from shop and webhook at the same moment, forged signatures, a refund for an order that was cancelled |
| `jobs` | a failed job is tried again and kept |
| `twoServers` | two API servers and a worker on one database, health pages, stopping |
| `restart`, `timeouts` | the database restarts, is full or too slow |
| `metrics`, `tracing` | measured times, traces without private data |
| `backup` | a backup comes back complete, and never goes into a database that has tables |
| `migrations` | the migrations build exactly what `schema.prisma` describes |

`npm test` skips `tests/redis.integration.test.js`, which needs a real Redis:

```bash
cd apps/backend && TEST_REDIS_URL=redis://127.0.0.1:6379/15 npx jest --runInBand tests/redis.integration.test.js
```

## Writing one

- Makers for users, addresses, products and carts are in
  `tests/integration/helpers/data.js`; the app and the database in `helpers/app.js`.
- **No repeated queries:** `statementsOf(action)` says how often the database was asked.
  Compare one item with eight; the number must stay the same.

  ```js
  const { count } = await statementsOf(() => as(user).get("/api/orders"));
  ```
- **At the same moment:** hold a row in a transaction, start the others, wait with
  `somebodyWaits()`, then let go. A fixed pause would only sometimes find the mistake.
- **A new address of the API** needs a line in `tests/integration/access.test.js`.
- **A changed `schema.prisma`** needs a migration, or `migrations.test.js` fails.
- Emails, Razorpay and the file storage are never called; their answers are pretended.

## What is not tested automatically

- Clicking through the pages in a real browser, and the phone app.
- Razorpay itself: use its test mode and the [webhook guide](RAZORPAY_WEBHOOK_SETUP.md).
- Sending real emails.
- Many visitors at the same time (load).

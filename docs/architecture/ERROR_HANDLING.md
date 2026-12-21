# API error handling

How a failed request travels from Express to the shopper's screen, and where
to change each piece.

## The contract

Every error response from the API:

```json
{
  "success": false,
  "error": { "code": "VALIDATION_ERROR", "message": "Validation failed",
             "details": [{ "field": "email", "message": "Invalid email" }] },
  "message": "Validation failed",
  "details": [ ... ],
  "requestId": "6f1c2d9e-…"
}
```

`error` is the contract. The top-level `message` / `details` are a legacy
mirror for the shipped mobile app, so remove them only after it reads `error`.
The `X-Request-Id` response header carries the same id.

Every failed request in the web app rejects with one plain object:

```js
{ type, status, message, userMessage, retryable, code, fieldErrors, retryAfter, requestId }
```

`message === userMessage` and both are always safe to show. Raw server text
and stack traces never reach the UI. The technical cause is in `devMessage`.

## Flow

```
component ─► service (productsApi…) ─► api (services/api.js)
                                         │ request interceptor
                                         │   offline? → reject OFFLINE (never sent)
                                         │   refresh in flight? → wait for it
                                         │   Authorization, X-Request-Id
                                         │   fresh AbortController + 10s timer
                                         │ adapter: share identical in-flight GETs
                                         ▼
Express: requestId → logger → … → requestTimeout(9s → 503) → validate (Zod → 422)
         → route (asyncHandler) → errorHandler (envelope, 503 for DB/Redis/upstream)
                                         │
                                         ▼ response interceptor
                                   normalizeError → { type, … }
                                   401 → one shared refresh → replay  (fail → logout)
                                   safe + transient → retry with backoff / Retry-After
                                   otherwise → reject to the component
```

## Types and what the UI does

| type | from | auto-retry | UI |
|---|---|---|---|
| OFFLINE | `navigator.onLine === false` | no | banner; Retry once back online |
| NETWORK | no response | yes (safe requests) | error state + Retry |
| TIMEOUT | our 10s timer / 408 | yes (safe requests) | "Taking longer than usual…" after 3s, then Retry |
| UNAUTHORIZED | 401 | one silent refresh | logout + redirect on protected pages |
| FORBIDDEN | 403 | no | message |
| NOT_FOUND | 404, 410 | no | not-found screen |
| VALIDATION | 400, 409, 413, 422 | no | inline under inputs (`fieldErrorMap`) |
| RATE_LIMITED | 429 | yes if Retry-After ≤ 10s | "Too many requests, please wait X seconds" |
| SERVER | 5xx | only 502/503/504 | error state + Retry + support reference |
| CANCELLED | unmount / newer search | no | nothing |

A request is **safe** to retry if it is a GET, HEAD or OPTIONS, or if it is
any method with an `Idempotency-Key` header (orders already send one).
Retries wait about 500ms, 1s, then 2s (±20% jitter), with at most 3 retries.
Opt out per call with `{ retry: false }`, or tune it with `{ retry: { retries: 1 } }`.

## Building blocks

| Need | Use |
|---|---|
| Load a page or section | `useApiRequest(key, ({signal}) => …)` + `<RequestState>` |
| Submit / mutate | `useAsyncAction(fn)` (ref-guarded, `pending` cleared in finally) |
| Search / filters | `useDebouncedValue(v, 300)` + `useLatestRequest()` |
| Show an action error | `notifyError(err)` (one toast per type, skips CANCELLED/OFFLINE) |
| Form 422 | `fieldErrorMap(err)` → `{ field: message }` |
| Crash containment | `<ErrorBoundary resetKey={pathname}>` (already wraps all routes) |
| Third-party call (backend) | `callUpstream("Razorpay", (signal) => …, { signal: req.signal })` |

`Contact.jsx` (submit + 422 + 429) and `ProductPage.jsx` (page load, abort,
slow notice, Retry vs not-found) are the reference refactors.

## Tracing a user's error

The web app sends an `X-Request-Id` (a UUID) on every request and reuses it
across retries. The backend keeps that id, logs every line with it, and returns
it in the header and in the body. On a 5xx the error state shows
`Reference: 6f1c2d9e`. Search the logs for that prefix to find the request.
Pino redacts auth headers, cookies, passwords and tokens, and production
responses never include stacks.

## Settings

| Variable | Default | Where |
|---|---|---|
| `VITE_API_TIMEOUT_MS` | 10000 | web: client timeout (uploads: 60s) |
| `REQUEST_TIMEOUT_MS` | 9000 | api: deadline → 503, just under the client's timeout |
| `UPLOAD_REQUEST_TIMEOUT_MS` | 55000 | api: multipart deadline |
| `RATE_LIMIT_*` | see `.env.example` | api: Redis sliding-window limiter |

## Tests

- `apps/web`: `npm test` covers offline, timeout, 404, 422, 429 + Retry-After,
  500 vs 503 retry, 401 refresh queue, double-click, dedupe, boundary, and hooks.
- `apps/backend`: `npm test -- errorHandling` covers the envelope, 422, 503 for
  DB/Redis/upstream, request timeout, and request ids.

## Checkout, payment and cart safety

**One click, one order.** Pay runs through `useAsyncAction`, which uses a ref
guard, so clicks within the same tick are dropped. `services/checkoutSession.js`
keeps an **order Idempotency-Key per checkout attempt**: same cart, address and
coupon means the same key, and it survives reloads. A re-click after a timeout
gets the original order back from the server. The key is retired once the order
exists, or after a final 4xx (so a stored 422 is never replayed). Razorpay
`create-order` uses a per-attempt payment key the same way. `verify` is keyed by
the Razorpay payment id.

**No double charge after a network drop.** The moment Razorpay reports success,
the payment ids are saved (`rememberUnconfirmedPayment`) *before* `verify` is
called. Every later Pay or Retry first runs `resolveBeforePaying(orderId)`:

| Server says | Result |
|---|---|
| order CONFIRMED / payment PAID | success, no new payment |
| unconfirmed payment on record → verify replays OK | success |
| verify → 202 (authorized, not captured) | "awaiting capture", no new payment |
| status can't be read | error + Retry, Razorpay is **not** opened |
| verify definitively rejected (bad signature) | a fresh payment is allowed |

The server is the backstop either way. `create-order` refuses paid orders and
reconciles captured payments. Amounts always come from `order.total` in the DB,
and the validators strip any amount the client sends. Signatures are checked
with HMAC and `timingSafeEqual`.

**Server idempotency** (`middleware/idempotency.js`, stored in PostgreSQL):
- A duplicate that arrives while the first request is running waits up to 8s
  and replays the result. After that it gets 409 `IDEMPOTENCY_IN_PROGRESS` +
  Retry-After, which the client auto-retries.
- The result is stored *before* the response is sent.
- A request-timeout 503 leaves the key PROCESSING (not FAILED), so a retry
  can't run the handler a second time in parallel. The late result is stored
  and replayed.
- Order and payment routes get `PAYMENT_REQUEST_TIMEOUT_MS` (25s) on the server
  and 30s on the client.

**Cart.** Quantity changes are optimistic, debounced by 300ms, and limited to
**one PATCH in flight per line**, with the newest value sent next. A failure
rolls back only that line to the last server quantity, with one toast. `+/-`
applies deltas to the latest *intended* quantity, so fast clicks aren't lost.
Add to cart ignores a second click for the same variant while the first is in
flight.

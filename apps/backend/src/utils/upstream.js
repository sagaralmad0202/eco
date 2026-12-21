// Wrap a call to a third-party service (Razorpay, Cloudinary, SMTP, S3...).
//
//   const order = await callUpstream("Razorpay", (signal) =>
//     razorpay.orders.create(payload, { signal }), { timeoutMs: 8000, signal: req.signal });
//
// - Bounded: gives up after timeoutMs (and when the request's own deadline,
//   req.signal, fires) instead of holding the request open.
// - Translated: any failure becomes ApiError 503 UPSTREAM_UNAVAILABLE with
//   Retry-After, so the client sees "try again shortly", not a 500 "bug".
// - Private: the provider's error (which may include keys or request
//   payloads) goes to the log as `cause`, never into the response.
//
// Deliberately NOT retried here: a payment-create that timed out may have
// succeeded on the provider's side. Retries belong where an idempotency key
// makes them safe (the client's Idempotency-Key header + idempotency middleware).

const ApiError = require("./ApiError");

async function callUpstream(name, fn, { timeoutMs = 8000, signal } = {}) {
  const timeout = AbortSignal.timeout(timeoutMs);
  const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
  try {
    return await Promise.race([
      fn(combined),
      new Promise((_, reject) => {
        combined.addEventListener(
          "abort",
          () => reject(combined.reason ?? new DOMException("Aborted", "AbortError")),
          { once: true },
        );
      }),
    ]);
  } catch (err) {
    if (err instanceof ApiError) throw err;
    const wrapped = new ApiError(
      503,
      `${name} is temporarily unavailable. Please try again shortly.`,
      undefined,
      "UPSTREAM_UNAVAILABLE",
    );
    wrapped.retryAfter = 5;
    wrapped.cause = err;
    throw wrapped;
  }
}

module.exports = { callUpstream };

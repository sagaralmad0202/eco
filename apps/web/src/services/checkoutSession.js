// Idempotency keys and "payment in limbo" markers for one checkout, kept in
// sessionStorage so they survive a reload, a flaky network and a re-click,
// and are forgotten when the tab closes.
//
// Rules:
//  • ORDER key — one per checkout attempt. An attempt is identified by what
//    the order would contain (cart, address, coupon). Re-clicking Pay after a
//    timeout reuses the key, so the server replays the first order instead of
//    creating a second. Changing the cart/address/coupon is a new attempt.
//  • PAYMENT key — one per order per attempt to open Razorpay. Reused on
//    retry; rotated after a definitive outcome (dismissed, failed, rejected)
//    so a stored error response is never replayed at the user forever.
//  • UNCONFIRMED payment — written the instant Razorpay reports success,
//    BEFORE we call verify. If verify never answers (network drop), this is
//    what stops the page from offering a second payment.

const STORAGE_KEY = "eco_checkout_session_v1";

function newKey(prefix) {
  const random =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}-${random}`; // matches the server's /^[\w.~-]{8,256}$/
}

function read() {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY)) ?? {};
  } catch {
    return {};
  }
}

function write(state) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Private mode / quota: keys then live only for this page view, which
    // still covers double-clicks and automatic retries.
  }
}

/** Stable identity of "the order this click would place". */
export function orderAttemptSignature({ cartFingerprint, addressId, address, couponCode }) {
  return JSON.stringify([
    cartFingerprint ?? "",
    addressId ?? "",
    (couponCode ?? "").toUpperCase(),
    // What the address says: a saved one can be edited between two attempts.
    address ?? "",
  ]);
}

export function orderAttemptKey(signature) {
  const state = read();
  if (state.order?.signature === signature) return state.order.key;
  const key = newKey("ord");
  write({ ...state, order: { signature, key } });
  return key;
}

/** The order exists (or the attempt was definitively rejected): next click is a new attempt. */
export function endOrderAttempt() {
  const state = read();
  delete state.order;
  write(state);
}

export function paymentAttemptKey(orderId) {
  const state = read();
  const existing = state.payments?.[orderId];
  if (existing) return existing;
  const key = newKey("pay");
  write({ ...state, payments: { ...state.payments, [orderId]: key } });
  return key;
}

export function rotatePaymentAttempt(orderId) {
  const state = read();
  if (state.payments) delete state.payments[orderId];
  write(state);
}

export function rememberUnconfirmedPayment(orderId, payment) {
  const state = read();
  write({ ...state, unconfirmed: { ...state.unconfirmed, [orderId]: payment } });
}

export function unconfirmedPayment(orderId) {
  return orderId ? (read().unconfirmed?.[orderId] ?? null) : null;
}

export function forgetUnconfirmedPayment(orderId) {
  const state = read();
  if (state.unconfirmed) delete state.unconfirmed[orderId];
  write(state);
}

/** Paid and done: nothing about this checkout needs remembering. */
export function clearCheckoutSession() {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}

// The money-moving steps of checkout, separated from the Checkout page so the
// rules can be tested without rendering it.
//
// Invariant: we never open Razorpay for an order unless the server has just
// told us that order is unpaid AND we hold no unconfirmed payment for it.

import orderApi from "./orderApi";
import paymentApi from "./paymentApi";
import { ErrorType, normalizeError } from "./http/errors";
import {
  orderAttemptKey,
  orderAttemptSignature,
  endOrderAttempt,
  paymentAttemptKey,
  rotatePaymentAttempt,
  unconfirmedPayment,
  forgetUnconfirmedPayment,
  rememberUnconfirmedPayment,
  clearCheckoutSession,
} from "./checkoutSession";

// 4xx answers are final for this request: retrying the same key would only
// replay the same stored error, so the attempt ends and the next click gets
// a fresh key. Transient failures keep the key so the retry is deduplicated.
const FINAL_TYPES = new Set([
  ErrorType.VALIDATION,
  ErrorType.NOT_FOUND,
  ErrorType.FORBIDDEN,
  ErrorType.UNAUTHORIZED,
]);
const isFinal = (error) => FINAL_TYPES.has(error.type) && error.code !== "IDEMPOTENCY_IN_PROGRESS";

/** Create the order once per attempt. Re-clicks and retries reuse the key. */
export async function placeOrder({ cartFingerprint, addressId, address, couponCode }) {
  const key = orderAttemptKey(orderAttemptSignature({ cartFingerprint, addressId, address, couponCode }));
  try {
    const response = await orderApi.create({ addressId, couponCode }, key);
    endOrderAttempt();
    return response.data;
  } catch (thrown) {
    const error = normalizeError(thrown);
    if (isFinal(error)) endOrderAttempt();
    throw error;
  }
}

/** Ask the server for a Razorpay order for this internal order. */
export async function createPayment(orderId) {
  try {
    const response = await paymentApi.createRazorpayOrder(orderId, paymentAttemptKey(orderId));
    return response.data;
  } catch (thrown) {
    const error = normalizeError(thrown);
    if (isFinal(error)) rotatePaymentAttempt(orderId);
    throw error;
  }
}

/** Razorpay's modal closed without a payment (dismissed or failed). */
export function endPaymentAttempt(orderId) {
  rotatePaymentAttempt(orderId);
}

/**
 * Razorpay says the customer paid. Record that first (so a network drop can't
 * lead to a second charge), then verify on the server, which checks the
 * signature and the amount.
 */
export async function confirmPayment(orderId, result) {
  const payment = {
    razorpayPaymentId: result.razorpay_payment_id,
    razorpayOrderId: result.razorpay_order_id,
    razorpaySignature: result.razorpay_signature,
  };
  rememberUnconfirmedPayment(orderId, payment);
  return verifyUnconfirmed(orderId, payment);
}

async function verifyUnconfirmed(orderId, payment) {
  try {
    // Idempotency-Key is derived from the payment id, so re-verifying the
    // same payment replays the first verdict instead of running it twice.
    const response = await paymentApi.verifyRazorpayPayment({ orderId, ...payment });
    const verification = response.data;
    if (verification.confirmed) clearCheckoutSession();
    return verification;
  } catch (thrown) {
    const error = normalizeError(thrown);
    // The server definitively rejected this payment (bad signature, failed
    // at the gateway): it is not "in limbo" any more.
    if (isFinal(error)) forgetUnconfirmedPayment(orderId);
    throw error;
  }
}

/**
 * Before opening Razorpay for an existing order — including every Retry —
 * find out whether money already moved.
 *
 * @returns {Promise<
 *   { action: "done", verification } |      // paid: nothing is left to pay
 *   { action: "wait", verification } |      // authorized, awaiting capture
 *   { action: "cancelled" } |               // order expired/cancelled
 *   { action: "pay" }                       // safe to open Razorpay
 * >}
 * Throws (normalized) if the status can't be determined. Callers must then
 * show an error with Retry and must NOT open Razorpay.
 */
export async function resolveBeforePaying(orderId) {
  const order = (await orderApi.get(orderId)).data;

  if (order.status === "CONFIRMED" || order.paymentStatus === "PAID") {
    clearCheckoutSession();
    // Paid, but too late: the order had been cancelled.
    const refundRequired = order.status === "CANCELLED";
    return { action: "done", verification: { confirmed: !refundRequired, refundRequired, orderId } };
  }
  if (order.status === "CANCELLED") {
    return { action: "cancelled" };
  }

  // The order is not marked paid yet, but Razorpay told us it was paid and
  // we never heard back from verify. Finish THAT payment instead of
  // starting a new one.
  const pending = unconfirmedPayment(orderId);
  if (pending) {
    try {
      const verification = await verifyUnconfirmed(orderId, pending);
      return verification.confirmed ? { action: "done", verification } : { action: "wait", verification };
    } catch (thrown) {
      const error = normalizeError(thrown);
      if (!isFinal(error)) throw error; // still can't tell: don't allow paying
      // Definitively rejected: fall through, a new payment is allowed.
    }
  }

  return { action: "pay" };
}

/**
 * Leaves an order that was placed but not paid, because the customer has changed
 * what it should be. If it was paid after all, nothing new may be ordered.
 *
 * @returns Like resolveBeforePaying. "cancelled" means a new order may be placed.
 */
export async function leaveOrder(orderId) {
  const state = await resolveBeforePaying(orderId);
  if (state.action !== "pay") return state;

  try {
    await orderApi.cancel(orderId, { unpaidOnly: true });
    return { action: "cancelled" };
  } catch (thrown) {
    const error = normalizeError(thrown);
    if (error.status !== 409) throw error;
    // Paid in the meantime, for example in the customer's UPI app.
    const now = await resolveBeforePaying(orderId);
    if (now.action === "pay") throw error;
    return now;
  }
}

export { unconfirmedPayment };

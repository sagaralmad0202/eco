import api from "./api";
import { PAYMENT_TIMEOUT_MS } from "./orderApi";

function generateIdempotencyKey(prefix = "pay") {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const timestamp = Date.now().toString(36);
  const randomStr = Math.random().toString(36).slice(2, 10);
  const randomStr2 = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${timestamp}-${randomStr}-${randomStr2}`;
}

export const paymentApi = {
  /**
   * `idempotencyKey` should be the checkout attempt's payment key
   * (services/checkoutSession.js): reused on retry, rotated after a
   * definitive outcome. A key fixed per order forever (the old fallback)
   * would replay a stored 409 for 24 hours.
   */
  async createRazorpayOrder(orderId, idempotencyKey) {
    const key = idempotencyKey || generateIdempotencyKey("pay");
    const response = await api.post(
      "/payments/razorpay/create-order",
      {
        orderId,
      },
      {
        headers: {
          "Idempotency-Key": key,
        },
        timeout: PAYMENT_TIMEOUT_MS,
      },
    );
    return response.data;
  },

  async verifyRazorpayPayment(payload, idempotencyKey) {
    const key =
      idempotencyKey ||
      (payload.razorpayPaymentId
        ? `vfy-${payload.razorpayPaymentId}`
        : generateIdempotencyKey("vfy"));
    // Keyed by the Razorpay payment id: verifying the same payment again
    // (after a network drop) replays the first verdict.
    const response = await api.post("/payments/razorpay/verify", payload, {
      headers: {
        "Idempotency-Key": key,
      },
      timeout: PAYMENT_TIMEOUT_MS,
    });
    return response.data;
  },
};

export default paymentApi;

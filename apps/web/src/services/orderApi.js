import api from "./api";

// Placing an order runs a stock-reservation transaction; give it longer than
// the default 10s (the server's budget for this route is 25s).
export const PAYMENT_TIMEOUT_MS = 30_000;

function generateIdempotencyKey(prefix = "idem") {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const timestamp = Date.now().toString(36);
  const randomStr = Math.random().toString(36).slice(2, 10);
  const randomStr2 = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${timestamp}-${randomStr}-${randomStr2}`;
}

export const orderApi = {
  /**
   * Pass the checkout attempt's key (services/checkoutSession.js). A fresh
   * key per call would make every re-click a brand-new order; the generated
   * fallback exists only for callers outside checkout.
   */
  async create({ addressId, couponCode }, idempotencyKey) {
    const key = idempotencyKey || generateIdempotencyKey("ord");
    const response = await api.post(
      "/orders",
      {
        addressId,
        ...(couponCode ? { couponCode } : {}),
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

  /** What the bag would cost with this discount code. Places nothing. */
  async quote(couponCode) {
    const response = await api.post("/orders/quote", { couponCode });
    return response.data;
  },

  async get(orderId) {
    const response = await api.get(`/orders/${orderId}`);
    return response.data;
  },

  async history({ page = 1, limit = 50 } = {}) {
    const response = await api.get("/orders/history", {
      params: { page, limit },
    });
    return response.data;
  },

  /** `unpaidOnly`: answers 409 and cancels nothing if the order was paid after all. */
  async cancel(orderId, { unpaidOnly = false } = {}) {
    const response = await api.post(`/orders/${orderId}/cancel`, { unpaidOnly });
    return response.data;
  },
};

export default orderApi;

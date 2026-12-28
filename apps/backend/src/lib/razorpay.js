const { getRazorpayClient } = require("./razorpay.client");
const { callUpstream } = require("../utils/upstream");

// Longer than for other services, within the 25 s a payment request has
// (PAYMENT_REQUEST_TIMEOUT_MS): giving up early helps nobody who wants to pay.
const TIMEOUT_MS = 15_000;

/** One request to Razorpay: `await razorpay((client) => client.orders.fetch(id))`. */
const razorpay = (request) =>
  callUpstream("Razorpay", () => request(getRazorpayClient()), { timeoutMs: TIMEOUT_MS });

module.exports = { razorpay };

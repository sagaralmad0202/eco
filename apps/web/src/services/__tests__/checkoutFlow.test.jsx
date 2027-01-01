// Checkout money-safety: one order per attempt, stable Idempotency-Keys, and
// no second charge after a network drop. The real API client, interceptors,
// retry policy and sessionStorage run; only the network is mocked.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import axios from "axios";
import MockAdapter from "axios-mock-adapter";
import { setTransport } from "../http/dedupe";
import { setAccessToken } from "../api";
import { useAsyncAction } from "../../hooks/useAsyncAction";
import { placeOrder, confirmPayment, resolveBeforePaying, createPayment, leaveOrder } from "../checkoutFlow";
import { unconfirmedPayment } from "../checkoutSession";
import { ErrorType } from "../http/errors";

const ORDER_ID = "9ec040be-c3b1-42f7-bb02-8b6dc4cb3b06";
const ADDRESS_ID = "1f6b0c1e-2d3a-4b5c-8d9e-0a1b2c3d4e5f";
const RAZORPAY_RESULT = {
  razorpay_payment_id: "pay_ABC123",
  razorpay_order_id: "order_XYZ789",
  razorpay_signature: "a".repeat(64),
};

let mock;
let calls;

function header(config, name) {
  return config.headers?.get?.(name) ?? config.headers?.[name];
}

beforeEach(() => {
  sessionStorage.clear();
  setAccessToken("token");
  Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => true });
  const host = axios.create();
  mock = new MockAdapter(host);
  const adapter = host.defaults.adapter;
  calls = [];
  setTransport((config) => {
    calls.push({ method: config.method.toUpperCase(), url: config.url, key: header(config, "Idempotency-Key") });
    return adapter(config);
  });
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  setTransport();
});

const posts = (url) => calls.filter((c) => c.method === "POST" && c.url === url);
const order = { id: ORDER_ID, orderNumber: "ORD-2026-000148", total: "1499.00" };
const attempt = { cartFingerprint: "v1:2|v2:1", addressId: ADDRESS_ID };

describe("Pay button", () => {
  function PayButton() {
    const { run, pending } = useAsyncAction(() => placeOrder(attempt));
    return (
      <button type="button" disabled={pending} onClick={() => run()}>
        {pending ? "Creating order…" : "Pay"}
      </button>
    );
  }

  it("double-click (even triple) creates exactly one order", async () => {
    mock.onPost("/orders").reply(() => new Promise((r) => setTimeout(() => r([201, { data: order }]), 50)));
    render(<PayButton />);
    const button = screen.getByRole("button");

    act(() => {
      fireEvent.click(button);
      fireEvent.click(button);
      fireEvent.click(button);
    });

    await waitFor(() => expect(button.textContent).toBe("Pay"));
    expect(posts("/orders")).toHaveLength(1);
  });

  it("a retry after a failure reuses the SAME Idempotency-Key (server replays, no 2nd order)", async () => {
    mock.onPost("/orders").replyOnce(500).onPost("/orders").replyOnce(201, { data: order });

    const first = await placeOrder(attempt).catch((e) => e);
    expect(first.type).toBe(ErrorType.SERVER);
    const second = await placeOrder(attempt);

    expect(second.id).toBe(ORDER_ID);
    const [a, b] = posts("/orders");
    expect(a.key).toMatch(/^ord-/);
    expect(b.key).toBe(a.key);
  });

  it("starts a new attempt (new key) after the order succeeds or the cart changes", async () => {
    mock.onPost("/orders").reply(201, { data: order });
    await placeOrder(attempt);
    await placeOrder(attempt); // a later, separate checkout of the same bag
    await placeOrder({ ...attempt, cartFingerprint: "v1:3|v2:1" });
    const keys = posts("/orders").map((c) => c.key);
    expect(new Set(keys).size).toBe(3);
  });

  it("an address that was edited between two attempts is a new attempt, though its id is the same", async () => {
    mock.onPost("/orders").reply(500);
    await placeOrder({ ...attempt, address: "12 MG Road" }).catch(() => {});
    await placeOrder({ ...attempt, address: "14 MG Road" }).catch(() => {});
    const [a, b] = posts("/orders");
    expect(b.key).not.toBe(a.key);
  });

  it("after a final 4xx, the next click gets a fresh key (a stored 422 is never replayed)", async () => {
    mock
      .onPost("/orders").replyOnce(422, { error: { code: "VALIDATION_ERROR", message: "Coupon is invalid", details: [] } })
      .onPost("/orders").replyOnce(201, { data: order });
    await placeOrder(attempt).catch(() => {});
    await placeOrder(attempt);
    const [a, b] = posts("/orders");
    expect(b.key).not.toBe(a.key);
  });

  it("Razorpay create-order sends a per-attempt key and reuses it on retry", async () => {
    mock
      .onPost("/payments/razorpay/create-order").replyOnce(500)
      .onPost("/payments/razorpay/create-order").replyOnce(201, { data: { razorpayOrderId: "order_1" } });
    await createPayment(ORDER_ID).catch(() => {});
    await createPayment(ORDER_ID);
    const [a, b] = posts("/payments/razorpay/create-order");
    expect(a.key).toMatch(/^pay-/);
    expect(b.key).toBe(a.key);
  });

  it("waits and retries when the server says the same key is still processing", async () => {
    mock
      .onPost("/orders").replyOnce(409, { error: { code: "IDEMPOTENCY_IN_PROGRESS", message: "…" } }, { "retry-after": "0" })
      .onPost("/orders").replyOnce(201, { data: order });
    const result = await placeOrder(attempt);
    expect(result.id).toBe(ORDER_ID);
    const [a, b] = posts("/orders");
    expect(b.key).toBe(a.key);
  });
});

describe("network drop after payment", () => {
  async function payThenLoseVerify() {
    // Razorpay says paid; our verify call never gets an answer.
    mock.onPost("/payments/razorpay/verify").networkError();
    const error = await confirmPayment(ORDER_ID, RAZORPAY_RESULT).catch((e) => e);
    expect(error.type).toBe(ErrorType.NETWORK);
    expect(unconfirmedPayment(ORDER_ID)).toMatchObject({ razorpayPaymentId: "pay_ABC123" });
    mock.reset();
    calls.length = 0;
  }

  it("Retry finds the order already paid and does NOT open a new payment", async () => {
    await payThenLoseVerify();
    mock.onGet(`/orders/${ORDER_ID}`).reply(200, { data: { id: ORDER_ID, status: "CONFIRMED", paymentStatus: "PAID" } });

    const outcome = await resolveBeforePaying(ORDER_ID);

    expect(outcome.action).toBe("done");
    expect(posts("/payments/razorpay/create-order")).toHaveLength(0);
  }, 10_000);

  it("re-verifies THE SAME payment (same key) when the order isn't marked paid yet", async () => {
    await payThenLoseVerify();
    mock.onGet(`/orders/${ORDER_ID}`).reply(200, { data: { id: ORDER_ID, status: "PENDING", paymentStatus: "PENDING" } });
    mock.onPost("/payments/razorpay/verify").reply(200, { data: { confirmed: true, orderId: ORDER_ID } });

    const outcome = await resolveBeforePaying(ORDER_ID);

    expect(outcome.action).toBe("done");
    expect(posts("/payments/razorpay/verify")[0].key).toBe("vfy-pay_ABC123");
    expect(posts("/payments/razorpay/create-order")).toHaveLength(0);
  }, 10_000);

  it("if the status still can't be checked, it refuses to proceed (no create-order)", async () => {
    await payThenLoseVerify();
    mock.onGet(`/orders/${ORDER_ID}`).reply(503);

    const error = await resolveBeforePaying(ORDER_ID).catch((e) => e);

    expect(error.type).toBe(ErrorType.SERVER);
    expect(posts("/payments/razorpay/create-order")).toHaveLength(0);
    expect(unconfirmedPayment(ORDER_ID)).not.toBeNull(); // still guarded
  }, 15_000);

  it("authorized-but-not-captured means wait, not pay again", async () => {
    await payThenLoseVerify();
    mock.onGet(`/orders/${ORDER_ID}`).reply(200, { data: { id: ORDER_ID, status: "PENDING" } });
    mock.onPost("/payments/razorpay/verify").reply(202, { data: { confirmed: false } });

    expect((await resolveBeforePaying(ORDER_ID)).action).toBe("wait");
  }, 10_000);

  it("only a definitive rejection (bad signature) allows a fresh payment", async () => {
    await payThenLoseVerify();
    mock.onGet(`/orders/${ORDER_ID}`).reply(200, { data: { id: ORDER_ID, status: "PENDING" } });
    mock.onPost("/payments/razorpay/verify").reply(400, { error: { message: "Razorpay signature verification failed" } });

    expect((await resolveBeforePaying(ORDER_ID)).action).toBe("pay");
    expect(unconfirmedPayment(ORDER_ID)).toBeNull();
  }, 10_000);
});

describe("leaving an order that was not paid", () => {
  const CANCEL = `/orders/${ORDER_ID}/cancel`;
  const orderIs = (status, paymentStatus) => [200, { data: { id: ORDER_ID, status, paymentStatus } }];

  it("cancels it, but only as long as it is unpaid", async () => {
    mock.onGet(`/orders/${ORDER_ID}`).reply(...orderIs("PENDING", "PENDING"));
    mock.onPost(CANCEL).reply(200, { data: {} });

    expect((await leaveOrder(ORDER_ID)).action).toBe("cancelled");
    expect(JSON.parse(mock.history.post[0].data)).toEqual({ unpaidOnly: true });
  });

  it("if it was paid in the meantime, that is the order and nothing new is placed", async () => {
    mock.onGet(`/orders/${ORDER_ID}`).replyOnce(...orderIs("PENDING", "PENDING"));
    mock.onPost(CANCEL).reply(409, { message: "An order in CONFIRMED status cannot be cancelled" });
    mock.onGet(`/orders/${ORDER_ID}`).reply(...orderIs("CONFIRMED", "PAID"));

    expect(await leaveOrder(ORDER_ID)).toMatchObject({ action: "done", verification: { confirmed: true } });
  });

  it("if that cannot be found out, it says so and cancels nothing", async () => {
    mock.onGet(`/orders/${ORDER_ID}`).reply(400, { message: "Not now" });

    await expect(leaveOrder(ORDER_ID)).rejects.toMatchObject({ status: 400 });
    expect(posts(CANCEL)).toHaveLength(0);
  });

  it("an order that was paid too late is not called confirmed", async () => {
    mock.onGet(`/orders/${ORDER_ID}`).reply(...orderIs("CANCELLED", "PAID"));

    expect((await resolveBeforePaying(ORDER_ID)).verification).toMatchObject({ confirmed: false, refundRequired: true });
  });
});

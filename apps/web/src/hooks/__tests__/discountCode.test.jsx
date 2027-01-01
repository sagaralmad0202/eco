// The discount code at checkout: what the page says and what the order is
// placed with. The real API client runs; only the network is mocked.

import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import axios from "axios";
import MockAdapter from "axios-mock-adapter";
import { setTransport } from "../../services/http/dedupe";
import { useDiscountCode } from "../useDiscountCode";

let network;
let bag; // the subtotal of the bag on the server
const asked = () => network.history.post.map(({ data }) => JSON.parse(data).couponCode);

beforeEach(() => {
  Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => true });
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const host = axios.create();
  network = new MockAdapter(host);
  setTransport(host.defaults.adapter);
  bag = "200.00";
  network.onPost("/orders/quote").reply(({ data }) => {
    const { couponCode } = JSON.parse(data);
    if (couponCode !== "TEN") return [400, { message: "Coupon is invalid or inactive" }];
    return [200, { data: { couponCode, subtotal: bag, discount: (bag / 10).toFixed(2) } }];
  });
});
afterEach(() => {
  cleanup();
  setTransport();
});

const flushPendingUpdates = async () => [];
const refreshCart = vi.fn();
function open(initial = null) {
  const view = renderHook((props) => useDiscountCode({ initial, flushPendingUpdates, refreshCart, ...props }), {
    initialProps: { subtotal: bag },
  });
  return {
    now: () => view.result.current,
    type: (text) => act(() => view.result.current.change(text)),
    apply: () => act(() => view.result.current.apply()),
    codeForOrder: () => act(() => view.result.current.codeForOrder()),
    changeBag: (subtotal) => {
      bag = subtotal;
      view.rerender({ subtotal });
    },
  };
}

it("applies a code, in capitals and without spaces around it", async () => {
  const discount = open();
  discount.type("  ten ");
  await discount.apply();

  expect(discount.now()).toMatchObject({ code: "TEN", input: "TEN", error: null, quote: { discount: "20.00" } });
  expect(await discount.codeForOrder()).toEqual({ ok: true, code: "TEN" });
});

it("a wrong code stops the order once, then the customer can go on without it", async () => {
  const discount = open();
  discount.type("nope");

  expect(await discount.codeForOrder()).toEqual({ ok: false });
  expect(discount.now()).toMatchObject({ code: undefined, error: "Coupon is invalid or inactive" });
  expect(await discount.codeForOrder()).toEqual({ ok: true });
  expect(asked()).toEqual(["NOPE"]);

  discount.type("ten"); // another one is checked again
  expect(await discount.codeForOrder()).toEqual({ ok: true, code: "TEN" });
});

it("the discount follows the bag", async () => {
  const discount = open();
  discount.type("TEN");
  await discount.apply();

  discount.changeBag("300.00");
  expect(discount.now().isOutOfDate).toBe(true);
  await waitFor(() => expect(discount.now().quote.discount).toBe("30.00"));
  expect(discount.now().isOutOfDate).toBe(false);

  discount.changeBag("0.00"); // everything was bought
  expect(discount.now().isOutOfDate).toBe(false);
});

it("says so when the shop's own offer takes off more", async () => {
  network.reset();
  network.onPost("/orders/quote").reply(200, { data: { couponCode: "SUMMER", subtotal: bag, discount: "50.00" } });
  const discount = open();
  discount.type("TEN");
  await discount.apply();

  expect(discount.now()).toMatchObject({ code: undefined, input: "", note: "The SUMMER offer already takes off more than TEN." });
  expect(await discount.codeForOrder()).toEqual({ ok: true });
});

it("with a server that cannot check codes yet, the order checks it", async () => {
  network.reset();
  network.onPost("/orders/quote").reply(404, { message: "Route not found" });
  const discount = open();
  discount.type("TEN");
  await discount.apply();

  expect(discount.now()).toMatchObject({ code: "TEN", quote: null, error: null });
  expect(await discount.codeForOrder()).toEqual({ ok: true, code: "TEN" });
});

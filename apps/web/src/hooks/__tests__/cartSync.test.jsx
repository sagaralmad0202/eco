// Cart buttons under fast clicking: correct final quantity, one request per
// burst, one PATCH in flight per line, per-line rollback, one add per click
// burst. Real store, real useCart, real API client; mocked network.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { Provider } from "react-redux";
import { configureStore } from "@reduxjs/toolkit";
import axios from "axios";
import MockAdapter from "axios-mock-adapter";
import toast from "react-hot-toast";
import cartReducer, { fetchCart } from "../../redux/slices/cartSlice";
import { useCart } from "../useCart";
import { setTransport } from "../../services/http/dedupe";

vi.mock("react-hot-toast", () => {
  const fn = Object.assign(vi.fn(), { error: vi.fn(), success: vi.fn() });
  return { default: fn };
});

let mock;
let patches;
let posts;
let serverQty;
let failing; // line ids whose PATCH the server rejects

function line(id, quantity) {
  return {
    id,
    quantity,
    lineTotal: (499 * quantity).toFixed(2),
    unavailable: false,
    exceedsStock: false,
    variant: { id: `var-${id}`, title: "Indigo / M", price: "499.00", stock: 50, sku: "SKU" },
    product: { id: `prod-${id}`, name: "Linen shirt", slug: "linen-shirt", brand: "Eco", image: null },
  };
}
const cart = () => ({
  id: "cart-1",
  items: Object.entries(serverQty).map(([id, q]) => line(id, q)),
  totalQuantity: Object.values(serverQty).reduce((a, b) => a + b, 0),
  subtotal: "0.00",
});

async function setup(initial) {
  serverQty = { ...initial };
  const store = configureStore({ reducer: { cart: cartReducer } });
  await store.dispatch(fetchCart());
  const wrapper = ({ children }) => <Provider store={store}>{children}</Provider>;
  const { result } = renderHook(() => useCart(), { wrapper });
  const qty = (id) => store.getState().cart.items.find((i) => i.id === id)?.quantity;
  return { result, store, qty };
}

beforeEach(() => {
  Object.defineProperty(window.navigator, "onLine", { configurable: true, get: () => true });
  const host = axios.create();
  mock = new MockAdapter(host);
  setTransport(host.defaults.adapter);
  patches = [];
  posts = 0;
  failing = new Set();
  toast.error.mockClear();
  mock.onGet("/cart").reply(() => [200, { success: true, data: cart() }]);
  mock.onPatch(/\/cart\/items\/.+/).reply((config) => {
    const id = config.url.split("/").pop();
    const { quantity } = JSON.parse(config.data);
    patches.push({ id, quantity });
    if (failing.has(id)) return [409, { error: { message: "Only 2 left in stock" } }];
    // Slow server, so clicks can land while a request is in flight.
    return new Promise((resolve) =>
      setTimeout(() => {
        serverQty[id] = quantity;
        resolve([200, { success: true, data: cart() }]);
      }, 120),
    );
  });
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  cleanup();
  setTransport();
});

describe("quantity +/- under rapid clicks", () => {
  it("5 clicks in one frame → shows 6 at once, sends ONE request with 6", async () => {
    const { result, qty } = await setup({ a1: 1 });

    act(() => {
      for (let i = 0; i < 5; i += 1) result.current.changeQuantity("a1", +1);
    });

    expect(qty("a1")).toBe(6); // optimistic, immediate
    await waitFor(() => expect(patches).toHaveLength(1), { timeout: 1000 });
    expect(patches[0]).toEqual({ id: "a1", quantity: 6 });
    await waitFor(() => expect(serverQty.a1).toBe(6));
    expect(qty("a1")).toBe(6);
  });

  it("clicks during an in-flight request: one PATCH at a time, final value wins", async () => {
    const { result, qty } = await setup({ b1: 1 });

    act(() => {
      result.current.changeQuantity("b1", +1);
      result.current.changeQuantity("b1", +1);
    });
    await waitFor(() => expect(patches).toHaveLength(1)); // {b1: 3} in flight
    act(() => {
      result.current.changeQuantity("b1", +1);
      result.current.changeQuantity("b1", +1);
      result.current.changeQuantity("b1", -1);
    });
    expect(qty("b1")).toBe(4); // never flickers back to the in-flight 3

    await waitFor(() => expect(patches).toHaveLength(2), { timeout: 1500 });
    await waitFor(() => expect(serverQty.b1).toBe(4));
    expect(patches.map((p) => p.quantity)).toEqual([3, 4]);
    expect(qty("b1")).toBe(4);
  });

  it("failure rolls back THIS line to the server value and toasts once", async () => {
    const { result, qty } = await setup({ c1: 2, c2: 1 });
    failing.add("c1");

    act(() => {
      result.current.changeQuantity("c1", +1);
      result.current.changeQuantity("c1", +1);
    });
    expect(qty("c1")).toBe(4);

    await waitFor(() => expect(qty("c1")).toBe(2), { timeout: 1500 });
    expect(qty("c2")).toBe(1); // other line untouched
    expect(toast.error).toHaveBeenCalledTimes(1);
    expect(toast.error).toHaveBeenCalledWith("Only 2 left in stock", { id: "cart-qty-c1" });
  });
});

describe("add to cart", () => {
  it("double-click adds once; the second click is skipped", async () => {
    const { result } = await setup({});
    mock.onPost("/cart/items").reply(() => {
      posts += 1;
      return new Promise((r) => setTimeout(() => r([201, { success: true, data: cart() }]), 50));
    });

    let outcomes;
    await act(async () => {
      outcomes = await Promise.all([
        result.current.addToCart({ variantId: "var-x" }, 1),
        result.current.addToCart({ variantId: "var-x" }, 1),
      ]);
    });

    expect(posts).toBe(1);
    expect(outcomes[1]).toEqual({ ok: false, skipped: true });
  });
});

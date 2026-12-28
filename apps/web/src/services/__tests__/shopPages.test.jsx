// The shop and the cart, with the real pages, store and API client: what stands
// there while nothing is known yet, when nothing is found and when it fails.

import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Provider } from "react-redux";
import { Link, MemoryRouter } from "react-router-dom";
import axios from "axios";
import MockAdapter from "axios-mock-adapter";
import { setTransport } from "../http/dedupe";
import { setAccessToken } from "../api";
import { store } from "../../redux/store";
import { loginSuccess } from "../../redux/slices/authSlice";
import { fetchCart } from "../../redux/slices/cartSlice";
import Cart from "../../pages/Cart";
import SaleCollection from "../../pages/SaleCollection";

vi.mock("../../components/layout/Header", () => ({ default: () => null }));
vi.mock("../../components/layout/Footer", () => ({ default: () => null }));

let network;
beforeEach(() => {
  window.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  window.IntersectionObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  const host = axios.create();
  network = new MockAdapter(host);
  setTransport(host.defaults.adapter);
});
afterEach(() => {
  cleanup();
  setTransport();
  setAccessToken(null);
});

const open = (path, page) =>
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}>{page}</MemoryRouter>
    </Provider>,
  );

it("a search without results says so and leads back to all products", async () => {
  network.onGet("/products").reply(200, { success: true, items: [], pagination: { page: 1, limit: 24, total: 0, totalPages: 0 } });
  network.onGet("/products/facets").reply(200, { success: true, data: { colors: [], sizes: [], categories: [], price: null, total: 0 } });
  network.onGet("/products/categories").reply(200, { success: true, items: [] });
  open("/shop?search=zzzz", <SaleCollection />);

  expect(await screen.findByText("No styles match")).toBeTruthy();
  expect(screen.getByRole("link", { name: "Shop all" }).getAttribute("href")).toBe("/shop");
});

it("the cart is never called empty before it is known, and a failure can be tried again", async () => {
  let answer = [400, { success: false, message: "Not now" }];
  network.onGet("/cart").reply(() => new Promise((resolve) => setTimeout(() => resolve(answer), 30)));
  store.dispatch(loginSuccess({ user: { id: "u1", fullName: "Fatima Khan", email: "fatima@example.test" }, accessToken: "first" }));
  open("/cart", <Cart />);
  expect(screen.queryByText("Your cart is empty")).toBeNull();
  store.dispatch(fetchCart()); // as App.jsx does after signing in
  expect(screen.queryByText("Your cart is empty")).toBeNull();
  const again = await screen.findByRole("button", { name: /try again/i });
  expect(screen.queryByText("Your cart is empty")).toBeNull();

  answer = [200, { success: true, data: { id: "c1", items: [], subtotal: "0.00", itemCount: 0 } }];
  fireEvent.click(again);
  expect(await screen.findByText("Your cart is empty")).toBeTruthy();
});

it("the answer to an earlier filter never replaces the newer one, and is not waited for", async () => {
  const shirt = (name) => ({ id: name, slug: name, name, images: [], variants: [], price: 499 });
  const page = (name) => ({ success: true, items: [shirt(name)], pagination: { page: 1, limit: 24, total: 1, totalPages: 1 } });
  const signals = {};
  network.onGet("/products").reply(({ params, signal }) => {
    signals[params.sort] = signal;
    const slow = params.sort === "newest";
    return new Promise((resolve) => setTimeout(() => resolve([200, page(slow ? "Old answer" : "New answer")]), slow ? 150 : 10));
  });
  network.onGet("/products/facets").reply(200, { success: true, data: { colors: [], sizes: [], categories: [], price: null, total: 1 } });
  network.onGet("/products/categories").reply(200, { success: true, items: [] });
  open("/shop", <><Link to="/shop?sort=price_asc">Cheapest first</Link><SaleCollection /></>);
  await vi.waitFor(() => expect(signals.newest).toBeTruthy());

  fireEvent.click(screen.getByRole("link", { name: "Cheapest first" }));
  expect((await screen.findAllByText("New answer")).length).toBeGreaterThan(0);
  await new Promise((resolve) => setTimeout(resolve, 250));
  expect(screen.queryByText("Old answer")).toBeNull();
  expect(screen.getAllByText("New answer").length).toBeGreaterThan(0);
  expect(signals.newest.aborted).toBe(true);
});

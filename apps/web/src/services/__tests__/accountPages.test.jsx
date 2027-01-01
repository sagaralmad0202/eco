// The account pages, with the real pages, store and API client. Only the
// network is replaced: what is shown at once, and what happens when a change
// is refused.

import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import axios from "axios";
import MockAdapter from "axios-mock-adapter";
import { setTransport } from "../http/dedupe";
import { getAccessToken, setAccessToken } from "../api";
import { store } from "../../redux/store";
import { loginSuccess } from "../../redux/slices/authSlice";
import Account from "../../pages/Account";
import OrderDetail from "../../pages/OrderDetail";

const { toast } = vi.hoisted(() => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), custom: vi.fn(), dismiss: vi.fn() }),
}));
vi.mock("react-hot-toast", () => ({ default: toast, toast }));
vi.mock("../../components/layout/Header", () => ({ default: () => null }));
vi.mock("../../components/layout/Footer", () => ({ default: () => null }));

const address = (id, line1) => ({
  id, line1, fullName: "Fatima Khan", phone: "9876543210", city: "Chennai", state: "Tamil Nadu", postalCode: "600001", country: "IN",
});
const order = (n) => ({
  id: `order-${n}`, orderNumber: `ORD-${n}`, status: "SHIPPED", placedAt: "2026-12-20T10:00:00Z", total: "949.00", paymentStatus: "PAID",
  items: [{ id: `item-${n}`, productName: `Tunic ${n}`, quantity: 1, unitPrice: "949.00", lineTotal: "949.00", variantId: `v${n}` }],
});

let network;
const later = (status, data) => () => new Promise((resolve) => setTimeout(() => resolve([status, data]), 40));

beforeEach(() => {
  window.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  window.IntersectionObserver ??= class { observe() {} unobserve() {} disconnect() {} };
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const host = axios.create();
  network = new MockAdapter(host);
  setTransport(host.defaults.adapter);
  network.onGet("/users/me/profile").reply(200, { success: true, data: { user: { id: "u1", fullName: "Fatima Khan", email: "fatima@example.test" } } });
  store.dispatch(loginSuccess({ user: { id: "u1", fullName: "Fatima Khan", email: "fatima@example.test" }, accessToken: "first" }));
  vi.clearAllMocks();
});

afterEach(() => {
  cleanup();
  setTransport();
  setAccessToken(null);
});

const open = (path, page) =>
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/orders/:orderId" element={<OrderDetail />} />
          <Route path="*" element={page} />
        </Routes>
      </MemoryRouter>
    </Provider>,
  );

it("a deleted address is gone at once, and back in its place when the server refuses", async () => {
  network.onGet("/addresses").reply(200, { success: true, data: [address("a", "1 MG Road"), address("b", "2 Lake View")] });
  network.onDelete("/addresses/a").reply(later(409, { success: false, message: "Used by an open order" }));
  open("/account-billing", <Account initialTab="Billing" />);
  fireEvent.click(await screen.findByRole("button", { name: /Delete the address of Fatima Khan, 1 MG Road/ }));

  expect(screen.queryByText(/1 MG Road/)).toBeNull();
  expect(screen.getByText(/2 Lake View/)).toBeTruthy();

  await waitFor(() => expect(toast.error).toHaveBeenCalledWith("Used by an open order"));
  const lines = screen.getAllByRole("button", { name: /Delete the address/ }).map((button) => button.getAttribute("aria-label"));
  expect(lines[0]).toContain("1 MG Road");
  expect(lines[1]).toContain("2 Lake View");
});

it("addresses that could not be loaded are not shown as 'none saved'", async () => {
  network.onGet("/addresses").replyOnce(400).onGet("/addresses").reply(200, { success: true, data: [address("a", "1 MG Road")] });
  open("/account-billing", <Account initialTab="Billing" />);
  const retry = await screen.findByRole("button", { name: "Try again" });
  expect(screen.queryByText(/No shipping addresses/i)).toBeNull();
  fireEvent.click(retry);
  expect(await screen.findByText(/1 MG Road/)).toBeTruthy();
});

it("the password form checks the rules first, then changes the password and keeps this browser signed in", async () => {
  const sent = [];
  network.onPost("/auth/change-password").reply((config) => {
    sent.push(JSON.parse(config.data));
    return sent.length === 1
      ? [401, { success: false, error: { code: "WRONG_PASSWORD", message: "Your current password is incorrect" } }]
      : [200, { success: true, data: { accessToken: "second" } }];
  });
  open("/account-password", <Account initialTab="Change password" />);
  const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
  const submit = () => fireEvent.click(screen.getByRole("button", { name: "Update password" }));

  type("Current password", "old-password-1");
  type("New password", "short");
  submit();
  expect(screen.getByText("Use at least 8 characters with a letter and a number.")).toBeTruthy();
  expect(sent).toHaveLength(0);

  type("New password", "new-password-2");
  type("Confirm password", "new-password-2");
  submit();
  expect(await screen.findByText("Your current password is incorrect.")).toBeTruthy();
  // Neither sent twice nor taken for an ended session.
  expect(network.history.post.map(({ url }) => url)).toEqual(["/auth/change-password"]);
  // Checking a password takes several seconds on a small server.
  expect(network.history.post[0]._timeoutMs).toBe(30_000);

  submit();
  await waitFor(() => expect(toast.success).toHaveBeenCalled());
  expect(sent.at(-1)).toEqual({ currentPassword: "old-password-1", newPassword: "new-password-2" });
  expect(getAccessToken()).toBe("second");
  expect(screen.getByLabelText("New password").value).toBe("");
});

it("the order history comes a page at a time and never shows an order twice", async () => {
  const pages = { 1: [order(3), order(2)], 2: [order(2), order(1)] };
  network.onGet("/orders/history").reply(({ params }) => [200, { success: true, items: pages[params.page], pagination: { page: params.page, hasNext: params.page === 1 } }]);
  open("/orders", <Account initialTab="Orders history" />);
  expect(screen.getByText("Loading your orders")).toBeTruthy();
  fireEvent.click(await screen.findByRole("button", { name: "Show older orders" }));
  expect(await screen.findByText("Tunic 1")).toBeTruthy();
  expect(screen.getAllByText("Tunic 2")).toHaveLength(1);
  expect(screen.queryByRole("button", { name: "Show older orders" })).toBeNull();
});

it("someone without orders is shown the way to the shop", async () => {
  network.onGet("/orders/history").reply(200, { success: true, items: [], pagination: { page: 1, hasNext: false } });
  open("/orders", <Account initialTab="Orders history" />);
  expect((await screen.findByRole("link", { name: "Go to the shop" })).getAttribute("href")).toBe("/shop");
});

it("an order that failed to load can be tried again, and says what went wrong", async () => {
  network.onGet("/orders/order-7").replyOnce(404, { success: false, message: "Order not found" });
  open("/orders/order-7", null);
  expect(await screen.findByRole("heading", { name: "Not found" })).toBeTruthy();
  cleanup();

  network.onGet("/orders/order-8").networkErrorOnce();
  network.onGet("/orders/order-8").reply(200, { success: true, data: order(8) });
  open("/orders/order-8", null);
  expect(await screen.findByText("Tunic 8", {}, { timeout: 4000 })).toBeTruthy();
});

it("an order says what the tax inside its total is on, and an older one shows the tax that was added", async () => {
  const amounts = { subtotal: "944.00", discount: "0.00", shippingFee: "5.00" };
  const included = { ...amounts, tax: "0.00", includedTax: "45.19", total: "949.00" };
  const taxes = [{ on: "Tunic 1", percent: 5, amount: "44.95" }, { on: "delivery", percent: 5, amount: "0.24" }];
  network.onGet("/orders/new").reply(200, { data: { ...order(1), ...included, taxes } });
  network.onGet("/orders/unknown").reply(200, { data: { ...order(1), ...included, taxes: [] } });
  network.onGet("/orders/old").reply(200, { data: { ...order(2), ...amounts, tax: "169.92", includedTax: "0.00", taxes: [], total: "1118.92" } });
  const group = async (label) => (await screen.findByText(label)).closest("details").textContent;

  open("/orders/new", null);
  expect(await group("Inclusive of all taxes")).toBe("Inclusive of all taxes₹45.19GST 5% on Tunic 1₹44.95GST 5% on delivery₹0.24");
  expect(await group("Total fees")).toBe("Total fees₹5.00Delivery fee₹5.00");
  cleanup();

  open("/orders/unknown", null);
  expect(await group("Inclusive of all taxes")).toBe("Inclusive of all taxes₹45.19GST₹45.19");
  cleanup();

  open("/orders/old", null);
  expect(await group("Total fees and taxes")).toBe("Total fees and taxes₹174.92Delivery fee₹5.00Tax₹169.92");
  expect(screen.queryByText("Inclusive of all taxes")).toBeNull();
});

it("a saved product shows its saving, and 'Add to bag' lets the shopper choose a size first", async () => {
  const added = [];
  // As the server answers: a saved product comes without its sizes.
  const saved = { id: "p1", slug: "tunic", name: "Mustard Tunic", image: null, priceFrom: "949.00", compareAtPrice: "1899.00", inStock: true };
  const variant = { id: "variant-1", sku: "T-1", title: "Black / XS", colorName: "Black", size: "XS", price: "949.00", stock: 5, inStock: true, isActive: true };
  network.onGet("/wishlist").reply(200, { success: true, data: [{ addedAt: "2026-12-25", product: saved }] });
  network.onGet("/products/p1").reply(200, { success: true, data: { ...saved, variants: [variant], images: [], options: { colors: [{ name: "Black" }], sizes: [{ options: ["XS"] }] } } });
  network.onPost("/cart/items").reply((config) => {
    added.push(JSON.parse(config.data));
    return [200, { success: true, data: { items: [] } }];
  });
  open("/account-wishlists", <Account initialTab="Wishlists" />);
  const card = (await screen.findByText("Mustard Tunic")).closest(".product-card");
  expect(card.textContent).toMatch(/50%.*1,899.*949/);
  fireEvent.click(within(card).getByRole("button", { name: /add to bag/i }));

  const panel = await screen.findByRole("dialog");
  expect(added).toEqual([]);
  fireEvent.click(await within(panel).findByRole("button", { name: "XS" }));
  fireEvent.click(within(panel).getByRole("button", { name: "Add to cart" }));
  await waitFor(() => expect(added).toEqual([{ variantId: "variant-1", quantity: 1 }]));
});

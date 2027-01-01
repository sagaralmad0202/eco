// The checkout page with its real store and API client, and a small shop behind
// it: what a customer does there, up to what is really ordered and charged.

import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { Provider } from "react-redux";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import axios from "axios";
import MockAdapter from "axios-mock-adapter";
import toast from "react-hot-toast";
import { setTransport } from "../http/dedupe";
import { setAccessToken } from "../api";
import { store } from "../../redux/store";
import { loginSuccess } from "../../redux/slices/authSlice";
import { fetchCart } from "../../redux/slices/cartSlice";
import Checkout from "../../pages/Checkout";

vi.mock("../../components/layout/Header", () => ({ default: () => null }));

const home = {
  id: "a-1",
  fullName: "Fatima Khan",
  phone: "9876543210",
  line1: "12 MG Road",
  line2: null,
  city: "Bengaluru",
  state: "Karnataka",
  postalCode: "560001",
  country: "IN",
  isDefault: true,
};
const office = { ...home, id: "a-2", line1: "Flat 4, Lake View", city: "Mysuru", postalCode: "570001", isDefault: false };

let network;
let shop;
let payments; // every payment window that was opened

/** The server, as far as this page knows it. One shirt costs 100, its GST included. */
function openShop({ addresses = [home, office], quantity = 1, stock = 9, mrp = null, addsTax = false } = {}) {
  shop = { addresses: structuredClone(addresses), orders: [], quantity, paidAfterClosing: false };
  const json = ({ data }) => JSON.parse(data);
  const orderIn = ({ url }) => shop.orders.find(({ id }) => id === url.split("/")[2]);
  const price = (code) => {
    const subtotal = 100 * shop.quantity;
    const discount = code ? subtotal / 10 : 0;
    const total = subtotal - discount + 5;
    // The way it was before January 2027.
    const tax = (subtotal - discount) * 0.18;
    const amounts = addsTax
      ? { subtotal, discount, shippingFee: 5, tax, total: total + tax }
      : { subtotal, discount, shippingFee: 5, includedTax: (total * 5) / 105, total };
    const taxes = [
      { on: "Linen shirt", percent: 5, amount: (((subtotal - discount) * 5) / 105).toFixed(2) },
      { on: "delivery", percent: 5, amount: "0.24" },
    ];
    return {
      ...Object.fromEntries(Object.entries(amounts).map(([name, amount]) => [name, amount.toFixed(2)])),
      ...(!addsTax && { taxes }),
    };
  };

  network.onGet("/cart").reply(() => [200, { data: {
    id: "c1",
    items: shop.quantity === 0 ? [] : [{
      id: "line-1",
      quantity: shop.quantity,
      lineTotal: (100 * shop.quantity).toFixed(2),
      exceedsStock: shop.quantity > stock,
      variant: { id: "v1", title: "Blue / M", price: "100.00", compareAtPrice: mrp, stock },
      product: { id: "p1", name: "Linen shirt", slug: "linen-shirt", image: null },
    }],
    totalQuantity: shop.quantity,
    ...price(),
  } }]);
  network.onGet("/addresses").reply(() => [200, { data: shop.addresses }]);
  network.onPost("/addresses").reply((request) => {
    const address = { ...json(request), id: `a-${shop.addresses.length + 1}` };
    shop.addresses.push(address);
    return [201, { data: address }];
  });
  network.onPatch(/^\/addresses\//).reply((request) => {
    const address = shop.addresses.find(({ id }) => request.url.endsWith(id));
    return [200, { data: Object.assign(address, json(request)) }];
  });
  network.onGet("/users/me/profile").reply(200, { data: { user: { phone: null } } });
  network.onGet("/users/me/privacy").reply(200, { data: { marketing: { granted: false } } });
  network.onPost("/orders/quote").reply((request) => {
    const { couponCode } = json(request);
    return couponCode === "WELCOME10"
      ? [200, { data: { couponCode, ...price(couponCode) } }]
      : [400, { message: "Coupon is invalid or inactive" }];
  });
  network.onPost("/orders").reply((request) => {
    const { addressId, couponCode = null } = json(request);
    const { line1, city } = shop.addresses.find(({ id }) => id === addressId);
    const id = `o-${shop.orders.length + 1}`;
    const order = { id, orderNumber: id, status: "PENDING", paymentStatus: "PENDING", line1, city, couponCode, ...price(couponCode) };
    shop.orders.push(order);
    return [201, { data: order }];
  });
  network.onGet(/^\/orders\/o-/).reply((request) => [200, { data: orderIn(request) }]);
  network.onPost(/^\/orders\/o-.*\/cancel$/).reply((request) => {
    const order = orderIn(request);
    if (shop.paidAfterClosing) Object.assign(order, { status: "CONFIRMED", paymentStatus: "PAID" });
    if (order.status !== "PENDING") return [409, { message: "Too late" }];
    order.status = "CANCELLED";
    return [200, { data: order }];
  });
  network.onPost("/payments/razorpay/create-order").reply((request) => {
    const order = shop.orders.find(({ id }) => id === json(request).orderId);
    return [201, { data: { razorpayOrderId: `order_${order.id}`, orderNumber: order.id, amount: Math.round(order.total * 100), currency: "INR", keyId: "k" } }];
  });
  network.onPost("/payments/razorpay/verify").reply((request) => {
    Object.assign(shop.orders.find(({ id }) => id === json(request).orderId), { status: "CONFIRMED", paymentStatus: "PAID" });
    shop.quantity = 0;
    return [200, { data: { confirmed: true } }];
  });
}

beforeEach(() => {
  sessionStorage.clear();
  window.matchMedia ??= () => ({ matches: false, addEventListener() {}, removeEventListener() {} });
  window.ResizeObserver ??= class { observe() {} disconnect() {} };
  Element.prototype.scrollIntoView ??= () => {};
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const host = axios.create();
  network = new MockAdapter(host);
  setTransport(host.defaults.adapter);
  payments = [];
  window.Razorpay = class {
    constructor(options) {
      this.options = options;
      payments.push(this);
    }
    on() {}
    open() {}
    close = () => act(() => this.options.modal.ondismiss());
    pay = () => act(() => this.options.handler({ razorpay_payment_id: "pay_1", razorpay_order_id: this.options.order_id, razorpay_signature: "s" }));
  };
});
afterEach(() => {
  cleanup();
  toast.remove();
  setTransport();
  setAccessToken(null);
  delete window.Razorpay;
});

async function openCheckout(options) {
  openShop(options);
  store.dispatch(loginSuccess({ user: { id: "u1", fullName: "Fatima Khan", email: "fatima@example.test" }, accessToken: "t" }));
  await act(() => store.dispatch(fetchCart()));
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={["/checkout"]}>
        <Routes>
          <Route path="/checkout" element={<Checkout />} />
          <Route path="/orders" element={<h1>Order history</h1>} />
        </Routes>
      </MemoryRouter>
    </Provider>,
  );
  await waitFor(() => expect(document.getElementById("ContactInfo") ?? screen.queryByText("Your cart is empty")).toBeTruthy());
}

const button = (name, place = document.body) => within(place).getByRole("button", { name });
const card = (id) => document.getElementById(id);
/** A row of the price box: its label and its amount. */
const row = (label) => screen.getByText(label).closest("div, summary").textContent;
const type = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
/** The card that is open is the one without a "Change" button. */
const openCard = () =>
  ["contact information", "shipping address", "payment method"].filter((name) => !screen.queryByRole("button", { name: `Change ${name}` }));
/** The Pay button of the order summary. The payment card has one too. */
const pay = () => fireEvent.click(screen.getAllByRole("button", { name: /pay with razorpay|retry payment/i }).at(-1));
const windowOpens = (times) => waitFor(() => expect(payments).toHaveLength(times));
const orders = () => shop.orders.map(({ status, city }) => `${status} ${city}`);

it("the order goes to the address that is chosen when paying, also after the payment window was closed", async () => {
  await openCheckout();
  pay();
  await windowOpens(1);
  payments[0].close();
  expect(screen.getByRole("alert").textContent).toMatch(/payment was cancelled/i);

  fireEvent.click(screen.getByRole("radio", { name: /Lake View/ }));
  expect(screen.queryByRole("alert")).toBeNull();
  pay();
  await windowOpens(2);

  expect(orders()).toEqual(["CANCELLED Bengaluru", "PENDING Mysuru"]);
  expect(payments[1].options.order_id).toBe("order_o-2");
});

it("trying again without a change pays the same order", async () => {
  await openCheckout();
  pay();
  await windowOpens(1);
  payments[0].close();
  pay();
  await windowOpens(2);
  await payments[1].pay();

  expect(await screen.findByText("Order history")).toBeTruthy();
  expect(orders()).toEqual(["CONFIRMED Bengaluru"]);
});

it("a payment that went through after the window was closed is never asked for twice", async () => {
  await openCheckout();
  pay();
  await windowOpens(1);
  payments[0].close();
  shop.paidAfterClosing = true;

  fireEvent.click(screen.getByRole("radio", { name: /Lake View/ }));
  pay();

  expect(await screen.findByText("Order history")).toBeTruthy();
  expect(orders()).toEqual(["CONFIRMED Bengaluru"]);
  expect(payments).toHaveLength(1);
});

it("Apply shows what the server says, and the total is what will be charged", async () => {
  await openCheckout();
  const total = () => row("Total amount");
  expect(total()).toContain("₹105.00");

  type("Discount code", "nope");
  fireEvent.click(button("Apply"));
  expect(await screen.findByText("Coupon is invalid or inactive")).toBeTruthy();
  expect(total()).toContain("₹105.00");

  type("Discount code", "welcome10");
  fireEvent.click(button("Apply"));
  expect(await screen.findByText("Code applied. You save ₹10.00.")).toBeTruthy();
  expect(total()).toContain("₹95.00");

  pay();
  await windowOpens(1);
  expect(payments[0].options.amount).toBe(9500);
  expect(shop.orders[0].couponCode).toBe("WELCOME10");
});

it("the price box goes from the listing price to the total, and names every tax in it", async () => {
  await openCheckout({ quantity: 2, mrp: "150.00" });
  type("Discount code", "welcome10");
  fireEvent.click(button("Apply"));
  await screen.findByText("Code applied. You save ₹20.00.");

  expect([
    row("Listing price"),
    row("Special price"),
    row("Total fees"),
    row("Delivery fee"),
    row("Other discount"),
    row("Offer applied (WELCOME10)"),
    row("Total amount"),
  ]).toEqual([
    "Listing price₹300.00",
    "Special price₹200.00",
    "Total fees₹5.00",
    "Delivery fee₹5.00",
    "Other discount−₹20.00",
    "Offer applied (WELCOME10)−₹20.00",
    "Total amount₹185.00",
  ]);
  // Inside the total, not added to it.
  expect([row("Inclusive of all taxes"), row("GST 5% on Linen shirt"), row("GST 5% on delivery")]).toEqual([
    "Inclusive of all taxes₹8.81",
    "GST 5% on Linen shirt₹8.57",
    "GST 5% on delivery₹0.24",
  ]);

  fireEvent.click(button("Taxes"));
  expect(screen.getByRole("dialog").textContent).toContain("Nothing is added at checkout.");
});

it("a bag without a reduced price shows one price, and an order waiting for its payment the same box", async () => {
  await openCheckout();
  const rows = () => ["Price", "Total fees", "Total amount", "GST 5% on Linen shirt"].map(row);
  const before = rows();
  expect(before[0]).toBe("Price₹100.00");
  expect(screen.queryByText("Listing price")).toBeNull();

  pay();
  await windowOpens(1);
  expect(rows()).toEqual(before);
});

it("tax that an older server adds stays in the sum, so it always adds up", async () => {
  await openCheckout({ addsTax: true });
  expect([row("Price"), row("Total fees and taxes"), row("Tax"), row("Total amount")]).toEqual([
    "Price₹100.00",
    "Total fees and taxes₹23.00",
    "Tax₹18.00",
    "Total amount₹123.00",
  ]);
  expect(screen.queryByText("Inclusive of all taxes")).toBeNull();
});

it("a new customer goes from card to card, and a card is done when it is filled in", async () => {
  await openCheckout({ addresses: [] });
  const done = () => screen.queryAllByRole("img", { name: "Done" }).length;
  expect(openCard()).toEqual(["contact information"]);
  expect(done()).toBe(0);

  fireEvent.click(button("Next to shipping address"));
  expect(screen.getByText("Enter a valid 10-digit Indian mobile number.")).toBeTruthy();
  type("Your phone number", "+91 98765 43210");
  fireEvent.click(button("Next to shipping address"));
  expect(openCard()).toEqual(["shipping address"]);
  expect(done()).toBe(1);

  fireEvent.click(button("Next to payment method"));
  expect(screen.getByText("Enter the city.")).toBeTruthy();
  type("Address", "22 Residency Road");
  type("City", "Bengaluru");
  type("State/Province", "Karnataka");
  type("Postal code", "560025");
  fireEvent.click(button("Next to payment method"));

  await waitFor(() => expect(openCard()).toEqual(["payment method"]));
  expect(done()).toBe(3);
  expect(shop.addresses).toMatchObject([{ fullName: "Fatima Khan", phone: "9876543210", line1: "22 Residency Road" }]);
});

it("an edited address is changed, not saved a second time, and Cancel puts it back", async () => {
  await openCheckout();
  const edit = () => {
    fireEvent.click(button("Edit this address"));
    type("Address", "14 MG Road");
  };
  edit();
  fireEvent.click(button("Cancel", card("ShippingAddress")));
  expect(openCard()).toEqual(["payment method"]);
  expect(card("ShippingAddress").textContent).toContain("12 MG Road, Bengaluru");
  expect(shop.addresses[0].line1).toBe("12 MG Road");

  fireEvent.click(button("Change shipping address"));
  edit();
  fireEvent.click(button("Next to payment method"));
  await waitFor(() => expect(openCard()).toEqual(["payment method"]));
  expect(shop.addresses.map(({ line1 }) => line1)).toEqual(["14 MG Road", "Flat 4, Lake View"]);
});

it("an item with too little stock is named before anything is ordered", async () => {
  await openCheckout({ quantity: 3, stock: 2 });
  pay();

  expect(screen.getByRole("alert").textContent).toMatch(/need a change before you can pay/);
  expect(document.getElementById("bag-line-line-1").textContent).toContain("Only 2 left");
  expect(button("Increase the quantity of Linen shirt").disabled).toBe(true);
  expect(shop.orders).toHaveLength(0);
});

it("an empty bag shows no form", async () => {
  await openCheckout({ quantity: 0 });
  expect(screen.getByText("Your cart is empty")).toBeTruthy();
  expect(screen.queryByLabelText("Address")).toBeNull();
  expect(screen.queryByRole("button", { name: /pay/i })).toBeNull();
});

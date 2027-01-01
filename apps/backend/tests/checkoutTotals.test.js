// What a customer pays, and how much of it is GST. Every price is inclusive of
// all taxes, so nothing is ever added to it. Delivery is ₹5 here.

const { calculateTotals, serialiseTaxes } = require("../src/utils/checkoutTotals");
const env = require("../src/config/env");
const { toDecimal, toMoneyString } = require("../src/utils/money");

const item = (price, { quantity = 1, category = "women-dresses", name = "Dress" } = {}) => ({
  quantity,
  variant: { price: toDecimal(price), product: { name, category: category && { slug: category } } },
});
function totals(items, discount) {
  const { taxes, ...amounts } = calculateTotals(items, discount && toDecimal(discount));
  return {
    ...Object.fromEntries(Object.entries(amounts).map(([name, amount]) => [name, toMoneyString(amount)])),
    taxes: serialiseTaxes(taxes).map(({ on, percent, amount }) => `${percent}% on ${on}: ${amount}`),
  };
}

test("the prices, plus delivery, are the total: the tax is inside it, line by line", () => {
  expect(totals([item("2799.00", { quantity: 2, name: "Tracksuit" })])).toEqual({
    subtotal: "5598.00",
    shippingFee: "5.00",
    total: "5603.00",
    tax: "854.69",
    taxes: ["18% on Tracksuit: 853.93", "18% on delivery: 0.76"], // 5598 and 5, × 18 / 118
  });
});

test.each([
  ["clothes up to ₹2,500 without their tax", "2625.00", "women-dresses", "125.24", 5],
  ["clothes above that", "2625.01", "women-dresses", "401.19", 18],
  ["clothes where neither rate fits exactly", "2949.00", "men-jackets", "450.61", 18],
  ["a bag at any price", "899.00", "accessories-handbags", "137.90", 18],
  ["sunglasses", "899.00", "accessories-sunglasses", "137.90", 18],
  ["a product without a category", "899.00", null, "43.05", 5],
])("%s: %s in %s contains %s, %i%%", (_, price, category, tax) => {
  expect(totals([item(price, { category })]).tax).toBe(tax);
});

test("the rate goes by the price of one piece, not by the order", () => {
  expect(totals([item("1000.00", { quantity: 3 })])).toMatchObject({ total: "3005.00", tax: "143.10" });
});

test("the rate goes by what is paid, so a discount can bring a piece down to 5%", () => {
  expect(totals([item("2999.00")])).toMatchObject({ total: "3004.00", tax: "458.23" });
  expect(totals([item("2999.00")], "600.00")).toMatchObject({ total: "2404.00", tax: "114.48" });
});

test("in a mixed order, each item has its own rate and its share of the discount and the delivery", () => {
  const mixed = [item("1000.00"), item("1000.00", { category: "accessories-bags", name: "Tote" })];
  expect(totals(mixed, "200.00")).toEqual({
    subtotal: "2000.00",
    shippingFee: "5.00",
    total: "1805.00",
    tax: "180.65",
    // ₹900 each, and half of the ₹5 at either rate.
    taxes: ["5% on Dress: 42.86", "18% on Tote: 137.29", "null% on delivery: 0.50"],
  });
});

test("two sizes of a product are one line, unless their rates differ", () => {
  expect(totals([item("1000.00"), item("1000.00", { quantity: 2 }), item("3000.00")]).taxes).toEqual([
    "5% on Dress: 142.86",
    "18% on Dress: 457.63",
    "null% on delivery: 0.50",
  ]);
});

test("delivery is free from the set amount after the discount, and an order for nothing costs nothing", () => {
  env.FREE_SHIPPING_ABOVE = "999";
  expect(totals([item("999.00")])).toMatchObject({ shippingFee: "0.00", total: "999.00", taxes: ["5% on Dress: 47.57"] });
  expect(totals([item("999.00")], "1.00")).toMatchObject({ shippingFee: "5.00", total: "1003.00" });
  delete env.FREE_SHIPPING_ABOVE;

  expect(totals([item("100.00")], "100.00")).toEqual({ subtotal: "100.00", shippingFee: "0.00", total: "0.00", tax: "0.00", taxes: [] });
  expect(totals([])).toMatchObject({ total: "0.00", tax: "0.00", taxes: [] });
});

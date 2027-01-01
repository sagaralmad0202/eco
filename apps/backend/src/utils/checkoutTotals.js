const env = require("../config/env");
const { ZERO, multiply, round, sum, toDecimal, toMoneyString } = require("./money");

// Every price in the shop already contains its GST. The rates, in force since
// 22 September 2025: clothes 5% up to ₹2,500 a piece and 18% above it, bags and
// glasses 18%.
//
// The ₹2,500 is meant without GST, which makes it ₹2,625 with the 5%. No rule
// says which rate is right from there up to ₹2,950, where a price less 18% is
// below ₹2,500 again. The higher one is used, so never too little is set aside.
const CLOTHES_AT_5_PERCENT_UP_TO = toDecimal("2625");

/** The GST rate inside the price paid for one piece of this product. */
function gstPercent(paidForOne, product) {
  const isClothing = !product.category?.slug.startsWith("accessories");
  return isClothing && paidForOne.lessThanOrEqualTo(CLOTHES_AT_5_PERCENT_UP_TO) ? 5 : 18;
}

/**
 * The GST inside what is paid for these items: a line for each product and one
 * for the delivery charge, each rounded like on an invoice.
 *
 * The discount and the delivery charge are shared out over the items by price:
 * the discount can bring a piece down to the lower rate, and delivery is taxed
 * like the goods. With both rates in one order, its line has no rate (null).
 */
function listTaxes(items, { subtotal, discount, shippingFee }) {
  const goods = toDecimal(subtotal).sub(discount);
  if (items.length === 0 || goods.lessThanOrEqualTo(ZERO)) return [];

  const lines = items.map(({ variant, quantity }) => {
    const percent = gstPercent(round(multiply(variant.price, goods).div(subtotal)), variant.product);
    // The GST inside this item's share of an amount that is paid for all of them.
    const gstOn = (amount) =>
      multiply(variant.price, quantity).mul(amount).div(subtotal).mul(percent).div(100 + percent);
    return { on: variant.product.name, percent, amount: gstOn(goods), delivery: gstOn(shippingFee) };
  });

  const taxes = [];
  for (const { on, percent, amount } of lines) {
    // Two sizes of one product are one line.
    const same = taxes.find((tax) => tax.on === on && tax.percent === percent);
    if (same) same.amount = same.amount.add(amount);
    else taxes.push({ on, percent, amount });
  }
  if (toDecimal(shippingFee).greaterThan(ZERO)) {
    const [{ percent }] = lines;
    taxes.push({
      on: "delivery",
      percent: lines.every((line) => line.percent === percent) ? percent : null,
      amount: sum(lines.map(({ delivery }) => delivery)),
    });
  }
  return taxes.map((tax) => ({ ...tax, amount: round(tax.amount) }));
}

/** The lines the way the API sends them. */
const serialiseTaxes = (taxes) => taxes.map((tax) => ({ ...tax, amount: toMoneyString(tax.amount) }));

/**
 * What these cart items cost, for the cart and the order alike, so the order
 * never costs anything else than the cart showed.
 *
 * `taxes` lists the GST inside `total` and `tax` is its sum: neither is added to
 * the total.
 */
function calculateTotals(items, discount = ZERO) {
  const subtotal = round(sum(items.map(({ variant, quantity }) => multiply(variant.price, quantity))));
  const goods = round(subtotal.sub(discount));

  if (goods.lessThanOrEqualTo(ZERO)) {
    return { subtotal, shippingFee: ZERO, taxes: [], tax: ZERO, total: ZERO };
  }

  const shippingIsFree =
    env.FREE_SHIPPING_ABOVE != null &&
    goods.greaterThanOrEqualTo(toDecimal(env.FREE_SHIPPING_ABOVE));
  const shippingFee = shippingIsFree
    ? ZERO
    : round(toDecimal(env.SHIPPING_FLAT_FEE));
  const taxes = listTaxes(items, { subtotal, discount, shippingFee });

  return {
    subtotal,
    shippingFee,
    taxes,
    tax: sum(taxes.map(({ amount }) => amount)),
    total: round(goods.add(shippingFee)),
  };
}

module.exports = { calculateTotals, listTaxes, serialiseTaxes };

// A small made-up shop, so the assistant can be tried without sending real
// numbers to Google. Same functions and answers as liveShop.js, in short.
const { NEXT_STATUSES } = require("../orders.service");
const { LOW_STOCK } = require("../stock.service");
const { addDays, storeDate } = require("../../../utils/storeTime");

const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const has = (q, ...texts) => !q || texts.some((text) => text.toLowerCase().includes(q.toLowerCase()));
const page = (items, limit) => ({
  items: items.slice(0, limit),
  pagination: { page: 1, limit, total: items.length },
});

// [number, status, total, days ago, name, state, product, paid]
const ORDERS = [
  ["SAMPLE-1006", "CONFIRMED", "4299.00", 0, "Asha Rao", "Karnataka", "Linen Co-ord Set", "PAID"],
  ["SAMPLE-1005", "CONFIRMED", "1899.00", 1, "Kabir Shah", "Maharashtra", "Cotton Shirt", "PAID"],
  ["SAMPLE-1004", "PACKED", "2499.00", 2, "Meera Iyer", "Kerala", "Silk Midi Dress", "PAID"],
  ["SAMPLE-1003", "SHIPPED", "7998.00", 4, "Rohan Das", "Karnataka", "Single-Breasted Blazer", "PAID"],
  ["SAMPLE-1002", "CANCELLED", "999.00", 6, "Tara Nair", "Kerala", "Boxy Crop Top", "PAID"],
  ["SAMPLE-1001", "DELIVERED", "3598.00", 12, "Dev Patel", "Gujarat", "Cotton Shirt", "PAID"],
].map(([orderNumber, status, total, ago, shippingName, shippingState, productName, paymentStatus], i) => ({
  id: id(i + 1),
  orderNumber,
  status,
  total,
  placedAt: new Date(Date.now() - ago * 86_400_000),
  shippingName,
  shippingState,
  items: [{ productName, quantity: 1, size: "M" }],
  paymentStatus,
  nextStatuses: NEXT_STATUSES[status],
  delivery: null,
}));

// [sku, product, colour, size, stock, price]
const STOCK = [
  ["SAMPLE-CROP-XL", "Boxy Crop Top", "Terracotta", "XL", 0, "999.00"],
  ["SAMPLE-DRESS-L", "Silk Midi Dress", "Emerald", "L", 0, "2499.00"],
  ["SAMPLE-SHIRT-S", "Cotton Shirt", "Sky Blue", "S", 3, "1899.00"],
  ["SAMPLE-SHIRT-M", "Cotton Shirt", "Sky Blue", "M", 24, "1899.00"],
  ["SAMPLE-BLAZER-M", "Single-Breasted Blazer", "Navy", "M", 12, "7998.00"],
].map(([sku, name, colorName, size, stock, price], i) => ({
  id: id(i + 101),
  sku,
  size,
  colorName,
  price,
  stock,
  level: stock <= 0 ? "out" : stock <= LOW_STOCK ? "low" : "ok",
  product: { id: id(name.length + 200), name },
}));

const products = () =>
  [...new Set(STOCK.map((v) => v.product.name))].map((name) => {
    const sizes = STOCK.filter((v) => v.product.name === name);
    return {
      id: sizes[0].product.id,
      name,
      category: { name: "Clothing" },
      isActive: true,
      priceFrom: sizes[0].price,
      stock: sizes.reduce((n, v) => n + v.stock, 0),
    };
  });

const sum = (orders) => orders.reduce((n, o) => n + Number(o.total), 0).toFixed(2);

module.exports = {
  getTodo: async () => ({ toPack: 2, toShip: 1, refunds: 1, messages: 3, outOfStock: 2, lowStock: 1 }),

  async getReport({ from, to }) {
    const days = Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;
    const between = (first, last) =>
      ORDERS.filter((o) => {
        const day = storeDate(o.placedAt);
        return o.status !== "CANCELLED" && day >= first && day <= last;
      });
    const now = between(from, to);
    const before = between(addDays(from, -days), addDays(from, -1));
    const group = (key, name) =>
      [...new Set(now.map(key))].map((value) => {
        const own = now.filter((o) => key(o) === value);
        return { [name]: value, units: own.length, orders: own.length, revenue: sum(own) };
      });
    return {
      from,
      to,
      unit: "day",
      totals: { orders: now.length, revenue: sum(now), discount: "0.00", tax: "0.00" },
      previous: { orders: before.length, revenue: sum(before) },
      series: now.map((o) => ({ period: storeDate(o.placedAt), orders: 1, revenue: o.total })),
      products: group((o) => o.items[0].productName, "name"),
      states: group((o) => o.shippingState, "state"),
      categories: [{ category: "Clothing", units: now.length, revenue: sum(now) }],
    };
  },

  async listOrders({ q, status, from, to, sort, limit }) {
    const found = ORDERS.filter((o) => {
      const day = storeDate(o.placedAt);
      return (
        has(q, o.orderNumber, o.shippingName, o.items[0].productName) &&
        (!status?.length || status.includes(o.status)) &&
        (!from || day >= from) &&
        (!to || day <= to)
      );
    });
    if (sort === "oldest") found.reverse();
    if (sort === "total_desc") found.sort((a, b) => b.total - a.total);
    if (sort === "total_asc") found.sort((a, b) => a.total - b.total);
    return page(found, limit);
  },
  getOrder: async (orderId) => ORDERS.find((o) => o.id === orderId) ?? null,

  listProducts: async ({ q, limit }) => page(products().filter((p) => has(q, p.name)), limit),
  getProduct: async (productId) => products().find((p) => p.id === productId) ?? null,

  async listStock({ q, level, limit }) {
    const named = STOCK.filter((v) => has(q, v.sku, v.product.name));
    const countOf = (name) => named.filter((v) => v.level === name).length;
    return {
      ...page(named.filter((v) => !level || v.level === level), limit),
      counts: { out: countOf("out"), low: countOf("low"), ok: countOf("ok") },
    };
  },

  listCoupons: async ({ q, limit }) =>
    page(
      [
        { code: "WELCOME10", discountType: "PERCENT", value: "10.00", minOrderTotal: null, isActive: true, usedCount: 7, usageLimit: null, expiresAt: null },
        { code: "FLAT200", discountType: "FIXED", value: "200.00", minOrderTotal: "1500.00", isActive: false, usedCount: 40, usageLimit: 40, expiresAt: null },
      ].filter((c) => has(q, c.code)),
      limit,
    ),

  listPayments: async () => ({
    summary: {
      PAID: { count: 6, amount: sum(ORDERS) },
      FAILED: { count: 1, amount: "1899.00" },
      CHECK: { count: 1, amount: "999.00" },
    },
  }),

  getSummary: async () => ({ total: 48, everBought: 21, buyers: 5, buyersBefore: 3 }),
};

// What Mira can do. Looking things up happens here. A change is only prepared:
// the admin reads it on a card and presses Confirm, and the page then uses the
// ordinary admin API with its own checks. So nothing the model says, or reads in
// the shop's data, can save anything by itself.
//
// Each tool answers with what the model gets to read. Customers' names, phones,
// emails and addresses are never in it. A name the admin needs goes to the
// screen only, through `ctx.cards`.
const { z } = require("zod");
const schemas = require("../../../middleware/validators/admin.validators");
const { storeDate } = require("../../../utils/storeTime");

const LIST = 8;
const text = (description, extra) => ({ type: "string", description, ...extra });
const DAY = "Date as YYYY-MM-DD";
const object = (properties, required = []) => ({ type: "object", properties, required });

const rupees = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
const money = (value) => rupees.format(Number(value)).replace(/\.00$/, "");
const day = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });
const showDay = (date) => day.format(new Date(`${date}T00:00:00+05:30`));

const STATUS = {
  PENDING: "Not paid",
  CONFIRMED: "To pack",
  PACKED: "Packed",
  SHIPPED: "Shipping",
  DELIVERED: "Completed",
  CANCELLED: "Cancelled",
  RETURNED: "Returned",
};
const statusOf = Object.keys(STATUS);

/** Something the model can put right, or tell the admin. */
class ToolError extends Error {}

/** The dashboard's own rules, so the assistant never accepts more than a page would. */
function check(schema, value) {
  const { success, data, error } = schema.safeParse(value);
  if (success) return data;
  throw new ToolError(error.issues.map((i) => `${i.path.join(".") || "input"}: ${i.message}`).join("; "));
}

const orderForModel = (o) => ({
  orderNumber: o.orderNumber,
  status: STATUS[o.status],
  total: money(o.total),
  placed: storeDate(new Date(o.placedAt)),
  state: o.shippingState,
  items: o.items.map((i) => `${i.quantity} x ${i.productName}${i.size ? ` (${i.size})` : ""}`),
});
const orderCard = (o) => ({
  title: o.orderNumber,
  detail: [o.shippingName, STATUS[o.status], money(o.total)].filter(Boolean).join(" · "),
  to: `/orders/${o.id}`,
});

/** The one order a number stands for. The last digits are enough when only one order has them. */
async function orderBy(shop, orderNumber) {
  const wanted = String(orderNumber ?? "").trim().replace(/^#/, "");
  if (!wanted) throw new ToolError("Give the order number");
  const { items } = await shop.listOrders(check(schemas.listOrders, { q: wanted, limit: 20 }));
  const same = (o) => o.orderNumber.toLowerCase() === wanted.toLowerCase();
  const found = items.filter(same);
  const matches = found.length ? found : items.filter((o) => o.orderNumber.toLowerCase().includes(wanted.toLowerCase()));
  if (matches.length === 1) return matches[0];
  if (!matches.length) throw new ToolError(`No order has the number ${wanted}`);
  throw new ToolError(`Several orders match: ${matches.slice(0, 5).map((o) => o.orderNumber).join(", ")}. Ask which one.`);
}

/** Puts one change on a card for the admin to confirm. */
function propose(ctx, action) {
  if (ctx.action) throw new ToolError("Only one change at a time. Ask the admin to confirm the first one before the next.");
  ctx.action = action;
  return { prepared: true, saved: false, note: "Not saved yet. The admin has to press Confirm on the card." };
}

const PAGES = {
  dashboard: "/",
  orders: "/orders",
  customers: "/customers",
  coupons: "/coupons",
  categories: "/categories",
  transactions: "/transactions",
  sales_report: "/reports",
  messages: "/messages",
  products: "/products",
  add_product: "/products/new",
  stock: "/stock",
  reviews: "/reviews",
  account: "/account",
};

const tools = {
  get_sales: {
    description:
      "Sales for a period: money, paid orders, best products, states and categories, beside the same number of days before it. For today, use today for both dates.",
    parameters: object({ from: text(DAY), to: text(DAY) }, ["from", "to"]),
    async run(args, { shop }) {
      const report = await shop.getReport(check(schemas.report, args));
      const list = (rows, name) =>
        rows.slice(0, 5).map((r) => ({ name: r[name], sold: r.units ?? r.orders, sales: money(r.revenue) }));
      return {
        from: report.from,
        to: report.to,
        sales: money(report.totals.revenue),
        paidOrders: report.totals.orders,
        discounts: money(report.totals.discount),
        periodBefore: { sales: money(report.previous.revenue), paidOrders: report.previous.orders },
        bestProducts: list(report.products, "name"),
        states: list(report.states, "state"),
        categories: list(report.categories, "category"),
        // Months for long periods, else days. Only those with sales.
        byDate: report.series.slice(-31).map((s) => ({ date: s.period, sales: money(s.revenue), orders: s.orders })),
      };
    },
  },

  get_waiting_work: {
    description:
      "What waits for the admin now: orders to pack and to ship, refunds to check, new messages, sizes sold out and running low.",
    parameters: object({}),
    run: (args, { shop }) => shop.getTodo(),
  },

  find_orders: {
    description: "Finds orders. The screen shows them as a list with customer names, which you do not get.",
    parameters: object({
      search: text("Order number, product, SKU, or a customer's name, phone or email as the admin said it"),
      status: { type: "array", items: { type: "string", enum: statusOf }, description: "CONFIRMED means paid and to pack" },
      from: text(DAY),
      to: text(DAY),
      sort: text("Order of the list", { enum: ["newest", "oldest", "total_desc", "total_asc"] }),
    }),
    async run({ search, status, ...rest }, ctx) {
      const query = check(schemas.listOrders, { ...rest, q: search, status: status?.length ? status.join(",") : undefined, limit: LIST });
      const { items, pagination } = await ctx.shop.listOrders(query);
      ctx.cards = items.map(orderCard);
      return { total: pagination.total, shown: items.map(orderForModel) };
    },
  },

  get_order: {
    description: "One order: status, items, payment, expected delivery and the statuses it can move to.",
    parameters: object({ orderNumber: text("The number, or its last digits") }, ["orderNumber"]),
    async run({ orderNumber }, ctx) {
      const order = await orderBy(ctx.shop, orderNumber);
      ctx.cards = [orderCard(order)];
      return {
        ...orderForModel(order),
        payment: order.paymentStatus,
        expectedDelivery: order.delivery,
        canMoveTo: order.nextStatuses,
      };
    },
  },

  find_products: {
    description: "Finds products by name, brand or SKU, with price, total stock and whether the shop shows them.",
    parameters: object({
      search: text("Part of the name, brand or SKU"),
      status: text("Shown in the shop or hidden", { enum: ["active", "inactive"] }),
    }),
    async run({ search, status }, ctx) {
      const query = check(schemas.listProducts, { q: search, status, limit: LIST });
      const { items, pagination } = await ctx.shop.listProducts(query);
      ctx.cards = items.map((p) => ({
        title: p.name,
        detail: `${p.priceFrom ? money(p.priceFrom) : "No price"} · ${p.stock} in stock${p.isActive ? "" : " · Hidden"}`,
        to: `/products/${p.id}`,
      }));
      return {
        total: pagination.total,
        shown: items.map((p) => ({
          name: p.name,
          category: p.category?.name,
          priceFrom: p.priceFrom && money(p.priceFrom),
          stock: p.stock,
          shownInShop: p.isActive,
        })),
      };
    },
  },

  find_stock: {
    description: "Stock of each size on sale, the lowest first. `out` is sold out, `low` is 1 to 5 left.",
    parameters: object({
      search: text("Product name or SKU"),
      level: text("How much is left", { enum: ["out", "low", "ok"] }),
    }),
    async run({ search, level }, ctx) {
      const { items, counts, pagination } = await ctx.shop.listStock(check(schemas.listStock, { q: search, level, limit: LIST }));
      ctx.cards = items.map((v) => ({
        title: v.product.name,
        detail: [v.colorName, v.size, `${v.stock} in stock`].filter(Boolean).join(" · "),
        to: `/products/${v.product.id}`,
      }));
      return {
        total: pagination.total,
        counts,
        shown: items.map((v) => ({ sku: v.sku, product: v.product.name, colour: v.colorName, size: v.size, stock: v.stock })),
      };
    },
  },

  find_coupons: {
    description: "Coupons with their discount, use and whether they are on.",
    parameters: object({ search: text("Part of the code") }),
    async run({ search }, { shop }) {
      const { items, pagination } = await shop.listCoupons(check(schemas.listCoupons, { q: search, limit: 20 }));
      return {
        total: pagination.total,
        shown: items.map((c) => ({
          code: c.code,
          discount: c.discountType === "PERCENT" ? `${Number(c.value)}%` : money(c.value),
          minimumOrder: c.minOrderTotal && money(c.minOrderTotal),
          on: c.isActive,
          used: c.usedCount,
          useLimit: c.usageLimit,
          ends: c.expiresAt,
        })),
      };
    },
  },

  get_payments: {
    description: "Payments by result, with counts and money. CHECK means paid, then cancelled or returned, with no refund recorded.",
    parameters: object({ from: text(DAY), to: text(DAY) }),
    run: async (args, { shop }) => (await shop.listPayments(check(schemas.listPayments, { ...args, limit: 1 }))).summary,
  },

  get_customers: {
    description: "Customer numbers only: accounts, how many ever bought, and buyers in the last 7 days and the 7 before.",
    parameters: object({}),
    async run(args, { shop }) {
      const { total, everBought, buyers, buyersBefore } = await shop.getSummary();
      return { accounts: total, everBought, buyersLast7Days: buyers, buyersThe7DaysBefore: buyersBefore };
    },
  },

  open_page: {
    description: "Opens a page of the admin for the user. Use it when they ask to open, show or go to a page.",
    parameters: object(
      {
        page: text("The page", { enum: Object.keys(PAGES) }),
        orderNumber: text("Opens this order instead of the list"),
        search: text("Search text for the orders, products, customers or stock list"),
        orderStatus: text("Only for the orders list", { enum: statusOf }),
      },
      ["page"],
    ),
    async run({ page, orderNumber, search, orderStatus }, ctx) {
      if (!Object.hasOwn(PAGES, page)) throw new ToolError("There is no such page");
      if (orderNumber) {
        const order = await orderBy(ctx.shop, orderNumber);
        if (ctx.sample) throw new ToolError("This is a sample order, so it has no page");
        ctx.open = `/orders/${order.id}`;
        return { opened: order.orderNumber };
      }
      const filters = new URLSearchParams();
      if (search && ["orders", "products", "customers", "stock"].includes(page)) filters.set("q", String(search).slice(0, 100));
      if (page === "orders" && statusOf.includes(orderStatus)) filters.set("status", orderStatus);
      ctx.open = `${PAGES[page]}${filters.size ? `?${filters}` : ""}`;
      return { opened: page };
    },
  },

  change_order_status: {
    description: "Prepares a new status for one order. The admin confirms it on a card.",
    parameters: object(
      { orderNumber: text("The number, or its last digits"), to: text("The new status", { enum: statusOf }) },
      ["orderNumber", "to"],
    ),
    async run({ orderNumber, to }, ctx) {
      const order = await orderBy(ctx.shop, orderNumber);
      const body = check(schemas.changeStatus, { from: order.status, to });
      if (!order.nextStatuses.includes(to)) {
        const can = order.nextStatuses.map((s) => STATUS[s]).join(", ") || "nothing else";
        throw new ToolError(`This order is ${STATUS[order.status]}. It can only move to: ${can}`);
      }
      return propose(ctx, {
        title: to === "CANCELLED" ? "Cancel this order?" : "Change the order status?",
        lines: [
          ["Order", order.orderNumber],
          ["Customer", order.shippingName],
          ["Now", STATUS[order.status]],
          ["New status", STATUS[to]],
        ],
        warning:
          to === "CANCELLED"
            ? "This is final. The items go back into stock. A refund is made in Razorpay, not here."
            : undefined,
        done: `Order ${order.orderNumber} is now: ${STATUS[to]}.`,
        method: "patch",
        path: `/admin/orders/${order.id}/status`,
        body,
      });
    },
  },

  set_delivery_dates: {
    description: "Prepares other expected delivery dates for one order. The customer sees them once confirmed.",
    parameters: object({ orderNumber: text("The number, or its last digits"), from: text(DAY), to: text(DAY) }, [
      "orderNumber",
      "from",
      "to",
    ]),
    async run({ orderNumber, from, to }, ctx) {
      const order = await orderBy(ctx.shop, orderNumber);
      const body = check(schemas.setDelivery, { from, to });
      if (!["CONFIRMED", "PACKED", "SHIPPED"].includes(order.status)) {
        throw new ToolError("Only a paid order that is not delivered yet has delivery dates");
      }
      if (to < storeDate()) throw new ToolError("The last day has already passed");
      return propose(ctx, {
        title: "Change the delivery dates?",
        lines: [
          ["Order", order.orderNumber],
          ["Customer", order.shippingName],
          ["Expected", from === to ? showDay(from) : `${showDay(from)} to ${showDay(to)}`],
        ],
        done: `The delivery dates of ${order.orderNumber} are saved.`,
        method: "put",
        path: `/admin/orders/${order.id}/delivery`,
        body,
      });
    },
  },

  set_stock: {
    description: "Prepares a new stock number for one size. Find the exact SKU with find_stock first.",
    parameters: object({ sku: text("The exact SKU"), stock: { type: "integer", minimum: 0, description: "The new total" } }, [
      "sku",
      "stock",
    ]),
    async run({ sku, stock }, ctx) {
      const { items } = await ctx.shop.listStock(check(schemas.listStock, { q: String(sku ?? ""), limit: 100 }));
      const size = items.find((v) => v.sku.toLowerCase() === String(sku ?? "").trim().toLowerCase());
      if (!size) throw new ToolError("No size on sale has this SKU. Look it up with find_stock.");
      return propose(ctx, {
        title: "Change the stock?",
        lines: [
          ["Product", size.product.name],
          ["Size", [size.colorName, size.size].filter(Boolean).join(", ") || size.sku],
          ["Now", String(size.stock)],
          ["New stock", String(stock)],
        ],
        done: `${size.product.name} now has ${stock} in stock.`,
        method: "patch",
        path: `/admin/stock/${size.id}`,
        body: check(schemas.setStock, { stock, previousStock: size.stock }),
      });
    },
  },

  create_coupon: {
    description: "Prepares a new coupon. Ask for the code and the discount if the admin did not say them.",
    parameters: object(
      {
        code: text("3 to 50 letters, numbers, - or _"),
        discountType: text("Percent or a fixed amount in rupees", { enum: ["PERCENT", "FIXED"] }),
        value: { type: "number", description: "10 for 10% or 10 rupees" },
        minOrderTotal: { type: "number", description: "Smallest order in rupees" },
        maxDiscount: { type: "number", description: "Largest discount in rupees" },
        usageLimit: { type: "integer", description: "How many times it can be used in all" },
        lastDay: text(`${DAY}, the last day it works`),
      },
      ["code", "discountType", "value"],
    ),
    async run({ lastDay, ...fields }, ctx) {
      if (lastDay !== undefined) check(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"), lastDay);
      if (lastDay && lastDay < storeDate()) throw new ToolError("The last day has already passed");
      const body = { ...fields, expiresAt: lastDay ? `${lastDay}T23:59:59+05:30` : null };
      const coupon = check(schemas.createCoupon, body);
      const { items } = await ctx.shop.listCoupons({ page: 1, limit: 100, q: coupon.code });
      if (items.some((c) => c.code.toUpperCase() === coupon.code)) throw new ToolError(`${coupon.code} already exists`);
      return propose(ctx, {
        title: "Add this coupon?",
        lines: [
          ["Code", coupon.code],
          ["Discount", coupon.discountType === "PERCENT" ? `${coupon.value}%` : money(coupon.value)],
          ["Smallest order", coupon.minOrderTotal ? money(coupon.minOrderTotal) : "None"],
          ...(coupon.maxDiscount ? [["Largest discount", money(coupon.maxDiscount)]] : []),
          ["Uses", coupon.usageLimit ? String(coupon.usageLimit) : "No limit"],
          ["Last day", lastDay ? showDay(lastDay) : "None"],
        ],
        done: `Coupon ${coupon.code} is added and on.`,
        method: "post",
        path: "/admin/coupons",
        body: { ...body, code: coupon.code },
      });
    },
  },

  show_or_hide_product: {
    description: "Prepares showing a product in the shop or hiding it.",
    parameters: object({ name: text("The product's name"), show: { type: "boolean" } }, ["name", "show"]),
    async run({ name, show }, ctx) {
      const { isActive } = check(schemas.setActive, { isActive: show });
      const { items } = await ctx.shop.listProducts(check(schemas.listProducts, { q: name, limit: 20 }));
      const exact = items.filter((p) => p.name.toLowerCase() === String(name).trim().toLowerCase());
      const matches = exact.length ? exact : items;
      if (!matches.length) throw new ToolError("No product has this name");
      if (matches.length > 1) {
        throw new ToolError(`Several products match: ${matches.slice(0, 5).map((p) => p.name).join(", ")}. Ask which one.`);
      }
      const [product] = matches;
      if (product.isActive === isActive) throw new ToolError(`It is already ${isActive ? "shown" : "hidden"}`);
      return propose(ctx, {
        title: isActive ? "Show this product in the shop?" : "Hide this product from the shop?",
        lines: [["Product", product.name]],
        done: `${product.name} is now ${isActive ? "shown in" : "hidden from"} the shop.`,
        method: "patch",
        path: `/admin/products/${product.id}/active`,
        body: { isActive },
      });
    },
  },
};

const declarations = Object.entries(tools).map(([name, { description, parameters }]) => ({
  name,
  description,
  parametersJsonSchema: parameters,
}));

module.exports = { tools, declarations, ToolError };

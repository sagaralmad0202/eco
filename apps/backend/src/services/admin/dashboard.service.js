const { Prisma } = require("@prisma/client");
const prisma = require("../../lib/prisma");
const publicMediaUrl = require("../../utils/publicMediaUrl");
const { toMoneyString } = require("../../utils/money");
const { startOfStoreDay, storeDate, addDays } = require("../../utils/storeTime");
const sales = require("./sales.service");
const { LOW_STOCK } = require("./stock.service");
const { categoryIds } = require("./products.service");

const { SALE_SQL, STORE_PLACED_AT, EVERYTHING, inRange, narrow } = sales;

async function totalsOf(from, to, scope) {
  const [row] = await prisma.$queryRaw`
    SELECT COUNT(*)::int AS orders, SUM(${scope.amount}) AS revenue
    FROM "orders" o
    WHERE ${SALE_SQL} AND ${inRange(from, to)} AND ${scope.orders}`;
  return { orders: row.orders, revenue: toMoneyString(row.revenue) };
}

/** Buyers in the period, and how many of them had bought from eco more than once by its end. */
async function buyers(from, to, scope) {
  const [row] = await prisma.$queryRaw`
    SELECT COUNT(*)::int AS buyers, COUNT(*) FILTER (WHERE t.orders > 1)::int AS returning
    FROM (
      SELECT o."userId", COUNT(*) AS orders, BOOL_OR(o."placedAt" >= ${from} AND ${scope.orders}) AS recent
      FROM "orders" o
      WHERE ${SALE_SQL} AND o."userId" IS NOT NULL AND o."placedAt" < ${to}
      GROUP BY o."userId"
    ) t WHERE t.recent`;
  return row;
}

/** Orders by weekday (1 = Monday) and hour, in Indian time. */
const busyHours = (from, to, scope) => prisma.$queryRaw`
    SELECT EXTRACT(ISODOW FROM ${STORE_PLACED_AT})::int AS day,
           EXTRACT(HOUR FROM ${STORE_PLACED_AT})::int AS hour, COUNT(*)::int AS orders
    FROM "orders" o
    WHERE ${SALE_SQL} AND ${inRange(from, to)} AND ${scope.orders}
    GROUP BY 1, 2`;

/** How shoppers paid: upi, card, netbanking, wallet. */
async function paymentMethods(from, to, scope) {
  const rows = await prisma.$queryRaw`
    SELECT COALESCE(p."rawPayload"->>'method', 'unknown') AS method,
           COUNT(*)::int AS payments, SUM(${scope === EVERYTHING ? Prisma.sql`p."amount"` : scope.amount}) AS amount
    FROM "payments" p JOIN "orders" o ON o."id" = p."orderId"
    WHERE ${scope.orders} AND p."status"::text = 'PAID' AND p."createdAt" >= ${from} AND p."createdAt" < ${to}
    GROUP BY 1 ORDER BY amount DESC`;
  return rows.map((r) => ({ ...r, amount: toMoneyString(r.amount) }));
}

/** Orders placed in the period by status, paid or not. */
async function placedByStatus(from, to, scope) {
  const rows = await prisma.$queryRaw`
    SELECT o."status"::text AS status, COUNT(*)::int AS orders
    FROM "orders" o WHERE ${inRange(from, to)} AND ${scope.orders}
    GROUP BY 1`;
  return Object.fromEntries(rows.map((r) => [r.status, r.orders]));
}

const newCustomers = (gte, lt) =>
  prisma.user.count({ where: { role: "CUSTOMER", deletedAt: null, createdAt: { gte, lt } } });

/** Everything that waits for a person, in one round trip. Also feeds the menu's badges. */
async function getTodo() {
  const [row] = await prisma.$queryRaw`
    SELECT
      (SELECT COUNT(*)::int FROM "orders" WHERE "status"::text = 'CONFIRMED') AS "toPack",
      (SELECT COUNT(*)::int FROM "orders" WHERE "status"::text = 'PACKED') AS "toShip",
      (SELECT COUNT(*)::int FROM "payments" p JOIN "orders" o ON o."id" = p."orderId"
        WHERE p."status"::text = 'PAID' AND o."status"::text IN ('CANCELLED', 'RETURNED')) AS refunds,
      (SELECT COUNT(*)::int FROM "contact_messages" WHERE "status"::text = 'NEW') AS messages,
      (SELECT COUNT(*)::int FROM "product_variants" v JOIN "products" p ON p."id" = v."productId"
        WHERE v."isActive" AND p."isActive" AND v."stock" <= 0) AS "outOfStock",
      (SELECT COUNT(*)::int FROM "product_variants" v JOIN "products" p ON p."id" = v."productId"
        WHERE v."isActive" AND p."isActive" AND v."stock" BETWEEN 1 AND ${LOW_STOCK}) AS "lowStock"`;
  return row;
}

async function recentOrders(take, scope) {
  const rows = await prisma.$queryRaw`
    SELECT o."id", o."orderNumber", o."shippingName", o."status"::text AS status, o."total", o."placedAt",
           i."productName" AS "firstItem", COALESCE(i."imageUrl", p."image") AS image,
           (SELECT COUNT(*)::int FROM "order_items" n WHERE n."orderId" = o."id") AS "itemCount"
    FROM "orders" o
    LEFT JOIN LATERAL (
      SELECT * FROM "order_items" x WHERE x."orderId" = o."id" ORDER BY x."id" LIMIT 1
    ) i ON true
    LEFT JOIN "product_variants" v ON v."id" = i."variantId"
    LEFT JOIN "products" p ON p."id" = v."productId"
    WHERE ${scope.orders}
    ORDER BY o."placedAt" DESC, o."id" DESC LIMIT ${take}`;
  return rows.map((r) => ({ ...r, total: toMoneyString(r.total), image: publicMediaUrl(r.image) }));
}

async function recentPayments(take, scope) {
  const rows = await prisma.$queryRaw`
    SELECT p."id", p."amount", p."status"::text AS status, p."createdAt", p."rawPayload"->>'method' AS method,
           o."id" AS "orderId", o."orderNumber", o."shippingName",
           (p."status"::text = 'PAID' AND o."status"::text IN ('CANCELLED', 'RETURNED')) AS "refundToCheck"
    FROM "payments" p JOIN "orders" o ON o."id" = p."orderId"
    WHERE ${scope.orders}
    ORDER BY p."createdAt" DESC, p."id" DESC LIMIT ${take}`;
  return rows.map((r) => ({ ...r, amount: toMoneyString(r.amount) }));
}

/** What the state and payment filters can offer: only values that some order has. */
async function filterOptions() {
  const rows = await prisma.$queryRaw`
    SELECT 'states' AS kind, INITCAP(TRIM("shippingState")) AS value FROM "orders" GROUP BY 2
    UNION
    SELECT 'methods', COALESCE("rawPayload"->>'method', 'unknown') FROM "payments" WHERE "status"::text = 'PAID' GROUP BY 2
    ORDER BY 1, 2`;
  const of = (kind) => rows.filter((r) => r.kind === kind && r.value).map((r) => r.value);
  return { states: of("states"), methods: of("methods") };
}

/** The sizes nearest to running out. */
async function lowStock(take, scope) {
  const rows = await prisma.$queryRaw`
    SELECT v."id", v."sku", v."title", v."stock", p."id" AS "productId", p."name", p."image"
    FROM "product_variants" v JOIN "products" p ON p."id" = v."productId"
    WHERE v."isActive" AND p."isActive" AND v."stock" <= ${LOW_STOCK} AND ${scope.items}
    ORDER BY v."stock", v."sku" LIMIT ${take}`;
  return rows.map((r) => ({ ...r, image: publicMediaUrl(r.image) }));
}

/**
 * Everything on the first screen for a period, beside the same number of days
 * before it. The filters leave the to-do list and the monthly target alone.
 */
async function getDashboard({ from, to, category, state, method } = {}, now = new Date()) {
  const today = storeDate(now);
  const lastDay = to ?? today;
  const firstDay = from ?? addDays(lastDay, -29);
  const start = startOfStoreDay(firstDay);
  const end = startOfStoreDay(addDays(lastDay, 1));
  const days = Math.round((end - start) / 86_400_000);
  const beforeFrom = addDays(firstDay, -days);
  const beforeStart = startOfStoreDay(beforeFrom);
  const unit = days > 92 ? "month" : "day";

  const filtered = Boolean(category || state || method);
  const scope = filtered
    ? narrow({ categoryIds: category && (await categoryIds(category)), state, method })
    : EVERYTHING;
  // Signing up has no state or category, so with a filter on, count who bought.
  const customersIn = async (gte, lt) => (filtered ? (await buyers(gte, lt, scope)).buyers : newCustomers(gte, lt));

  // Every part is one trip to the database and none waits for another.
  const [
    totals, before, month, series, beforeSeries, products, categories, states,
    buyerCounts, hours, methods, statuses, customers, customersBefore, todo, recent, low, transactions, options,
    earners,
  ] = await Promise.all([
    totalsOf(start, end, scope),
    totalsOf(beforeStart, start, scope),
    totalsOf(startOfStoreDay(`${today.slice(0, 7)}-01`), startOfStoreDay(addDays(today, 1)), EVERYTHING),
    sales.salesSeries(start, end, unit, scope),
    sales.salesSeries(beforeStart, start, unit, scope),
    sales.topProducts(start, end, 5, scope),
    sales.salesByCategory(start, end, scope),
    sales.salesByState(start, end, scope),
    buyers(start, end, scope),
    busyHours(start, end, scope),
    paymentMethods(start, end, scope),
    placedByStatus(start, end, scope),
    customersIn(start, end),
    customersIn(beforeStart, start),
    getTodo(),
    recentOrders(6, scope),
    lowStock(5, scope),
    recentPayments(6, scope),
    filterOptions(),
    sales.topProducts(start, end, 4, scope, "revenue"),
  ]);
  const average = (t) => (t.orders ? toMoneyString(Number(t.revenue) / t.orders) : "0.00");
  return {
    today,
    from: firstDay,
    to: lastDay,
    beforeFrom,
    unit,
    kpis: {
      revenue: { value: totals.revenue, before: before.revenue },
      orders: { value: totals.orders, before: before.orders },
      average: { value: average(totals), before: average(before) },
      customers: { value: customers, before: customersBefore },
    },
    series,
    beforeSeries,
    products,
    topEarners: earners,
    categories,
    states,
    buyers: buyerCounts,
    hours,
    methods,
    statuses,
    monthRevenue: month.revenue,
    filtered,
    options,
    recentOrders: recent,
    transactions,
    lowStock: low,
    todo,
  };
}

module.exports = { getDashboard, getTodo };

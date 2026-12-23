const { Prisma } = require("@prisma/client");
const prisma = require("../../lib/prisma");
const publicMediaUrl = require("../../utils/publicMediaUrl");
const { toMoneyString } = require("../../utils/money");
const { STORE_TIME_ZONE, startOfStoreDay, addDays } = require("../../utils/storeTime");

// A sale is an order that was paid for and has not been cancelled or returned.
// The same rule is written twice: as a Prisma filter and as SQL for the sums
// that have to be grouped by day, month or product.
const NOT_A_SALE = ["CANCELLED", "RETURNED"];
const SALE_WHERE = {
  status: { notIn: NOT_A_SALE },
  payments: { some: { status: "PAID" } },
};
const SALE_SQL = Prisma.sql`o."status"::text NOT IN ('CANCELLED', 'RETURNED')
  AND EXISTS (SELECT 1 FROM "payments" p WHERE p."orderId" = o."id" AND p."status"::text = 'PAID')`;

// placedAt is stored in UTC without a zone.
const STORE_PLACED_AT = Prisma.sql`(o."placedAt" AT TIME ZONE 'UTC' AT TIME ZONE ${STORE_TIME_ZONE}::text)`;

const inRange = (from, to) => Prisma.sql`o."placedAt" >= ${from} AND o."placedAt" < ${to}`;

/**
 * Narrows the numbers to some orders. `orders` picks them (alias o), `items`
 * picks their lines (alias v, the size), `amount` is what one order counts for:
 * with a category chosen, only the lines from that category.
 */
const EVERYTHING = { orders: Prisma.sql`TRUE`, items: Prisma.sql`TRUE`, amount: Prisma.sql`o."total"` };

function narrow({ categoryIds, state, method }) {
  const conditions = [Prisma.sql`TRUE`];
  let { items, amount } = EVERYTHING;
  if (state) conditions.push(Prisma.sql`INITCAP(TRIM(o."shippingState")) = ${state}`);
  if (method) {
    conditions.push(Prisma.sql`EXISTS (SELECT 1 FROM "payments" mp WHERE mp."orderId" = o."id"
      AND mp."status"::text = 'PAID' AND COALESCE(mp."rawPayload"->>'method', 'unknown') = ${method})`);
  }
  if (categoryIds) {
    items = Prisma.sql`v."productId" IN (
      SELECT cp."id" FROM "products" cp WHERE cp."categoryId" = ANY(${categoryIds}::uuid[])
      UNION SELECT l."productId" FROM "product_listings" l WHERE l."categoryId" = ANY(${categoryIds}::uuid[]))`;
    const lines = Prisma.sql`FROM "order_items" i JOIN "product_variants" v ON v."id" = i."variantId"
      WHERE i."orderId" = o."id" AND ${items}`;
    conditions.push(Prisma.sql`EXISTS (SELECT 1 ${lines})`);
    amount = Prisma.sql`(SELECT SUM(i."lineTotal") ${lines})`;
  }
  return { orders: Prisma.join(conditions, " AND "), items, amount };
}

/** Sales per day or month: [{ period, revenue, orders, buyers }], only periods with sales. */
async function salesSeries(from, to, unit, scope = EVERYTHING) {
  const format = unit === "month" ? "YYYY-MM" : "YYYY-MM-DD";
  const rows = await prisma.$queryRaw`
    SELECT to_char(${STORE_PLACED_AT}, ${format}::text) AS period,
           SUM(${scope.amount}) AS revenue, COUNT(*)::int AS orders,
           COUNT(DISTINCT o."userId")::int AS buyers
    FROM "orders" o
    WHERE ${SALE_SQL} AND ${inRange(from, to)} AND ${scope.orders}
    GROUP BY 1 ORDER BY 1`;
  return rows.map((r) => ({
    period: r.period,
    revenue: toMoneyString(r.revenue),
    orders: r.orders,
    buyers: r.buyers,
  }));
}

/** Best sellers by units, or by money with `by` "revenue", with the price and stock they have now. */
async function topProducts(from, to, take, scope = EVERYTHING, by = "units") {
  const order = by === "revenue" ? Prisma.sql`revenue DESC, units DESC` : Prisma.sql`units DESC, revenue DESC`;
  const rows = await prisma.$queryRaw`
    SELECT t.id, t.units, t.revenue, pr."name", pr."isActive",
           COALESCE(pr."image", (
             SELECT g."url" FROM "product_images" g WHERE g."productId" = t.id ORDER BY g."position" LIMIT 1
           )) AS image,
           s.stock, s."priceFrom"
    FROM (
      SELECT v."productId" AS id, SUM(i."quantity")::int AS units, SUM(i."lineTotal") AS revenue
      FROM "order_items" i
      JOIN "orders" o ON o."id" = i."orderId"
      JOIN "product_variants" v ON v."id" = i."variantId"
      WHERE ${SALE_SQL} AND ${inRange(from, to)} AND ${scope.orders} AND ${scope.items}
      GROUP BY v."productId" ORDER BY ${order} LIMIT ${take}
    ) t
    JOIN "products" pr ON pr."id" = t.id
    CROSS JOIN LATERAL (
      SELECT COALESCE(SUM(x."stock"), 0)::int AS stock, MIN(x."price") AS "priceFrom"
      FROM "product_variants" x WHERE x."productId" = t.id AND x."isActive"
    ) s
    ORDER BY ${order}`;
  return rows.map((r) => ({
    ...r,
    image: publicMediaUrl(r.image),
    revenue: toMoneyString(r.revenue),
    priceFrom: r.priceFrom == null ? null : toMoneyString(r.priceFrom),
  }));
}

/** Sales by delivery state. Typed spellings differ only by case and spaces. */
async function salesByState(from, to, scope = EVERYTHING) {
  const rows = await prisma.$queryRaw`
    SELECT INITCAP(TRIM(o."shippingState")) AS state, COUNT(*)::int AS orders, SUM(${scope.amount}) AS revenue
    FROM "orders" o
    WHERE ${SALE_SQL} AND ${inRange(from, to)} AND ${scope.orders}
    GROUP BY 1 ORDER BY orders DESC, revenue DESC`;
  return rows.map((r) => ({ ...r, revenue: toMoneyString(r.revenue) }));
}

async function salesByCategory(from, to, scope = EVERYTHING) {
  const rows = await prisma.$queryRaw`
    SELECT COALESCE(c."name", 'No category') AS category, SUM(i."quantity")::int AS units, SUM(i."lineTotal") AS revenue
    FROM "order_items" i
    JOIN "orders" o ON o."id" = i."orderId"
    LEFT JOIN "product_variants" v ON v."id" = i."variantId"
    LEFT JOIN "products" pr ON pr."id" = v."productId"
    LEFT JOIN "categories" c ON c."id" = pr."categoryId"
    WHERE ${SALE_SQL} AND ${inRange(from, to)} AND ${scope.orders} AND ${scope.items}
    GROUP BY 1 ORDER BY revenue DESC`;
  return rows.map((r) => ({ ...r, revenue: toMoneyString(r.revenue) }));
}

async function saleTotals(from, to) {
  const { _sum, _count } = await prisma.order.aggregate({
    where: { ...SALE_WHERE, placedAt: { gte: from, lt: to } },
    _sum: { subtotal: true, discount: true, shippingFee: true, tax: true, total: true },
    _count: true,
  });
  return {
    orders: _count,
    subtotal: toMoneyString(_sum.subtotal),
    discount: toMoneyString(_sum.discount),
    shippingFee: toMoneyString(_sum.shippingFee),
    tax: toMoneyString(_sum.tax),
    revenue: toMoneyString(_sum.total),
  };
}

async function getReport({ from, to }) {
  const start = startOfStoreDay(from);
  const end = startOfStoreDay(addDays(to, 1));
  const days = Math.round((end - start) / 86_400_000);
  const unit = days > 92 ? "month" : "day";
  const [totals, previous, series, products, states, categories] = await Promise.all([
    saleTotals(start, end),
    saleTotals(startOfStoreDay(addDays(from, -days)), start),
    salesSeries(start, end, unit),
    topProducts(start, end, 10),
    salesByState(start, end),
    salesByCategory(start, end),
  ]);
  return { from, to, unit, totals, previous, series, products, states, categories };
}

module.exports = {
  SALE_WHERE,
  SALE_SQL,
  STORE_PLACED_AT,
  inRange,
  EVERYTHING,
  narrow,
  salesSeries,
  topProducts,
  salesByState,
  salesByCategory,
  saleTotals,
  getReport,
};

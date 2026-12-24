const prisma = require("../../lib/prisma");
const adminReads = require("../../lib/adminReads");
const logger = require("../../lib/logger");
const ApiError = require("../../utils/ApiError");
const pagination = require("../../utils/pagination");
const { CHECKOUT_TRANSACTION_OPTIONS } = require("../../lib/transactionOptions");
const { startOfStoreDay, storeDate, addDays } = require("../../utils/storeTime");
const { ON_THE_WAY } = require("../../utils/delivery");
const { orderInclude, serialiseOrder } = require("../order.service");
const events = require("../notifications/events");

// The moves an admin can make, the usual next one first. A paid order can go
// forward, or back to correct a mistake. Missing on purpose:
// - PENDING → CONFIRMED: only a verified payment confirms an order;
// - anything after CANCELLED: its stock has already been given back;
// - cancelling after the parcel left: then it is a return.
const NEXT_STATUSES = {
  PENDING: ["CANCELLED"],
  CONFIRMED: ["PACKED", "SHIPPED", "DELIVERED", "CANCELLED"],
  PACKED: ["SHIPPED", "DELIVERED", "CONFIRMED", "CANCELLED"],
  SHIPPED: ["DELIVERED", "PACKED", "CONFIRMED", "RETURNED"],
  DELIVERED: ["RETURNED", "SHIPPED", "PACKED", "CONFIRMED"],
  CANCELLED: [],
  RETURNED: ["DELIVERED"],
};

const include = { ...orderInclude, rating: { select: { rating: true } } };

const SORTS = {
  newest: [{ placedAt: "desc" }, { id: "desc" }],
  oldest: [{ placedAt: "asc" }, { id: "asc" }],
  total_desc: [{ total: "desc" }, { id: "desc" }],
  total_asc: [{ total: "asc" }, { id: "asc" }],
};

function serialise(order) {
  const { rating, ...rest } = order;
  return {
    ...serialiseOrder(rest),
    rating: rating?.rating ?? null,
    nextStatuses: NEXT_STATUSES[order.status],
  };
}

function searchWhere({ q, from, to }) {
  const contains = q ? { contains: q, mode: "insensitive" } : null;
  return {
    ...(contains && {
      OR: [
        { orderNumber: contains },
        { shippingName: contains },
        { shippingPhone: contains },
        { user: { email: contains } },
        { items: { some: { OR: [{ productName: contains }, { sku: contains }] } } },
      ],
    }),
    ...((from || to) && {
      placedAt: {
        ...(from && { gte: startOfStoreDay(from) }),
        ...(to && { lt: startOfStoreDay(addDays(to, 1)) }),
      },
    }),
  };
}

async function listOrders({ page, limit, sort, status, ...filters }) {
  const base = searchWhere(filters);
  const where = { ...base, ...(status?.length && { status: { in: status } }) };
  const [total, orders, groups] = await Promise.all([
    prisma.order.count({ where }),
    adminReads.order.findMany({
      where,
      orderBy: SORTS[sort],
      skip: (page - 1) * limit,
      take: limit,
      include,
    }),
    // Counts for the tabs follow the search and dates, but not the chosen tab.
    prisma.order.groupBy({ by: ["status"], where: base, _count: { _all: true } }),
  ]);
  return {
    items: orders.map(serialise),
    counts: Object.fromEntries(groups.map((g) => [g.status, g._count._all])),
    pagination: pagination(page, limit, total),
  };
}

async function getOrder(id) {
  const order = await adminReads.order.findUnique({ where: { id }, include });
  if (!order) throw ApiError.notFound("Order not found");
  return serialise(order);
}

async function changeStatus(adminId, id, { from, to }) {
  await prisma.$transaction(async (tx) => {
    const order = await tx.order.findUnique({ where: { id }, include: { items: true } });
    if (!order) throw ApiError.notFound("Order not found");
    if (order.status !== from) {
      throw ApiError.conflict(`This order is now ${order.status.toLowerCase()}. Refresh and try again.`);
    }
    if (!NEXT_STATUSES[from].includes(to)) {
      throw ApiError.conflict(`An order cannot go from ${from.toLowerCase()} to ${to.toLowerCase()}`);
    }

    // The status is checked again in the write, so a customer cancelling at
    // the same moment cannot also win and give the stock back twice.
    const result = await tx.order.updateMany({ where: { id, status: from }, data: { status: to } });
    if (result.count !== 1) throw ApiError.conflict("This order has just changed. Refresh and try again.");

    // Cancelling gives back the reserved stock and coupon use, as a customer's
    // own cancellation does. A return does not: goods are checked first, then
    // the stock is corrected on the product. Payments are never touched here.
    if (to === "CANCELLED") {
      for (const item of order.items) {
        if (!item.variantId) continue;
        await tx.productVariant.updateMany({
          where: { id: item.variantId },
          data: { stock: { increment: item.quantity } },
        });
      }
      if (order.couponCode) {
        await tx.coupon.updateMany({
          where: { code: order.couponCode, usedCount: { gt: 0 } },
          data: { usedCount: { decrement: 1 } },
        });
      }
    }
  }, CHECKOUT_TRANSACTION_OPTIONS);

  logger.info({ audit: "order.status", adminId, orderId: id, before: from, after: to }, "Admin changed an order");
  const changed = await getOrder(id);
  events.orderStatusChanged(changed, from);
  return changed;
}

/** Sets the dates the customer is told. Without dates, the usual ones count again. */
async function setDelivery(adminId, id, dates) {
  const order = await adminReads.order.findUnique({ where: { id }, include });
  if (!order) throw ApiError.notFound("Order not found");
  if (!ON_THE_WAY.includes(order.status)) {
    throw ApiError.conflict("Only a paid order that is not delivered yet has expected delivery dates");
  }
  if (dates) {
    if (dates.to < storeDate()) throw ApiError.badRequest("The last day has already passed");
    const data = { expectedFrom: new Date(`${dates.from}T00:00:00Z`), expectedTo: new Date(`${dates.to}T00:00:00Z`) };
    await prisma.orderDelivery.upsert({ where: { orderId: id }, create: { orderId: id, ...data }, update: data });
  } else {
    await prisma.orderDelivery.deleteMany({ where: { orderId: id } });
  }
  logger.info({ audit: "order.delivery", adminId, orderId: id, after: dates ?? "usual" }, "Admin changed the expected delivery");
  const changed = await getOrder(id);
  const before = serialiseOrder(order).delivery;
  if (before.from !== changed.delivery?.from || before.to !== changed.delivery?.to) events.deliveryChanged(changed);
  return changed;
}

module.exports = { NEXT_STATUSES, listOrders, getOrder, changeStatus, setDelivery };

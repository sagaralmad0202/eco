const prisma = require("../../lib/prisma");
const adminReads = require("../../lib/adminReads");
const logger = require("../../lib/logger");
const live = require("../../lib/live");
const { del, cacheKeys } = require("../../lib/cache");
const ApiError = require("../../utils/ApiError");
const pagination = require("../../utils/pagination");
const publicMediaUrl = require("../../utils/publicMediaUrl");
const { toMoneyString } = require("../../utils/money");
const { deleteAccount } = require("../privacy.service");
const { startOfStoreDay, storeDate, addDays, STORE_TIME_ZONE } = require("../../utils/storeTime");
const { SALE_WHERE, SALE_SQL, STORE_PLACED_AT } = require("./sales.service");

const addressOrder = [{ isDefault: "desc" }, { createdAt: "desc" }];

// Chosen field by field, so a password hash or token can never slip out.
const select = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  avatarUrl: true,
  role: true,
  isActive: true,
  emailVerifiedAt: true,
  createdAt: true,
  addresses: { orderBy: addressOrder },
  _count: { select: { orders: true, reviews: true } },
};

const SORTS = {
  newest: [{ createdAt: "desc" }, { id: "asc" }],
  oldest: [{ createdAt: "asc" }, { id: "asc" }],
  name_asc: [{ fullName: "asc" }, { id: "asc" }],
  orders_desc: [{ orders: { _count: "desc" } }, { id: "asc" }],
};

async function spending(userIds) {
  const rows = await prisma.order.groupBy({
    by: ["userId"],
    where: { ...SALE_WHERE, userId: { in: userIds } },
    _sum: { total: true },
    _count: { _all: true },
  });
  return new Map(rows.map((r) => [r.userId, { spent: r._sum.total, paidOrders: r._count._all }]));
}

function serialise(user, spend) {
  const { _count, addresses, ...rest } = user;
  return {
    ...rest,
    avatarUrl: publicMediaUrl(user.avatarUrl),
    address: addresses[0] ?? null,
    orders: _count.orders,
    reviews: _count.reviews,
    paidOrders: spend?.paidOrders ?? 0,
    spent: toMoneyString(spend?.spent),
  };
}

async function listCustomers({ page, limit, sort, q }) {
  const contains = q ? { contains: q, mode: "insensitive" } : null;
  const where = {
    deletedAt: null,
    AND: [
      // Staff who also shop are customers too.
      { OR: [{ role: "CUSTOMER" }, { orders: { some: {} } }] },
      ...(contains ? [{ OR: [{ fullName: contains }, { email: contains }, { phone: contains }] }] : []),
    ],
  };
  const [total, users] = await Promise.all([
    prisma.user.count({ where }),
    adminReads.user.findMany({ where, orderBy: SORTS[sort], skip: (page - 1) * limit, take: limit, select }),
  ]);
  const spend = await spending(users.map((u) => u.id));
  return {
    items: users.map((u) => serialise(u, spend.get(u.id))),
    pagination: pagination(page, limit, total),
  };
}

/** The last seven days beside the seven before them, day by day, and how many ever bought. */
async function getSummary(now = new Date()) {
  const today = storeDate(now);
  const from = addDays(today, -6);
  const beforeFrom = addDays(today, -13);
  const start = startOfStoreDay(from);
  const beforeStart = startOfStoreDay(beforeFrom);
  const [[totals], signups, buyers] = await Promise.all([
    prisma.$queryRaw`
      SELECT
        (SELECT COUNT(*)::int FROM "users" WHERE "role"::text = 'CUSTOMER' AND "deletedAt" IS NULL) AS total,
        COUNT(DISTINCT o."userId")::int AS "everBought",
        COUNT(DISTINCT o."userId") FILTER (WHERE o."placedAt" >= ${start})::int AS buyers,
        COUNT(DISTINCT o."userId") FILTER (WHERE o."placedAt" >= ${beforeStart} AND o."placedAt" < ${start})::int AS "buyersBefore"
      FROM "orders" o JOIN "users" u ON u."id" = o."userId"
      WHERE ${SALE_SQL} AND u."role"::text = 'CUSTOMER' AND u."deletedAt" IS NULL`,
    prisma.$queryRaw`
      SELECT to_char("createdAt" AT TIME ZONE 'UTC' AT TIME ZONE ${STORE_TIME_ZONE}::text, 'YYYY-MM-DD') AS period,
             COUNT(*)::int AS signups
      FROM "users" WHERE "role"::text = 'CUSTOMER' AND "deletedAt" IS NULL AND "createdAt" >= ${beforeStart}
      GROUP BY 1`,
    prisma.$queryRaw`
      SELECT to_char(${STORE_PLACED_AT}, 'YYYY-MM-DD') AS period, COUNT(DISTINCT o."userId")::int AS buyers,
             COUNT(DISTINCT o."userId") FILTER (WHERE EXISTS (
               SELECT 1 FROM "orders" e WHERE e."userId" = o."userId" AND e."placedAt" < o."placedAt"
                 AND e."status"::text NOT IN ('CANCELLED', 'RETURNED')
                 AND EXISTS (SELECT 1 FROM "payments" ep WHERE ep."orderId" = e."id" AND ep."status"::text = 'PAID')
             ))::int AS returning
      FROM "orders" o JOIN "users" u ON u."id" = o."userId"
      WHERE ${SALE_SQL} AND u."role"::text = 'CUSTOMER' AND u."deletedAt" IS NULL AND o."placedAt" >= ${beforeStart}
      GROUP BY 1`,
  ]);
  const days = new Map();
  for (const row of [...signups, ...buyers]) days.set(row.period, { ...days.get(row.period), ...row });
  const series = Array.from({ length: 14 }, (_, i) => {
    const period = addDays(beforeFrom, i);
    return { signups: 0, buyers: 0, returning: 0, ...days.get(period), period };
  });
  return { ...totals, from, series };
}

async function getCustomer(id) {
  const user = await adminReads.user.findFirst({ where: { id, deletedAt: null }, select });
  if (!user) throw ApiError.notFound("Customer not found");
  const [spend, orders, statuses] = await Promise.all([
    spending([id]),
    adminReads.order.findMany({
      where: { userId: id },
      orderBy: { placedAt: "desc" },
      take: 20,
      select: {
        id: true,
        orderNumber: true,
        status: true,
        total: true,
        placedAt: true,
        _count: { select: { items: true } },
      },
    }),
    prisma.order.groupBy({ by: ["status"], where: { userId: id }, _count: { _all: true } }),
  ]);
  return {
    ...serialise(user, spend.get(id)),
    addresses: user.addresses,
    orderCounts: Object.fromEntries(statuses.map((s) => [s.status, s._count._all])),
    recentOrders: orders.map(({ _count, ...o }) => ({
      ...o,
      total: toMoneyString(o.total),
      items: _count.items,
    })),
  };
}

/** The email is how they sign in, so only the customer can change it. */
async function updateCustomer(adminId, id, changes) {
  const user = await prisma.user.findFirst({ where: { id, deletedAt: null }, select: { role: true } });
  if (!user) throw ApiError.notFound("Customer not found");
  if (user.role === "ADMIN") throw ApiError.conflict("This is an admin account. Change it on the account page.");
  try {
    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id }, data: changes });
      // Switched off means signed out everywhere, now.
      if (changes.isActive === false) await tx.refreshToken.deleteMany({ where: { userId: id } });
    });
  } catch (err) {
    if (err.code === "P2002") throw ApiError.conflict("Another account already uses this phone number");
    throw err;
  }
  if (changes.isActive === false) live.disconnectUser(id);
  del(cacheKeys.userProfile(id)).catch(() => {});
  logger.info({ audit: "customer.update", adminId, customerId: id, fields: Object.keys(changes) }, "Admin edited a customer");
  return getCustomer(id);
}

async function deleteCustomer(adminId, id) {
  await deleteAccount(id, { adminId });
}

module.exports = { listCustomers, getSummary, getCustomer, updateCustomer, deleteCustomer };

// A small stand-in for the database: enough of Prisma for notifications, with
// the real rules (unique key per person, filters, order), so the tests check
// what the service does and not which calls it makes.
const { randomUUID } = require("crypto");

const RULES = {
  in: (value, list) => list.includes(value),
  notIn: (value, list) => !list.includes(value),
  equals: (value, wanted) => value === wanted,
  not: (value, other) => value !== other,
  lt: (value, limit) => value < limit,
};
const fits = (value, rule) => {
  if (rule === undefined) return true;
  if (rule === null || typeof rule !== "object" || rule instanceof Date) return value === rule;
  return Object.entries(rule).every(([name, wanted]) => {
    if (!RULES[name]) throw new Error(`The stand-in does not know ${JSON.stringify(rule)}`);
    return RULES[name](value, wanted);
  });
};
const matches = (row, where = {}) => Object.entries(where).every(([key, rule]) => fits(row[key], rule));

module.exports = function notificationStore() {
  const db = { users: [], notifications: [], preferences: [] };
  let clock = Date.parse("2026-12-24T06:00:00Z");
  const withActor = (row) => ({ ...row, actor: db.users.find((u) => u.id === row.actorId) ?? null });

  const prisma = {
    $transaction: (work) => (Array.isArray(work) ? Promise.all(work) : work(prisma)),
    user: {
      findMany: async ({ where }) => db.users.filter((u) => matches(u, where)),
      findUnique: async ({ where }) => db.users.find((u) => u.id === where.id) ?? null,
    },
    notificationPreference: {
      findMany: async ({ where }) => db.preferences.filter((p) => matches(p, where)),
      upsert: async ({ where: { userId_category: key }, create, update }) => {
        const row = db.preferences.find((p) => matches(p, key));
        if (row) return Object.assign(row, update);
        db.preferences.push({ ...create });
        return create;
      },
    },
    notification: {
      createManyAndReturn: async ({ data }) =>
        data.flatMap((d) => {
          const row = { readAt: null, emailedAt: null, dedupeKey: null, actionUrl: null, ...d };
          row.dedupeKey ??= null;
          row.id ??= randomUUID();
          row.createdAt = new Date((clock += 1000));
          const twice = db.notifications.some(
            (n) => row.dedupeKey && n.userId === row.userId && n.dedupeKey === row.dedupeKey,
          );
          if (twice) return [];
          db.notifications.push(row);
          return [withActor(row)];
        }),
      findMany: async ({ where, orderBy, skip = 0, take = 100 }) => {
        const way = orderBy[0].createdAt === "asc" ? 1 : -1;
        return db.notifications
          .filter((n) => matches(n, where))
          .sort((a, b) => way * (a.createdAt - b.createdAt))
          .slice(skip, skip + take)
          .map(withActor);
      },
      findFirst: async ({ where }) => {
        const row = db.notifications.find((n) => matches(n, where));
        return row ? withActor(row) : null;
      },
      findUnique: async ({ where }) => db.notifications.find((n) => n.id === where.id) ?? null,
      count: async ({ where }) => db.notifications.filter((n) => matches(n, where)).length,
      groupBy: async ({ by, where }) => {
        const rows = db.notifications.filter((n) => matches(n, where));
        const groups = Object.groupBy(rows, (row) => JSON.stringify(by.map((field) => row[field])));
        return Object.values(groups).map((group) => ({
          ...Object.fromEntries(by.map((field) => [field, group[0][field]])),
          _count: { _all: group.length },
        }));
      },
      updateMany: async ({ where, data }) => {
        const rows = db.notifications.filter((n) => matches(n, where));
        rows.forEach((row) => Object.assign(row, data));
        return { count: rows.length };
      },
      deleteMany: async ({ where }) => {
        const before = db.notifications.length;
        db.notifications = db.notifications.filter((n) => !matches(n, where));
        return { count: before - db.notifications.length };
      },
    },
    productVariant: { findMany: jest.fn(async () => []) },
    order: { findUnique: jest.fn() },
  };

  const addUser = (user = {}) => {
    const row = {
      id: randomUUID(),
      email: `${db.users.length}@example.com`,
      fullName: "Asha Rao",
      role: "CUSTOMER",
      isActive: true,
      emailVerifiedAt: new Date(),
      avatarUrl: null,
      ...user,
    };
    db.users.push(row);
    return row;
  };
  const reset = () => Object.assign(db, { users: [], notifications: [], preferences: [] });
  return { db, prisma, addUser, reset };
};

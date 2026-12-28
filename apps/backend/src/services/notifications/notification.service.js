const { randomUUID } = require("crypto");

const prisma = require("../../lib/prisma");
const logger = require("../../lib/logger");
const live = require("../../lib/live");
const { enqueue } = require("../../lib/jobQueue");
const ApiError = require("../../utils/ApiError");
const pagination = require("../../utils/pagination");
const publicMediaUrl = require("../../utils/publicMediaUrl");
const { CATEGORIES, EVENTS, APPS, categoriesFor, hiddenIn } = require("./catalogue");
const { emailFor } = require("./email");

// The one place that writes, reads and sends notifications. Every function
// that serves a request takes the signed-in user's id from the server and puts
// it in the query itself, so nobody can reach another person's notifications:
// for them they do not exist.

const KEEP_DAYS = 180;
const MASTER = "all";
// Mail servers are sometimes away for a while: 1, 2, 4, 8 and 16 minutes.
const EMAIL_RETRIES = { retryLimit: 5, retryDelay: 60, retryBackoff: true };

const include = { actor: { select: { fullName: true, avatarUrl: true } } };

function serialise(n) {
  return {
    id: n.id,
    event: n.event,
    type: n.type,
    category: n.category,
    app: CATEGORIES[n.category]?.app ?? null,
    title: n.title,
    message: n.message,
    actionUrl: n.actionUrl,
    metadata: n.metadata,
    entity: n.entityType ? { type: n.entityType, id: n.entityId } : null,
    actor: n.actor ? { name: n.actor.fullName, avatarUrl: publicMediaUrl(n.actor.avatarUrl) } : null,
    isRead: Boolean(n.readAt),
    readAt: n.readAt,
    createdAt: n.createdAt,
  };
}

// ------------------------------ preferences ------------------------------

/** What somebody gets for a category: { inApp, email }, from their saved rows. */
function wanted(rows, categoryId) {
  const category = CATEGORIES[categoryId];
  if (category.locked) return { inApp: true, email: true };
  const all = rows.find((r) => r.category === MASTER);
  const own = rows.find((r) => r.category === categoryId);
  return {
    inApp: (all?.inApp ?? true) && (own?.inApp ?? true),
    email: (all?.email ?? true) && (own?.email ?? category.email ?? true),
  };
}

async function getPreferences(user, app) {
  const rows = await prisma.notificationPreference.findMany({ where: { userId: user.id } });
  const find = (id) => rows.find((r) => r.category === id);
  return {
    inApp: find(MASTER)?.inApp ?? true,
    email: find(MASTER)?.email ?? true,
    // Without a verified address no email is sent, whatever is switched on.
    emailVerified: Boolean(user.emailVerifiedAt),
    categories: categoriesFor(user.role, app).map(({ id, label, hint, locked = false, email = true }) => ({
      id,
      label,
      hint,
      locked,
      inApp: locked || (find(id)?.inApp ?? true),
      email: locked || (find(id)?.email ?? email),
    })),
  };
}

async function updatePreferences(user, { inApp, email, categories = [] }, app) {
  const current = await getPreferences(user, app);
  const changes = [];
  if (inApp !== undefined || email !== undefined) {
    changes.push({ category: MASTER, inApp: inApp ?? current.inApp, email: email ?? current.email });
  }
  for (const change of categories) {
    const known = current.categories.find((c) => c.id === change.id);
    if (!known) throw ApiError.badRequest("This kind of notification does not exist");
    if (known.locked) throw ApiError.badRequest(`${known.label} cannot be switched off`);
    changes.push({ category: known.id, inApp: change.inApp ?? known.inApp, email: change.email ?? known.email });
  }
  // All or nothing, so the page never shows half of what was saved.
  await prisma.$transaction(
    changes.map(({ category, ...data }) =>
      prisma.notificationPreference.upsert({
        where: { userId_category: { userId: user.id, category } },
        create: { userId: user.id, category, ...data },
        update: data,
      }),
    ),
  );
  return getPreferences(user, app);
}

// -------------------------------- creating --------------------------------

/**
 * Tells people about an event: writes it, shows it live and sends the email,
 * each as far as that person wants it.
 *
 * @param {string} event - a key of EVENTS
 * @param {{ userId: string } | { role: "ADMIN" }} to
 * @param {object} content
 * @param {string} content.title
 * @param {string} content.message
 * @param {string | ((user) => string)} [content.actionUrl] - a path in the reader's app
 * @param {{ type: string, id: string }} [content.entity]
 * @param {string} [content.actorId] - who caused it; only for admins, who may see names
 * @param {string} [content.dedupeKey] - the same key is written once per person
 * @param {object} [content.metadata]
 * @param {object} [content.mail] - more for the email: steps, rows, paragraphs, buttonLabel
 * @returns {Promise<number>} how many people were told
 */
async function create(event, to, content) {
  const kind = EVENTS[event];
  if (!kind) throw new Error(`Unknown notification event: ${event}`);

  const people = await prisma.user.findMany({
    where: { ...(to.userId ? { id: to.userId } : { role: to.role }), isActive: true },
    select: { id: true, role: true, emailVerifiedAt: true },
  });
  if (!people.length) return 0;

  const saved = await prisma.notificationPreference.findMany({
    where: { userId: { in: people.map((p) => p.id) }, category: { in: [MASTER, kind.category] } },
  });

  const plans = new Map();
  for (const person of people) {
    const want = wanted(
      saved.filter((row) => row.userId === person.id),
      kind.category,
    );
    const email = want.email && Boolean(person.emailVerifiedAt);
    if (!want.inApp && !email) continue;
    const actionUrl = typeof content.actionUrl === "function" ? content.actionUrl(person) : content.actionUrl;
    plans.set(person.id, { role: person.role, email, inApp: want.inApp, actionUrl: actionUrl ?? null });
  }
  if (!plans.size) return 0;

  // The unique key on (userId, dedupeKey) decides, not a look beforehand: two
  // servers handling the same event at once still write it only once. What was
  // already there is not returned, so it is not sent again either.
  const created = await prisma.notification.createManyAndReturn({
    data: [...plans].map(([userId, plan]) => ({
      id: randomUUID(),
      userId,
      event,
      type: kind.type,
      category: kind.category,
      title: content.title,
      message: content.message,
      actionUrl: plan.actionUrl,
      metadata: content.metadata,
      entityType: content.entity?.type,
      entityId: content.entity?.id,
      actorId: content.actorId,
      dedupeKey: content.dedupeKey,
      inApp: plan.inApp,
    })),
    skipDuplicates: true,
    include,
  });

  const unread = await unreadEverywhere(created.filter((row) => row.inApp).map((row) => row.userId));
  await Promise.all(
    created.map(async (row) => {
      const plan = plans.get(row.userId);
      if (row.inApp) {
        live.publish(row.userId, {
          type: "notification",
          notification: serialise(row),
          ...unread.get(row.userId),
        });
      }
      if (plan.email) {
        const jobId = await enqueue(
          "send-email",
          {
            type: "notification",
            notificationId: row.id,
            userId: row.userId,
            mail: emailFor(row, plan.role, content.mail),
          },
          EMAIL_RETRIES,
        );
        if (!jobId) logger.warn({ notificationId: row.id, event }, "Notification email was not queued");
      }
    }),
  );
  logger.info({ event, people: created.length }, "Notification sent");
  return created.length;
}

/** Lets an event be announced again, after what it announced was undone. */
async function forget(userId, dedupeKeys) {
  await prisma.notification.updateMany({
    where: { userId, dedupeKey: { in: dedupeKeys } },
    data: { dedupeKey: null },
  });
}

// --------------------------------- reading ---------------------------------

/**
 * What one person sees in one app. An admin who also shops would otherwise read
 * about each of their own orders twice. Without `app`: everything.
 */
const seen = (userId, app) => ({
  userId,
  inApp: true,
  ...(app && { category: { notIn: hiddenIn(app) } }),
});

const unreadCount = (userId, app) => prisma.notification.count({ where: { ...seen(userId, app), readAt: null } });

/**
 * For the live connection, which serves the tabs of both apps.
 * @returns {Promise<Map<string, { unread: number, unreadIn: object }>>} per person, from one query for all of them
 */
async function unreadEverywhere(userIds) {
  if (!userIds.length) return new Map();
  const groups = await prisma.notification.groupBy({
    by: ["userId", "category"],
    where: { userId: { in: userIds }, inApp: true, readAt: null },
    _count: { _all: true },
  });
  const count = (userId, hidden = []) =>
    groups
      .filter((group) => group.userId === userId && !hidden.includes(group.category))
      .reduce((sum, group) => sum + group._count._all, 0);
  return new Map(
    userIds.map((id) => [
      id,
      { unread: count(id), unreadIn: Object.fromEntries(APPS.map((app) => [app, count(id, hiddenIn(app))])) },
    ]),
  );
}

async function list(userId, { app, page, limit, status, type, category, sort }) {
  const own = seen(userId, app);
  const where = {
    ...own,
    ...(status === "unread" && { readAt: null }),
    ...(status === "read" && { readAt: { not: null } }),
    ...(type && { type }),
    ...(category && { category: { ...own.category, equals: category } }),
  };
  const direction = sort === "oldest" ? "asc" : "desc";
  const [items, total, unread] = await Promise.all([
    prisma.notification.findMany({
      where,
      include,
      orderBy: [{ createdAt: direction }, { id: direction }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.notification.count({ where }),
    unreadCount(userId, app),
  ]);
  return { items: items.map(serialise), unread, pagination: pagination(page, limit, total) };
}

async function get(userId, id) {
  const row = await prisma.notification.findFirst({ where: { id, userId, inApp: true }, include });
  if (!row) throw ApiError.notFound("Notification not found");
  return serialise(row);
}

// --------------------------------- changing ---------------------------------

/** After every change: the new count, also for the person's other open tabs. */
async function changed(userId, app) {
  const news = (await unreadEverywhere([userId])).get(userId);
  live.publish(userId, { type: "changed", ...news });
  return { unread: app ? news.unreadIn[app] : news.unread };
}

async function setRead(userId, id, read, app) {
  // Reading it twice keeps the first time.
  const { count } = await prisma.notification.updateMany({
    where: { id, userId, inApp: true, readAt: read ? null : { not: null } },
    data: { readAt: read ? new Date() : null },
  });
  const notification = await get(userId, id);
  return { notification, ...(count ? await changed(userId, app) : { unread: await unreadCount(userId, app) }) };
}

async function markAllRead(userId, app) {
  const { count } = await prisma.notification.updateMany({
    where: { ...seen(userId, app), readAt: null },
    data: { readAt: new Date() },
  });
  return { updated: count, ...(await changed(userId, app)) };
}

async function remove(userId, id, app) {
  const { count } = await prisma.notification.deleteMany({ where: { id, userId, inApp: true } });
  if (!count) throw ApiError.notFound("Notification not found");
  return changed(userId, app);
}

async function clear(userId, app) {
  const { count } = await prisma.notification.deleteMany({ where: seen(userId, app) });
  return { deleted: count, ...(await changed(userId, app)) };
}

/** Housekeeping: old notifications say nothing any more. */
async function pruneOld(now = new Date()) {
  const { count } = await prisma.notification.deleteMany({
    where: { createdAt: { lt: new Date(now.getTime() - KEEP_DAYS * 24 * 60 * 60 * 1000) } },
  });
  if (count) logger.info({ count }, "Removed old notifications");
  return count;
}

module.exports = {
  create,
  forget,
  list,
  get,
  unreadCount,
  setRead,
  markAllRead,
  remove,
  clear,
  getPreferences,
  updatePreferences,
  pruneOld,
};

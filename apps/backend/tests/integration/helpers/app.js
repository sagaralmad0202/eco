const request = require("supertest");
const { PrismaClient } = require("@prisma/client");
const { PrismaClient: JoinedClient } = require("../../../node_modules/.prisma/admin-reads");
const { withReconnect } = require("../../../src/lib/reconnect");

// The app takes these instead of making its own (lib/prisma.js, lib/adminReads.js).
// They report every statement they send, so a test can count them.
const statements = [];
function listening(Client, options) {
  const client = new Client({ log: [{ emit: "event", level: "query" }] });
  client.$on("query", ({ query }) => statements.push(query));
  return withReconnect(client, options);
}
const prisma = (globalThis.__prisma = listening(PrismaClient));
globalThis.__adminReads = listening(JoinedClient, { onlyReads: true });

const app = require("../../../src/app");
const { settled } = require("../../../src/services/notifications/events");
const { signAccessToken } = require("../../../src/utils/jwt");
const redis = require("../../../src/lib/redis");

const MARK = "SELECT 'mark'";
// The brackets of a transaction, and what the pool asks by itself when it hands
// out a connection again after 15 seconds.
const NOT_COUNTED = /^(BEGIN|COMMIT|ROLLBACK|SAVEPOINT|RELEASE|DEALLOCATE|SELECT 1$|SELECT 'mark'$)/i;

/** Waits for the reports of everything sent so far. They keep their order, but can arrive after the answer. */
async function allReported() {
  await settled(); // notifications are written after the answer
  const marks = () => statements.filter((sql) => sql === MARK).length;
  const clients = [prisma, globalThis.__adminReads];
  const expected = marks() + clients.length;
  await Promise.all(clients.map((client) => client.$queryRaw`SELECT 'mark'`));
  while (marks() < expected) await new Promise(setImmediate);
}

/** What the database was asked while `action` ran. */
async function statementsOf(action) {
  await allReported();
  statements.length = 0;
  const result = await action();
  await allReported();
  const sent = statements.filter((sql) => !NOT_COUNTED.test(sql));
  // How each one begins. Comparing these shows which one is too many.
  const kinds = sent.map((sql) => sql.trim().slice(0, 60));
  return { result, statements: sent, kinds, count: sent.length };
}

/** Returns as soon as some statement waits for a row that another transaction holds. */
async function somebodyWaits() {
  for (const end = Date.now() + 5000; Date.now() < end; ) {
    const [{ waiting }] = await prisma.$queryRaw`
      SELECT count(*)::int AS "waiting" FROM pg_stat_activity
      WHERE datname = current_database() AND wait_event_type = 'Lock'`;
    if (waiting) return;
  }
  throw new Error("Nothing is waiting for a lock");
}

/** Everything a test wrote is gone, also jobs that nobody did yet; the tables stay. */
async function emptyDatabase() {
  await settled(); // a notification still being written would lock against this
  await prisma.$executeRaw`
    DO $$ BEGIN
      EXECUTE (
        SELECT 'TRUNCATE ' || string_agg(format('%I.%I', schemaname, tablename), ', ') || ' CASCADE'
        FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
      );
      IF to_regclass('pgboss.job') IS NOT NULL THEN
        DELETE FROM pgboss.job;
      END IF;
    END $$`;
}

/** Requests as this person, the way the mobile app sends them. Without a person: as a visitor. */
function as(user, server = app) {
  const token = user && signAccessToken(user);
  const send = (method) => (path) => {
    const sent = request(server)[method](`/api${path}`);
    return token ? sent.set("Authorization", `Bearer ${token}`) : sent;
  };
  return Object.fromEntries(["get", "post", "put", "patch", "delete"].map((method) => [method, send(method)]));
}

async function closeConnections() {
  await Promise.all([prisma.$disconnect(), globalThis.__adminReads.$disconnect(), redis.closeRedis()]);
}

module.exports = {
  app,
  as,
  prisma,
  joinedReads: globalThis.__adminReads,
  statementsOf,
  somebodyWaits,
  emptyDatabase,
  closeConnections,
};

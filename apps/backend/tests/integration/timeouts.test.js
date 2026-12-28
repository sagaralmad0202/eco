const { Prisma, PrismaClient } = require("@prisma/client");
const { classify } = require("../../src/middleware/errorHandler");

const clientWith = (setting) =>
  new PrismaClient({ datasourceUrl: `${process.env.DATABASE_URL}?${setting}`, log: [] });
const TRY_AGAIN = { statusCode: 503, code: "DATABASE_UNAVAILABLE" };

test("who waits too long for a free connection is told to come back", async () => {
  const prisma = clientWith("pool_timeout=1&connection_limit=1");
  // A query only starts once somebody asks for its result.
  const slow = prisma.$queryRaw`SELECT 1 AS done FROM pg_sleep(1.5)`.then(() => {});
  await new Promise((resolve) => setTimeout(resolve, 200));
  const err = await prisma.$queryRaw`SELECT 1`.catch((error) => error);
  expect(classify(err)).toMatchObject(TRY_AGAIN);
  await slow;
  await prisma.$disconnect();
});

test("so is one whose query was stopped, was in a deadlock, or whose transaction took too long", async () => {
  const prisma = clientWith("connection_limit=2");
  const stopped = await prisma
    .$transaction([
      prisma.$executeRaw`SET LOCAL statement_timeout = 50`,
      prisma.$queryRaw`SELECT 1 AS done FROM pg_sleep(5)`,
    ])
    .catch((error) => error);
  expect(classify(stopped)).toMatchObject(TRY_AGAIN);
  expect(await prisma.$queryRaw`SELECT 1 AS done`).toEqual([{ done: 1 }]);

  // Two transactions that each wait for the lock of the other.
  const both = [];
  const meet = () => new Promise((resolve) => both.push(resolve) === 2 && both.forEach((go) => go()));
  const lock = (first, second) =>
    prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 AS n FROM pg_advisory_xact_lock(${first}::int)`;
      await meet();
      await tx.$queryRaw`SELECT 1 AS n FROM pg_advisory_xact_lock(${second}::int)`;
    });
  const results = await Promise.allSettled([lock(1, 2), lock(2, 1)]);
  const [deadlock] = results.filter(({ status }) => status === "rejected");
  expect(classify(deadlock.reason)).toMatchObject(TRY_AGAIN);

  const late = await prisma
    .$transaction((tx) => tx.$queryRaw`SELECT 1 AS n FROM pg_sleep(0.5)`.then(() => tx.user.count()), { timeout: 100 })
    .catch((error) => error);
  expect(classify(late)).toMatchObject(TRY_AGAIN);
  await prisma.$disconnect();
});

test("so is one for whom the database has no connection left", async () => {
  const owner = clientWith("connection_limit=1");
  const url = new URL(process.env.DATABASE_URL);
  // Somebody who may have a single connection. The name holds for the whole server, so it is that of this database.
  url.username = url.password = `${url.pathname.slice(1)}_guest`;
  const guest = `"${url.username}"`;
  await owner.$executeRaw(Prisma.raw(`DROP ROLE IF EXISTS ${guest}`));
  await owner.$executeRaw(Prisma.raw(`CREATE ROLE ${guest} LOGIN PASSWORD '${url.password}' CONNECTION LIMIT 1`));

  const prisma = new PrismaClient({ datasourceUrl: `${url}?connection_limit=3`, log: [] });
  const slow = prisma.$queryRaw`SELECT 1 AS done FROM pg_sleep(1)`.then(() => {});
  await new Promise((resolve) => setTimeout(resolve, 200));
  const errors = await Promise.all(
    [() => prisma.user.count(), () => prisma.$queryRaw`SELECT 1`, () => prisma.$transaction(async () => {})].map((ask) =>
      ask().catch((error) => error),
    ),
  );
  expect(errors.map(classify)).toMatchObject([TRY_AGAIN, TRY_AGAIN, TRY_AGAIN]);

  await slow;
  await prisma.$disconnect();
  await owner.$executeRaw(Prisma.raw(`DROP ROLE ${guest}`));
  await owner.$disconnect();
});

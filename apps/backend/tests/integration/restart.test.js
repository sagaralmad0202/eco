const { PrismaClient } = require("@prisma/client");

const url = process.env.DATABASE_URL;
// Otherwise the number of processor cores decides how many connections the app opens.
process.env.DATABASE_URL = `${url}?connection_limit=8`;
const { as, prisma, joinedReads, emptyDatabase, closeConnections } = require("./helpers/app");
const { createUser, createAddress, createProduct, fillCart, key } = require("./helpers/data");
const { dropDeadConnections } = require("../../src/lib/reconnect");

const outside = new PrismaClient({ datasourceUrl: `${url}?connection_limit=1`, log: [] });

/** What a restart of the database does: all connections are gone, also those nobody is using. */
async function restartDatabase() {
  // Six of the shop's connections and six of the admin's are open and idle.
  const busy = (client) => Array.from({ length: 6 }, () => client.$queryRaw`SELECT 1 AS n FROM pg_sleep(0.1)`);
  await Promise.all([...busy(prisma), ...busy(joinedReads)]);
  const [{ ended }] = await outside.$queryRaw`
    SELECT count(pg_terminate_backend(pid))::int AS ended FROM pg_stat_activity
    WHERE datname = current_database() AND pid <> pg_backend_pid()`;
  expect(ended).toBeGreaterThanOrEqual(12);
  await new Promise((resolve) => setTimeout(resolve, 100));
}

beforeEach(emptyDatabase);
afterAll(() => Promise.all([closeConnections(), outside.$disconnect()]));

test("a customer can order right after the database restarted", async () => {
  const user = await createUser();
  const address = await createAddress(user);
  const { variants } = await createProduct();
  await fillCart(user, [[variants[0], 1]]);

  await restartDatabase();
  const ordered = await as(user).post("/orders").set("Idempotency-Key", key()).send({ addressId: address.id });
  expect(ordered.status).toBe(201);
  expect(await prisma.order.count()).toBe(1);
});

test("the shop, the admin site and the health check go on as if nothing had happened", async () => {
  const product = await createProduct();
  const admin = await createUser({ role: "ADMIN" });
  const today = new Date().toISOString().slice(0, 10);
  for (const [user, path] of [
    [undefined, "/health"],
    [undefined, `/products/${product.slug}`],
    [undefined, "/products?page=1"],
    [admin, `/admin/dashboard?from=${today}&to=${today}`],
  ]) {
    await restartDatabase();
    const answers = await Promise.all(Array.from({ length: 4 }, () => as(user).get(path)));
    expect([path, ...answers.map(({ status }) => status)]).toEqual([path, 200, 200, 200, 200]);
  }
});

test("a write that met a dead connection is not repeated, but the next one works", async () => {
  const user = await createUser();
  await restartDatabase();
  const rename = (fullName) => prisma.user.update({ where: { id: user.id }, data: { fullName } });
  const lost = await rename("Asha").catch((error) => error);
  expect(lost.code).toBe("P1017");
  await dropDeadConnections(prisma);
  expect(await rename("Ravi")).toMatchObject({ fullName: "Ravi" });
});

// Two API servers and a worker on one database: nothing a customer needs may
// live inside one of them.
const request = require("supertest");
const { as, prisma, somebodyWaits, emptyDatabase, closeConnections } = require("./helpers/app");
const { PASSWORD, createUser, createAddress, createProduct, fillCart, stockOf, expectOrders, key } = require("./helpers/data");
const { startServer, startProcess, startMailServer, killAll } = require("./helpers/server");

let a;
let b;
let post;
beforeAll(async () => {
  await emptyDatabase();
  post = await startMailServer();
  // They only put emails into the queue; the worker of the last test sends them.
  const env = { ...post.env, RUN_JOBS: "false", SHUTDOWN_DELAY_SECONDS: "1" };
  [a, b] = await Promise.all([startServer(env), startServer(env)]);
});
afterAll(async () => {
  killAll();
  post.close();
  await closeConnections();
});

const customer = async () => {
  const user = await createUser();
  return { user, address: await createAddress(user) };
};

test("who signs in on one server is signed in on the other, and stays so", async () => {
  const user = await createUser();
  const signedIn = await request(a.url).post("/api/auth/login").send({ email: user.email, password: PASSWORD });
  expect(signedIn.status).toBe(200);
  const cookies = signedIn.headers["set-cookie"].map((cookie) => cookie.split(";")[0]).join("; ");
  const me = await request(b.url).get("/api/auth/me").set("Cookie", cookies);
  expect(me.body.data.user.email).toBe(user.email);

  const refreshToken = signedIn.body.data.refreshToken;
  const renewed = await request(b.url).post("/api/auth/refresh").send({ refreshToken });
  expect(renewed.status).toBe(200);
  // Used up on one server is used up on the other.
  expect((await request(a.url).post("/api/auth/refresh").send({ refreshToken })).status).toBe(401);
});

test("a visitor's cart is the same on both", async () => {
  const { variants } = await createProduct();
  const added = await request(a.url).post("/api/cart/items").send({ variantId: variants[0].id, quantity: 2 });
  expect(added.status).toBe(201);
  const cookie = added.headers["set-cookie"].map((c) => c.split(";")[0]).join("; ");
  const cart = await request(b.url).get("/api/cart").set("Cookie", cookie);
  expect(cart.body.data.items).toMatchObject([{ quantity: 2 }]);
});

test("one click that reaches both servers makes one order", async () => {
  const { user, address } = await customer();
  const { variants } = await createProduct({ sizes: [{ stock: 10 }] });
  await fillCart(user, [[variants[0], 1]]);
  const once = key();
  const order = ({ url }) =>
    as(user, url).post("/orders").set("Idempotency-Key", once).send({ addressId: address.id });
  const answers = await Promise.all([order(a), order(b)]);
  // The second one is told to wait, or gets the answer of the first.
  expect(answers.some(({ status }) => status === 201)).toBe(true);
  expect(answers.every(({ status }) => [201, 409].includes(status))).toBe(true);
  expect(await prisma.order.count({ where: { userId: user.id } })).toBe(1);
  expect(await stockOf(variants[0])).toBe(9);
});

test("the last piece is sold once", async () => {
  const buyers = await Promise.all([customer(), customer(), customer(), customer()]);
  const { variants } = await createProduct({ sizes: [{ stock: 1 }] });
  for (const { user } of buyers) await fillCart(user, [[variants[0], 1]]);
  const answers = await Promise.all(
    buyers.map(({ user, address }, i) =>
      as(user, [a, b][i % 2].url).post("/orders").set("Idempotency-Key", key()).send({ addressId: address.id }),
    ),
  );
  expectOrders(answers, 1);
  expect(await stockOf(variants[0])).toBe(0);
});

test("health: alive and ready, and the full page says what this server does", async () => {
  expect((await request(a.url).get("/api/health/live")).body).toMatchObject({ status: "alive" });
  expect((await request(a.url).get("/api/health/ready")).body).toMatchObject({ status: "ready" });
  await a.logged("pg-boss started");
  const { status, body } = await request(a.url).get("/api/health");
  expect(status).toBe(200);
  expect(body).toMatchObject({ status: "healthy", database: "connected", jobQueue: "running", outsideServices: {} });
});

test("a worker of its own sends the emails that the servers put into the queue", async () => {
  const email = "new.customer@example.test";
  const registered = await request(a.url)
    .post("/api/auth/register")
    .send({ email, password: PASSWORD, fullName: "Asha Rao", acceptPrivacy: true, confirmAdult: true });
  expect(registered.status).toBe(201);
  expect(post.mails).toHaveLength(0);

  const worker = startProcess("worker.js", post.env);
  const line = await worker.logged("Email sent successfully");
  expect(post.mails.filter((mail) => mail.includes(`To: ${email}`))).toHaveLength(1);
  // The request on server A and the work of the worker can be found by one id.
  expect(line).toMatchObject({ service: "eco-worker", requestId: registered.headers["x-request-id"] });
  expect(await worker.stop()).toBe(0);
  for (const { lines } of [a, b]) expect(lines.some(({ msg }) => msg.includes("Worker registered"))).toBe(false);
});

test("a server that is told to stop finishes what it is doing, and says no to new visitors", async () => {
  const { user, address } = await customer();
  const { variants } = await createProduct();
  await fillCart(user, [[variants[0], 1]]);

  let release;
  const held = new Promise((resolve) => (release = resolve));
  let locked;
  const isLocked = new Promise((resolve) => (locked = resolve));
  // An order that takes a while, because somebody else is changing the stock.
  const other = prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT 1 AS n FROM product_variants WHERE id = ${variants[0].id}::uuid FOR UPDATE`;
      locked();
      await held;
    },
    { timeout: 10_000 },
  );
  await isLocked;
  const ordering = as(user, a.url).post("/orders").set("Idempotency-Key", key()).send({ addressId: address.id }).then((r) => r);
  await somebodyWaits();

  const stopped = a.stop();
  await a.logged("Shutting down");
  const ready = await request(a.url).get("/api/health/ready");
  expect([ready.status, ready.body.status]).toEqual([503, "stopping"]);
  // Until the load balancer has noticed, its requests are still answered.
  expect((await request(a.url).get("/api/products")).status).toBe(200);
  await new Promise((resolve) => setTimeout(resolve, 1200));
  await expect(request(a.url).get("/api/products")).rejects.toThrow(/ECONNREFUSED/);

  release();
  await other;
  expect((await ordering).status).toBe(201);
  const answeredAt = Date.now();
  expect(await stopped).toBe(0);
  expect(Date.now() - answeredAt).toBeLessThan(4000);
  expect(a.lines.at(-1).msg).toBe("Closed cleanly");
  // The other one goes on.
  expect((await request(b.url).get("/api/health/ready")).status).toBe(200);
});

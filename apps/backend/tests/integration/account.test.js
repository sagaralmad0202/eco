const { as, prisma, statementsOf, emptyDatabase, closeConnections } = require("./helpers/app");
const { createUser, createProduct } = require("./helpers/data");
const notifications = require("../../src/services/notifications/notification.service");

beforeEach(emptyDatabase);
afterAll(closeConnections);

describe("the wishlist", () => {
  const save = (user, product) => as(user).post("/wishlist/items").send({ productId: product.id });
  const toggle = (user, product) => as(user).post("/wishlist/toggle").send({ productId: product.id });

  test("comes whole, or page by page when asked", async () => {
    const user = await createUser();
    const products = [];
    for (let i = 0; i < 5; i += 1) products.push(await createProduct());
    for (const product of products) await save(user, product);
    const ids = ({ body }) => body.data.map((entry) => entry.product.id);
    const newestFirst = products.map(({ id }) => id).reverse();

    const whole = await as(user).get("/wishlist");
    expect(ids(whole)).toEqual(newestFirst);
    expect(whole.body).not.toHaveProperty("pagination");

    const pages = [await as(user).get("/wishlist?page=1&limit=2"), await as(user).get("/wishlist?page=3&limit=2")];
    expect(pages.map(ids)).toEqual([newestFirst.slice(0, 2), newestFirst.slice(4)]);
    expect(pages[0].body.pagination).toEqual({ page: 1, limit: 2, total: 5, totalPages: 3, hasNext: true, hasPrev: false });
    expect((await as(user).get("/wishlist?limit=1000")).status).toBe(422);
  });

  test("saves a product once, also when the heart is tapped twice at the same moment", async () => {
    const user = await createUser();
    const product = await createProduct();
    expect((await Promise.all([save(user, product), save(user, product)])).map(({ status }) => status)).toEqual([201, 201]);
    expect(await prisma.wishlist.count()).toBe(1);

    expect((await toggle(user, product)).body).toMatchObject({ saved: false, data: [] });
    expect((await toggle(user, product)).body).toMatchObject({ saved: true, data: [{ product: { id: product.id } }] });
    expect(await prisma.wishlist.count()).toBe(1);
  });
});

describe("notifications", () => {
  const tellAdmins = (dedupeKey) =>
    notifications.create(
      "shop.order_new",
      { role: "ADMIN" },
      { title: "New order", message: "Two shirts for Bengaluru.", actionUrl: "/orders", dedupeKey },
    );

  test("are counted for ten people with one question", async () => {
    const admins = [await createUser({ role: "ADMIN" })];
    const counted = async () =>
      (await statementsOf(tellAdmins)).statements.filter((sql) => /COUNT\(/i.test(sql)).length;
    expect(await counted()).toBe(1);

    for (let i = 0; i < 9; i += 1) admins.push(await createUser({ role: "ADMIN" }));
    expect(await counted()).toBe(1);
    const unread = async (admin) => (await as(admin).get("/notifications/unread-count?app=admin")).body.data.unread;
    expect([await unread(admins[0]), await unread(admins[9])]).toEqual([2, 1]);
  });

  test("are not repeated when an event is reported three times at the same moment", async () => {
    await createUser({ role: "ADMIN" });
    await Promise.all([1, 2, 3].map(() => tellAdmins("order-1")));
    expect(await prisma.notification.count()).toBe(1);
  });
});

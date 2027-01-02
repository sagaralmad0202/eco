const request = require("supertest");
const { app, as, prisma, statementsOf, emptyDatabase, closeConnections } = require("./helpers/app");
const { PASSWORD, createUser, createAddress, createProduct, fillCart, key } = require("./helpers/data");
const cartService = require("../../src/services/cart.service");

const browser = () => {
  const agent = request.agent(app);
  agent.set({ "X-Requested-With": "XMLHttpRequest", Origin: process.env.CLIENT_ORIGIN });
  return agent;
};
const add = (agent, variant, quantity = 1) => agent.post("/api/cart/items").send({ variantId: variant.id, quantity });
const lines = ({ body }) => body.data.items.map((item) => [item.variant.sku, item.quantity]);

beforeEach(emptyDatabase);
afterAll(closeConnections);

test("a visitor's cart goes along when they sign in", async () => {
  const { variants } = await createProduct({ sizes: [{ stock: 9 }, { stock: 3 }, { stock: 9 }, { stock: 9 }] });
  const user = await createUser();
  await fillCart(user, [[variants[0], 1], [variants[1], 2]]);

  const agent = browser();
  await add(agent, variants[3], 1);
  await add(agent, variants[1], 2); // 2 + 2, but only 3 are left
  await add(agent, variants[2], 1);
  await add(agent, variants[0], 4);
  // Sold out while the visitor was looking around.
  await prisma.productVariant.update({ where: { id: variants[2].id }, data: { stock: 0 } });
  await agent.post("/api/auth/login").send({ email: user.email, password: PASSWORD }).expect(200);

  const cart = await agent.get("/api/cart");
  expect(lines(cart)).toEqual([
    [variants[0].sku, 5],
    [variants[1].sku, 3],
    [variants[3].sku, 1],
  ]);
  expect(await prisma.cart.count()).toBe(1);
});

test("keeps the order in which the visitor filled it", async () => {
  const { variants } = await createProduct({ sizes: Array.from({ length: 5 }, () => ({})) });
  const agent = browser();
  const order = [variants[3], variants[0], variants[4], variants[1]];
  for (const variant of order) await add(agent, variant).expect(201);
  const user = await createUser();
  await agent.post("/api/auth/login").send({ email: user.email, password: PASSWORD }).expect(200);
  expect(lines(await agent.get("/api/cart")).map(([sku]) => sku)).toEqual(order.map(({ sku }) => sku));
});

test("asks the database as often for eight items as for one, and leaves no empty cart behind", async () => {
  const { variants } = await createProduct({ sizes: Array.from({ length: 8 }, () => ({})) });
  const merge = async (count) => {
    const user = await createUser();
    const sessionId = `session-${count}`;
    await prisma.cart.create({
      data: { sessionId, items: { create: variants.slice(0, count).map(({ id }) => ({ variantId: id })) } },
    });
    const counted = await statementsOf(() => cartService.mergeGuestCart({ userId: user.id, sessionId }));
    expect((await cartService.getCart({ userId: user.id })).items).toHaveLength(count);
    return counted.kinds;
  };
  expect(await merge(8)).toEqual(await merge(1));

  await prisma.cart.create({ data: { sessionId: "empty" } });
  await cartService.mergeGuestCart({ userId: (await createUser()).id, sessionId: "empty" });
  await cartService.mergeGuestCart({ userId: (await createUser()).id, sessionId: "unknown" });
  expect(await prisma.cart.count({ where: { sessionId: { not: null } } })).toBe(0);
});

test("never holds more than there is, and says what it changed before paying", async () => {
  const { variants } = await createProduct({ sizes: [{ stock: 3 }, { stock: 3 }, { stock: 3 }] });
  const agent = browser();
  await add(agent, variants[0], 2).expect(201);
  await add(agent, variants[0], 2).expect(400);
  await add(agent, variants[1], 3).expect(201);
  await add(agent, variants[2], 1).expect(201);

  await prisma.productVariant.update({ where: { id: variants[1].id }, data: { stock: 1 } });
  await prisma.productVariant.update({ where: { id: variants[2].id }, data: { isActive: false } });
  const checked = await agent.post("/api/cart/validate").expect(200);

  expect(lines(checked)).toEqual([[variants[0].sku, 2], [variants[1].sku, 1]]);
  expect(checked.body.data.adjustments.map(({ action, reason }) => [action, reason])).toEqual([
    ["clamped", "insufficient_stock"],
    ["removed", "unavailable"],
  ]);
});

test("cart and order show the photo of the chosen colour", async () => {
  const photo = (name) => `https://res.cloudinary.com/demo/image/upload/v1/${name}.png`;
  const { variants } = await createProduct({
    image: photo("navy-front"),
    images: {
      create: [
        { url: photo("navy-front"), colorName: "Navy", position: 0 },
        { url: photo("size-chart"), position: 1 },
        { url: photo("black-front"), colorName: "Black", position: 2 },
        { url: photo("black-back"), colorName: "Black", position: 3 },
      ],
    },
    sizes: ["Navy", "Black", "Olive"].map((colorName) => ({ colorName, title: `${colorName} / M` })),
  });
  const user = await createUser();
  await fillCart(user, variants.map((variant) => [variant, 1]));
  const photos = {
    "Navy / M": photo("navy-front"),
    "Black / M": photo("black-front"),
    "Olive / M": photo("navy-front"), // nobody took one of it, so the main one
  };

  const cart = await as(user).get("/cart").expect(200);
  expect(Object.fromEntries(cart.body.data.items.map((item) => [item.variant.title, item.product.image]))).toEqual(photos);

  const { id: addressId } = await createAddress(user);
  const order = await as(user).post("/orders").set("Idempotency-Key", key()).send({ addressId }).expect(201);
  expect(Object.fromEntries(order.body.data.items.map((item) => [item.variantTitle, item.imageUrl]))).toEqual(photos);
});

test("two visitors never share a cart", async () => {
  const { variants } = await createProduct();
  const [one, two] = [browser(), browser()];
  await add(one, variants[0]).expect(201);
  expect(lines(await two.get("/api/cart"))).toEqual([]);
  expect(lines(await as(await createUser()).get("/cart"))).toEqual([]);
});

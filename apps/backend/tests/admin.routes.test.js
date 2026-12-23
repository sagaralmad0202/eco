jest.mock("../src/lib/prisma", () => {
  const model = () => ({
    findUnique: jest.fn(),
    findFirst: jest.fn(),
    findMany: jest.fn().mockResolvedValue([]),
    count: jest.fn().mockResolvedValue(0),
    groupBy: jest.fn().mockResolvedValue([]),
    create: jest.fn(),
    update: jest.fn(),
    updateMany: jest.fn().mockResolvedValue({ count: 1 }),
    delete: jest.fn(),
    upsert: jest.fn(),
    deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
    aggregate: jest.fn().mockResolvedValue({ _count: 0, _sum: {} }),
  });
  const prisma = {};
  for (const name of ["user", "order", "product", "productVariant", "productImage", "category", "coupon", "review", "payment", "paymentWebhookEvent", "contactMessage", "refreshToken", "orderDelivery"]) {
    prisma[name] = model();
  }
  prisma.$queryRaw = jest.fn().mockResolvedValue([]);
  prisma.$transaction = jest.fn((work) => work(prisma));
  return prisma;
});

jest.mock("../src/lib/adminReads", () => require("../src/lib/prisma"));

const request = require("supertest");
const prisma = require("../src/lib/prisma");
const app = require("../src/app");
const { signAccessToken } = require("../src/utils/jwt");

const ID = "7b0c6f0e-6f0a-4c1e-9f2f-0d5a3c1b2a10";
const VARIANT = "7b0c6f0e-6f0a-4c1e-9f2f-0d5a3c1b2a11";
const IMAGE = "7b0c6f0e-6f0a-4c1e-9f2f-0d5a3c1b2a12";
const CATEGORY = "7b0c6f0e-6f0a-4c1e-9f2f-0d5a3c1b2a13";

const token = (role) => signAccessToken({ id: `user-${role.toLowerCase()}`, role });
const as = (role, method, path) =>
  request(app)[method](`/api/admin${path}`).set("Authorization", `Bearer ${token(role)}`);

let role;
beforeEach(() => {
  jest.clearAllMocks();
  role = "ADMIN";
  prisma.user.findUnique.mockImplementation(async ({ where }) => ({
    id: where.id,
    email: "someone@example.test",
    role,
    isActive: true,
  }));
});

describe("who may use the admin API", () => {
  const routes = [
    ["get", "/todo"],
    ["get", "/assistant"],
    ["post", "/assistant"],
    ["get", "/dashboard"],
    ["get", "/payments"],
    ["get", `/payments/${ID}`],
    ["get", "/stock"],
    ["patch", `/stock/${ID}`],
    ["get", "/categories"],
    ["patch", `/categories/${ID}`],
    ["post", "/categories"],
    ["delete", `/categories/${ID}`],
    ["delete", `/products/${ID}`],
    ["delete", `/coupons/${ID}`],
    ["delete", `/messages/${ID}`],
    ["patch", `/customers/${ID}`],
    ["delete", `/customers/${ID}`],
    ["get", "/messages"],
    ["patch", `/messages/${ID}`],
    ["get", "/reports/sales?from=2026-01-01&to=2026-01-31"],
    ["get", "/orders"],
    ["get", `/orders/${ID}`],
    ["patch", `/orders/${ID}/status`],
    ["put", `/orders/${ID}/delivery`],
    ["delete", `/orders/${ID}/delivery`],
    ["get", "/products"],
    ["get", `/products/${ID}`],
    ["put", `/products/${ID}`],
    ["patch", `/products/${ID}/active`],
    ["get", "/customers"],
    ["get", "/customers/summary"],
    ["get", `/customers/${ID}`],
    ["get", "/coupons"],
    ["post", "/coupons"],
    ["put", `/coupons/${ID}`],
    ["get", "/reviews"],
    ["delete", `/reviews/${ID}`],
  ];

  it.each(routes)("%s %s needs an admin", async (method, path) => {
    expect((await request(app)[method](`/api/admin${path}`)).status).toBe(401);
    role = "CUSTOMER";
    expect((await as("CUSTOMER", method, path)).status).toBe(403);
  });

  it("answers an admin and is never cached", async () => {
    const res = await as("ADMIN", "get", "/customers");
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.body.data.pagination.total).toBe(0);
  });
});

describe("changing an order's status", () => {
  const order = (over = {}) => ({
    id: ID,
    status: "CONFIRMED",
    subtotal: "100",
    discount: "0",
    shippingFee: "0",
    tax: "0",
    total: "100",
    couponCode: "WELCOME10",
    items: [{ variantId: VARIANT, quantity: 2, unitPrice: "50", lineTotal: "100" }],
    payments: [],
    ...over,
  });
  const change = (from, to) => as("ADMIN", "patch", `/orders/${ID}/status`).send({ from, to });

  it("packs a paid order without touching the stock", async () => {
    prisma.order.findUnique
      .mockResolvedValueOnce(order())
      .mockResolvedValueOnce(order({ status: "PACKED" }));
    const res = await change("CONFIRMED", "PACKED");
    expect(res.status).toBe(200);
    expect(res.body.data).toMatchObject({ status: "PACKED", nextStatuses: ["SHIPPED", "DELIVERED", "CONFIRMED", "CANCELLED"] });
    expect(prisma.order.updateMany).toHaveBeenCalledWith({
      where: { id: ID, status: "CONFIRMED" },
      data: { status: "PACKED" },
    });
    expect(prisma.productVariant.updateMany).not.toHaveBeenCalled();
  });

  it("gives back the stock and the coupon use when it cancels", async () => {
    prisma.order.findUnique
      .mockResolvedValueOnce(order())
      .mockResolvedValueOnce(order({ status: "CANCELLED" }));
    expect((await change("CONFIRMED", "CANCELLED")).status).toBe(200);
    expect(prisma.productVariant.updateMany).toHaveBeenCalledWith({
      where: { id: VARIANT },
      data: { stock: { increment: 2 } },
    });
    expect(prisma.coupon.updateMany).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["PENDING", "CONFIRMED"], // only a payment confirms an order
    ["SHIPPED", "CANCELLED"],
    ["DELIVERED", "CANCELLED"],
    ["CONFIRMED", "RETURNED"],
    ["RETURNED", "CANCELLED"],
    ["CANCELLED", "CONFIRMED"],
  ])("refuses %s → %s", async (from, to) => {
    prisma.order.findUnique.mockResolvedValueOnce(order({ status: from }));
    expect((await change(from, to)).status).toBe(409);
    expect(prisma.order.updateMany).not.toHaveBeenCalled();
  });

  it("goes back a step to correct a mistake, without touching the stock", async () => {
    prisma.order.findUnique
      .mockResolvedValueOnce(order({ status: "SHIPPED" }))
      .mockResolvedValueOnce(order({ status: "PACKED" }));
    expect((await change("SHIPPED", "PACKED")).status).toBe(200);
    expect(prisma.productVariant.updateMany).not.toHaveBeenCalled();
  });

  it("refuses when the order changed since the admin opened it", async () => {
    prisma.order.findUnique.mockResolvedValueOnce(order({ status: "CANCELLED" }));
    expect((await change("CONFIRMED", "PACKED")).status).toBe(409);
  });

  it("does not give stock back twice when a customer cancels at the same time", async () => {
    prisma.order.findUnique.mockResolvedValueOnce(order());
    prisma.order.updateMany.mockResolvedValueOnce({ count: 0 });
    expect((await change("CONFIRMED", "CANCELLED")).status).toBe(409);
    expect(prisma.productVariant.updateMany).not.toHaveBeenCalled();
  });
});

describe("editing a product", () => {
  const stored = {
    id: ID,
    name: "Shirt",
    slug: "shirt",
    image: "https://img.test/main.jpg",
    publishedAt: new Date(),
    images: [{ id: IMAGE, url: "https://img.test/1.jpg", position: 0 }],
    variants: [
      { id: VARIANT, sku: "SH-M", title: "Blue / M", size: "M", colorName: "Blue", price: "500", stock: 4, isActive: true, secondaryColorFamilies: [] },
    ],
  };
  const body = (variant = {}, over = {}) => ({
    name: "Shirt",
    description: "",
    brand: "Eco",
    fabric: null,
    fibreComposition: null,
    careInstructions: null,
    categoryId: CATEGORY,
    isActive: true,
    isFeatured: false,
    variants: [{ id: VARIANT, sku: "SH-M", size: "M", colorName: "Blue", price: 500, stock: 4, previousStock: 4, ...variant }],
    images: [{ id: IMAGE }],
    ...over,
  });
  const save = (payload) => as("ADMIN", "put", `/products/${ID}`).send(payload);

  beforeEach(() => {
    prisma.product.findUnique.mockResolvedValue(stored);
    prisma.product.update.mockResolvedValue(stored);
  });

  it("leaves the stock alone when the admin did not change it", async () => {
    expect((await save(body({ price: 450 }))).status).toBe(200);
    const [{ where, data }] = prisma.productVariant.updateMany.mock.calls[0];
    expect(where).toEqual({ id: VARIANT });
    expect(data).not.toHaveProperty("stock");
    expect(data.price).toBe(450);
    // The photos did not change, so neither does the main photo.
    expect(prisma.product.update.mock.calls[0][0].data).not.toHaveProperty("image");
  });

  it("writes only what changed", async () => {
    const { variantData } = require("../src/services/product.service");
    const same = { ...stored.variants[0], ...variantData({ sku: "SH-M", size: "M", colorName: "Blue", price: "500.00", stock: 4 }) };
    prisma.product.findUnique.mockResolvedValue({ ...stored, variants: [same] });
    expect((await save(body())).status).toBe(200);
    // The one call switches off sizes that were left out: none here.
    expect(prisma.productVariant.updateMany).toHaveBeenCalledTimes(1);
    expect(prisma.productImage.update).not.toHaveBeenCalled();
  });

  it("refuses new stock when one was sold meanwhile", async () => {
    prisma.productVariant.updateMany.mockResolvedValueOnce({ count: 0 });
    const res = await save(body({ stock: 10 }));
    expect(res.status).toBe(409);
    expect(prisma.productVariant.updateMany.mock.calls[0][0].where).toEqual({ id: VARIANT, stock: 4 });
  });

  it("switches off a size that was left out and adds a new one", async () => {
    const res = await save(body({}, { variants: [{ sku: "SH-L", size: "L", colorName: "Blue", price: 500, stock: 3 }] }));
    expect(res.status).toBe(200);
    expect(prisma.productVariant.create.mock.calls[0][0].data).toMatchObject({ productId: ID, sku: "SH-L", stock: 3 });
    expect(prisma.productVariant.updateMany).toHaveBeenLastCalledWith({
      where: { productId: ID, id: { in: [VARIANT] } },
      data: { isActive: false },
    });
  });

  it("rejects an MRP below the price and another product's size", async () => {
    expect((await save(body({ compareAtPrice: 400 }))).status).toBe(422);
    expect((await save(body({ id: IMAGE }))).status).toBe(400);
  });
});

describe("coupons and reviews", () => {
  it("checks a coupon before saving it", async () => {
    const create = (data) => as("ADMIN", "post", "/coupons").send(data);
    expect((await create({ code: "BIG", discountType: "PERCENT", value: 120 })).status).toBe(422);
    expect(
      (await create({
        code: "LATE",
        discountType: "FIXED",
        value: 50,
        startsAt: "2026-12-02T00:00:00Z",
        expiresAt: "2026-12-01T00:00:00Z",
      })).status,
    ).toBe(422);
    prisma.coupon.create.mockImplementation(async ({ data }) => data);
    const ok = await create({ code: "diwali-10", discountType: "PERCENT", value: 10, usedCount: 99 });
    expect(ok.status).toBe(201);
    expect(ok.body.data).toMatchObject({ code: "DIWALI-10", value: "10.00" });
    expect(prisma.coupon.create.mock.calls[0][0].data).not.toHaveProperty("usedCount");
  });

  it("deletes a review once and reports a missing one", async () => {
    prisma.review.findUnique.mockResolvedValueOnce({ productId: ID, userId: ID, rating: 1 });
    expect((await as("ADMIN", "delete", `/reviews/${ID}`)).status).toBe(200);
    expect(prisma.review.delete).toHaveBeenCalledWith({ where: { id: ID } });
    prisma.review.findUnique.mockResolvedValueOnce(null);
    expect((await as("ADMIN", "delete", `/reviews/${ID}`)).status).toBe(404);
  });
});

describe("payments", () => {
  const payment = (over = {}) => ({
    id: ID,
    provider: "razorpay",
    providerOrderId: "order_1",
    providerPaymentId: "pay_1",
    amount: "100",
    status: "PAID",
    rawPayload: { method: "upi", vpa: "someone@bank", card_id: "card_1", contact: "+919999999999", fee: 236 },
    order: { id: ID, orderNumber: "ECO-1", status: "CONFIRMED", shippingName: "Asha", user: null },
    ...over,
  });

  it("shows how it was paid, but never the customer's bank details", async () => {
    prisma.payment.findUnique.mockResolvedValueOnce(payment());
    const res = await as("ADMIN", "get", `/payments/${ID}`);
    expect(res.body.data).toMatchObject({ amount: "100.00", method: "upi", fee: "2.36", refundToCheck: false });
    expect(JSON.stringify(res.body)).not.toMatch(/someone@bank|card_1|9999999999|rawPayload/);
  });

  it("points out money kept for a cancelled order", async () => {
    const order = { ...payment().order, status: "CANCELLED" };
    prisma.payment.findMany.mockResolvedValueOnce([payment({ order, rawPayload: null })]);
    const res = await as("ADMIN", "get", "/payments?status=CHECK");
    expect(res.body.data.items[0]).toMatchObject({ refundToCheck: true, method: null });
  });
});

describe("stock", () => {
  const variant = { id: VARIANT, sku: "S-1", stock: 7, price: "10", product: { id: ID, name: "Shirt", slug: "shirt", images: [] } };
  const save = (body) => as("ADMIN", "patch", `/stock/${VARIANT}`).send(body);

  it("saves a new number", async () => {
    prisma.productVariant.findUnique.mockResolvedValueOnce(variant);
    const res = await save({ stock: 7, previousStock: 2 });
    expect(res.body.data).toMatchObject({ stock: 7, level: "ok" });
    expect(prisma.productVariant.updateMany).toHaveBeenCalledWith({
      where: { id: VARIANT, stock: 2 },
      data: { stock: 7 },
    });
  });

  it("does not overwrite a sale made meanwhile", async () => {
    prisma.productVariant.updateMany.mockResolvedValueOnce({ count: 0 });
    prisma.productVariant.findUnique.mockResolvedValueOnce(variant);
    expect((await save({ stock: 9, previousStock: 8 })).status).toBe(409);
  });

  it.each([[-1], [1.5], ["7"]])("refuses %p", async (stock) => {
    expect((await save({ stock, previousStock: 2 })).status).toBeGreaterThanOrEqual(400);
    expect(prisma.productVariant.updateMany).not.toHaveBeenCalled();
  });
});

describe("categories", () => {
  it("counts products once, and hides what sits under a hidden category", async () => {
    prisma.category.findMany.mockResolvedValueOnce([
      { id: "a", name: "Women", slug: "women", parentId: null, isActive: false },
      { id: "b", name: "Tops", slug: "tops", parentId: "a", isActive: true },
    ]);
    prisma.product.findMany.mockResolvedValueOnce([
      { id: "p", isActive: true, categoryId: "b", listings: [{ categoryId: "a" }] },
    ]);
    const { items } = (await as("ADMIN", "get", "/categories")).body.data;
    expect(items.map((c) => [c.slug, c.depth, c.shown, c.products])).toEqual([
      ["women", 0, false, 1],
      ["tops", 1, false, 1],
    ]);
  });

  it("never changes the address", async () => {
    prisma.category.findUnique.mockResolvedValueOnce({ id: CATEGORY, name: "Tops", isActive: true });
    prisma.category.update.mockResolvedValueOnce({ id: CATEGORY });
    await as("ADMIN", "patch", `/categories/${CATEGORY}`).send({ name: "Shirts", slug: "other" });
    expect(prisma.category.update.mock.calls[0][0].data).toEqual({ name: "Shirts" });
  });
});

it("marks a message as answered, and says when it is gone", async () => {
  prisma.contactMessage.findUnique.mockResolvedValueOnce({ id: ID, status: "RESOLVED" });
  const mark = () => as("ADMIN", "patch", `/messages/${ID}`).send({ status: "RESOLVED" });
  expect((await mark()).body.data.status).toBe("RESOLVED");
  prisma.contactMessage.updateMany.mockResolvedValueOnce({ count: 0 });
  expect((await mark()).status).toBe(404);
});

it("refuses a dashboard period with only one date or in the wrong order", async () => {
  for (const query of ["from=2026-01-01", "from=2026-02-01&to=2026-01-01"]) {
    expect((await as("ADMIN", "get", `/dashboard?${query}`)).status).toBeGreaterThanOrEqual(400);
  }
  expect(prisma.$queryRaw).not.toHaveBeenCalled();
});

describe("adding and deleting", () => {
  const rows = [
    { id: ID, name: "Women", slug: "women", parentId: null, sortOrder: 0, sizeSystems: [], filters: [] },
    { id: CATEGORY, name: "Tops", slug: "women-tops", parentId: ID, sortOrder: 4, sizeSystems: ["ALPHA"], filters: ["fit"] },
    { id: VARIANT, name: "Shirts", slug: "women-shirts", parentId: CATEGORY, sortOrder: 2, sizeSystems: [], filters: [] },
  ];
  const add = (body) => as("ADMIN", "post", "/categories").send(body);

  it("gives a new category a free address, the last place and its parent's sizes", async () => {
    prisma.category.findMany.mockResolvedValue(rows);
    prisma.category.create.mockResolvedValue({ id: IMAGE });
    expect((await add({ name: "T-Shirts & Vests", parentId: CATEGORY })).status).toBe(201);
    expect(prisma.category.create.mock.calls[0][0].data).toMatchObject({
      slug: "women-t-shirts-vests", sortOrder: 3, sizeSystems: ["ALPHA"], filters: ["fit"], isActive: true,
    });
    await add({ name: "Shirts", parentId: ID });
    expect(prisma.category.create.mock.calls[1][0].data.slug).toBe("women-shirts-2");
  });

  it("refuses a name used beside it, a fourth level and a name without letters", async () => {
    prisma.category.findMany.mockResolvedValue(rows);
    expect((await add({ name: "tops", parentId: ID })).status).toBe(409);
    expect((await add({ name: "Linen", parentId: VARIANT })).status).toBe(400);
    expect((await add({ name: "!!!" })).status).toBe(400);
    expect(prisma.category.create).not.toHaveBeenCalled();
  });

  it("keeps a category that is in use and a product that was ordered", async () => {
    for (const [path, model] of [["categories", "category"], ["products", "product"]]) {
      prisma[model].findUnique.mockResolvedValue({ id: ID, name: "Shirt", slug: "shirt" });
      const remove = () => as("ADMIN", "delete", `/${path}/${ID}`);
      expect((await remove()).status).toBe(409);
      prisma[model].deleteMany.mockResolvedValueOnce({ count: 1 });
      expect((await remove()).status).toBe(200);
      prisma[model].findUnique.mockResolvedValue(null);
      expect((await remove()).status).toBe(404);
    }
    expect(prisma.product.deleteMany.mock.calls[0][0].where.variants).toEqual({ none: { orderItems: { some: {} } } });
  });

  it("deletes a coupon and a message once", async () => {
    prisma.coupon.findUnique.mockResolvedValueOnce({ id: ID, code: "TEN", value: "10" }).mockResolvedValueOnce(null);
    expect((await as("ADMIN", "delete", `/coupons/${ID}`)).status).toBe(200);
    expect((await as("ADMIN", "delete", `/coupons/${ID}`)).status).toBe(404);
    prisma.contactMessage.deleteMany.mockResolvedValueOnce({ count: 1 });
    expect((await as("ADMIN", "delete", `/messages/${ID}`)).status).toBe(200);
    expect((await as("ADMIN", "delete", `/messages/${ID}`)).status).toBe(404);
  });
});

describe("editing a customer", () => {
  const edit = (body) => as("ADMIN", "patch", `/customers/${ID}`).send(body);

  it("signs them out when the account is switched off, and never touches the email", async () => {
    prisma.user.findFirst
      .mockResolvedValueOnce({ role: "CUSTOMER" })
      .mockResolvedValueOnce({ id: ID, addresses: [], _count: { orders: 0, reviews: 0 } });
    expect((await edit({ isActive: false, phone: "98765 43210", email: "new@example.test" })).status).toBe(200);
    expect(prisma.user.update.mock.calls[0][0].data).toEqual({ isActive: false, phone: "9876543210" });
    expect(prisma.refreshToken.deleteMany).toHaveBeenCalledWith({ where: { userId: ID } });
  });

  it("leaves admin accounts alone", async () => {
    prisma.user.findFirst.mockResolvedValueOnce({ role: "ADMIN" });
    expect((await edit({ isActive: false })).status).toBe(409);
    expect((await as("ADMIN", "delete", `/customers/${ID}`)).status).toBe(409);
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect((await edit({ email: "new@example.test" })).status).toBe(422);
  });
});

describe("expected delivery", () => {
  const order = (status) => ({ id: ID, status, placedAt: new Date(), subtotal: "1", discount: "0", shippingFee: "0", tax: "0", total: "1" });
  const set = (body) => as("ADMIN", "put", `/orders/${ID}/delivery`).send(body);
  const day = (n) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);

  it("saves new dates, and goes back to the usual ones", async () => {
    prisma.order.findUnique.mockResolvedValue(order("SHIPPED"));
    expect((await set({ from: day(3), to: day(5) })).status).toBe(200);
    expect(prisma.orderDelivery.upsert.mock.calls[0][0].update.expectedTo).toEqual(new Date(day(5)));
    expect((await as("ADMIN", "delete", `/orders/${ID}/delivery`)).status).toBe(200);
    expect(prisma.orderDelivery.deleteMany).toHaveBeenCalledWith({ where: { orderId: ID } });
  });

  it("refuses dates in the wrong order, in the past or for an order that arrived", async () => {
    prisma.order.findUnique.mockResolvedValue(order("SHIPPED"));
    expect((await set({ from: day(5), to: day(3) })).status).toBe(422);
    expect((await set({ from: day(-5), to: day(-3) })).status).toBe(400);
    prisma.order.findUnique.mockResolvedValue(order("DELIVERED"));
    expect((await set({ from: day(3), to: day(5) })).status).toBe(409);
    expect(prisma.orderDelivery.upsert).not.toHaveBeenCalled();
  });
});

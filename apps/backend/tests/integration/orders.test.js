const { as, prisma, statementsOf, somebodyWaits, emptyDatabase, closeConnections } = require("./helpers/app");
const { createUser, createAddress, createCategory, createProduct, fillCart, stockOf, expectOrders, key } = require("./helpers/data");
const orderService = require("../../src/services/order.service");

const placeOrder = (user, address, { idempotencyKey = key(), ...body } = {}) =>
  as(user).post("/orders").set("Idempotency-Key", idempotencyKey).send({ addressId: address.id, ...body });

/** A person with these [variant, quantity] pairs in the cart. */
async function customer(lines) {
  const user = await createUser();
  const address = await createAddress(user);
  await fillCart(user, lines);
  return { user, address, order: (options) => placeOrder(user, address, options) };
}
const customers = (count, lines) => Promise.all(Array.from({ length: count }, () => customer(lines)));
const statuses = (answers) => answers.map((answer) => answer.status).sort();

beforeEach(emptyDatabase);
afterAll(closeConnections);

describe("placing an order", () => {
  test("reserves every size, freezes the prices and shows up in the history", async () => {
    const { variants } = await createProduct({ sizes: [{ stock: 5, price: "100.00" }, { stock: 2, price: "50.50" }] });
    const asha = await customer([[variants[0], 3], [variants[1], 2]]);

    const { status, body } = await asha.order();

    expect(status).toBe(201);
    expect(body.data).toMatchObject({ status: "PENDING", subtotal: "401.00", paymentStatus: "PENDING" });
    // The prices and the delivery, nothing else: 5% of it is GST.
    expect(body.data).toMatchObject({ shippingFee: "5.00", total: "406.00", includedTax: "19.34", tax: "0.00" });
    expect(body.data.taxes.map(({ percent, amount }) => [percent, amount])).toEqual([[5, "19.10"], [5, "0.24"]]);
    expect(await stockOf(variants[0])).toBe(2);
    expect(await stockOf(variants[1])).toBe(0);

    await prisma.productVariant.update({ where: { id: variants[0].id }, data: { price: "999.00" } });
    const saved = await as(asha.user).get(`/orders/${body.data.id}`);
    expect(saved.body.data).toMatchObject({ id: body.data.id, subtotal: "401.00", taxes: body.data.taxes });
  });

  test("lists the history page by page", async () => {
    const { variants } = await createProduct();
    const asha = await customer([[variants[0], 1]]);
    for (let i = 0; i < 5; i += 1) await asha.order();

    const page = (number) => as(asha.user).get(`/orders?page=${number}&limit=2`);
    const pages = await Promise.all([page(1), page(2), page(3)]);
    expect(pages.map(({ body }) => body.items.length)).toEqual([2, 2, 1]);
    expect(new Set(pages.flatMap(({ body }) => body.items.map((order) => order.id))).size).toBe(5);
    expect(pages[0].body.pagination).toMatchObject({ page: 1, limit: 2, total: 5, totalPages: 3 });
    expect((await as(asha.user).get("/orders?page=0&limit=500")).status).toBe(422);
  });

  test("three pieces for eight people at the same moment: three get one, nobody gets a fourth", async () => {
    const { variants } = await createProduct({ sizes: [{ stock: 3 }] });
    const people = await customers(8, [[variants[0], 1]]);

    const answers = await Promise.all(people.map((person) => person.order()));

    expectOrders(answers, 3);
    expect(await stockOf(variants[0])).toBe(0);
    expect(await prisma.order.count()).toBe(3);
  });

  test("keeps nothing of an order when one of its sizes was sold a moment ago", async () => {
    const { variants } = await createProduct({ sizes: [{ stock: 9 }, { stock: 1 }] });
    const people = await customers(4, [[variants[0], 1], [variants[1], 1]]);

    const answers = await Promise.all(people.map((person) => person.order()));

    expectOrders(answers, 1);
    expect(await stockOf(variants[0])).toBe(8);
    expect(await stockOf(variants[1])).toBe(0);
  });

  test("holds the sizes in the order of their ids, so two orders can never wait for each other", async () => {
    // The first size in the table and in the cart is the last one by its id.
    const ids = ["f", "8", "0"].map((digit) => `${digit.repeat(8)}-0000-4000-8000-000000000000`);
    const { variants } = await createProduct({ sizes: ids.map((id) => ({ id })) });
    const asha = await customer(variants.map((variant) => [variant, 1]));

    let ordering;
    await prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT 1 FROM "product_variants" WHERE "id" = ${ids[2]}::uuid FOR UPDATE`;
      ordering = orderService.createOrder(asha.user.id, { addressId: asha.address.id });
      await somebodyWaits();
      // While it waits for the first one, it does not hold the others yet.
      const free = await prisma.$queryRaw`
        SELECT "id" FROM "product_variants" WHERE "id" <> ${ids[2]}::uuid FOR UPDATE SKIP LOCKED`;
      expect(free).toHaveLength(2);
    });
    expect(await ordering).toMatchObject({ status: "PENDING" });
  });

  test("the same request again, even at the same moment, is the same order", async () => {
    const { variants } = await createProduct({ sizes: [{ stock: 5 }] });
    const asha = await customer([[variants[0], 2]]);
    const idempotencyKey = key();

    const answers = await Promise.all([1, 2, 3].map(() => asha.order({ idempotencyKey })));
    answers.push(await asha.order({ idempotencyKey }));

    expect(statuses(answers)).toEqual([201, 201, 201, 201]);
    expect(new Set(answers.map(({ body }) => body.data.id)).size).toBe(1);
    expect(await stockOf(variants[0])).toBe(3);

    const elsewhere = await createAddress(asha.user);
    expect((await placeOrder(asha.user, elsewhere, { idempotencyKey })).status).toBe(409);
    expect((await as(asha.user).post("/orders").send({ addressId: elsewhere.id })).status).toBe(400);
    expect(await prisma.order.count()).toBe(1);
  });

  test("a coupon for one order is used by one order", async () => {
    const { variants } = await createProduct({ sizes: [{ stock: 9 }] });
    await prisma.coupon.create({ data: { code: "FIRST", discountType: "FIXED", value: "20", usageLimit: 1 } });
    const people = await customers(3, [[variants[0], 1]]);

    const answers = await Promise.all(people.map((person) => person.order({ couponCode: "FIRST" })));

    expect(answers.filter(({ status }) => status === 201)).toHaveLength(1);
    expect((await prisma.coupon.findUnique({ where: { code: "FIRST" } })).usedCount).toBe(1);
    expect(await stockOf(variants[0])).toBe(8);
  });

  test("the price shown for a code is the price of the order, and asking for it uses nothing up", async () => {
    const bags = await createCategory({ slug: "accessories-handbags" });
    const { variants } = await createProduct({ categoryId: bags.id, sizes: [{ stock: 9, price: "300.00" }] });
    await prisma.coupon.createMany({
      data: [
        { code: "TENTH", discountType: "PERCENT", value: "10" },
        { code: "ENDED", discountType: "FIXED", value: "50", expiresAt: new Date(Date.now() - 1000) },
      ],
    });
    const [asha] = await customers(1, [[variants[0], 2]]);
    const quote = (couponCode) => as(asha.user).post("/orders/quote").send({ couponCode });

    const { status, body } = await quote(" tenth ");

    expect(status).toBe(200);
    expect(body.data).toMatchObject({ couponCode: "TENTH", subtotal: "600.00", discount: "60.00" });
    expect(body.data).toMatchObject({ total: "545.00", includedTax: "83.13" }); // a bag: 18%
    expect(await prisma.order.count()).toBe(0);
    expect((await prisma.coupon.findUnique({ where: { code: "TENTH" } })).usedCount).toBe(0);
    expect(await stockOf(variants[0])).toBe(9);

    const ended = await quote("ENDED");
    expect([ended.status, ended.body.message]).toEqual([400, "Coupon has expired"]);
    expect((await quote("NOPE")).status).toBe(400);

    const order = (await asha.order({ couponCode: "TENTH" })).body.data;
    for (const amount of ["subtotal", "discount", "shippingFee", "includedTax", "taxes", "total"]) {
      expect([amount, body.data[amount]]).toEqual([amount, order[amount]]);
    }
  });

  test("asks the database as often for eight sizes as for one", async () => {
    const { variants } = await createProduct({ sizes: Array.from({ length: 8 }, () => ({})) });
    const [one, eight] = [await customer([[variants[0], 1]]), await customer(variants.map((variant) => [variant, 1]))];
    const place = ({ user, address }) => statementsOf(() => orderService.createOrder(user.id, { addressId: address.id }));

    const [first, second] = [await place(one), await place(eight)];
    expect(second.kinds).toEqual(first.kinds);

    const cancel = ({ user }, { id }) => statementsOf(() => orderService.cancelOrder(user.id, id));
    expect((await cancel(eight, second.result)).kinds).toEqual((await cancel(one, first.result)).kinds);
  });
});

describe("cancelling an order", () => {
  test("gives back the stock and the coupon once, also when asked twice at the same moment", async () => {
    const { variants } = await createProduct({ sizes: [{ stock: 5 }] });
    await prisma.coupon.create({ data: { code: "TEN", discountType: "PERCENT", value: "10" } });
    const asha = await customer([[variants[0], 2]]);
    const { id } = (await asha.order({ couponCode: "TEN" })).body.data;

    const answers = await Promise.all([1, 2, 3].map(() => as(asha.user).post(`/orders/${id}/cancel`)));

    expect(statuses(answers)).toEqual([200, 409, 409]);
    expect(await stockOf(variants[0])).toBe(5);
    expect((await prisma.coupon.findUnique({ where: { code: "TEN" } })).usedCount).toBe(0);
  });

  test("is not possible for somebody else, who cannot even see it", async () => {
    const { variants } = await createProduct({ sizes: [{ stock: 5 }] });
    const [asha, ravi] = await customers(2, [[variants[0], 1]]);
    const { id } = (await asha.order()).body.data;

    expect((await as(ravi.user).get(`/orders/${id}`)).status).toBe(404);
    expect((await as(ravi.user).post(`/orders/${id}/cancel`)).status).toBe(404);
    expect((await placeOrder(ravi.user, asha.address)).status).toBe(404);
    expect((await as(ravi.user).get("/orders")).body.items).toEqual([]);
    expect(await stockOf(variants[0])).toBe(4);
  });

  test("by an admin gives the stock back too, but not after the customer did", async () => {
    const { variants } = await createProduct({ sizes: [{ stock: 5 }] });
    const admin = await createUser({ role: "ADMIN" });
    const asha = await customer([[variants[0], 2]]);
    const { id } = (await asha.order()).body.data;
    const cancel = () => as(admin).patch(`/admin/orders/${id}/status`).send({ from: "PENDING", to: "CANCELLED" });

    expect((await cancel()).status).toBe(200);
    expect(await stockOf(variants[0])).toBe(5);
    expect((await cancel()).status).toBe(409);
    expect(await stockOf(variants[0])).toBe(5);
  });
});

describe("orders nobody paid in time", () => {
  test("are cancelled by one of two servers, and the others are left alone", async () => {
    const { variants } = await createProduct({ sizes: [{ stock: 10 }, { stock: 10 }] });
    const people = await customers(4, [[variants[0], 1], [variants[1], 2]]);
    const ids = [];
    for (const person of people) ids.push((await person.order()).body.data.id);
    await prisma.order.updateMany({ where: { id: { in: ids.slice(0, 3) } }, data: { expiresAt: new Date(Date.now() - 1000) } });

    const released = await Promise.all([
      orderService.releaseExpiredReservations(),
      orderService.releaseExpiredReservations(),
    ]);

    expect(released[0] + released[1]).toBe(3);
    expect(await prisma.order.count({ where: { status: "PENDING" } })).toBe(1);
    expect(await stockOf(variants[0])).toBe(9);
    expect(await stockOf(variants[1])).toBe(8);
  });
});

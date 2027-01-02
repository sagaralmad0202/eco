const { createHmac } = require("crypto");

// Razorpay's part, the way its API answers. Everything on our side is real.
const mockPayments = new Map();
let mockNumber = 0;
const mockGateway = {
  orders: {
    create: async ({ amount, currency }) => ({ id: `order_T${(mockNumber += 1)}`, amount, currency }),
    fetchPayments: async (orderId) => ({ items: [...mockPayments.values()].filter((p) => p.order_id === orderId) }),
  },
  payments: {
    fetch: async (id) => mockPayments.get(id),
    capture: async (id) => Object.assign(mockPayments.get(id), { status: "captured" }),
  },
};
jest.mock("../../src/lib/razorpay.client", () => ({ getRazorpayClient: () => mockGateway }));

const { app, as, prisma, statementsOf, somebodyWaits, emptyDatabase, closeConnections } = require("./helpers/app");
const { createUser, createAddress, createProduct, fillCart, stockOf, key } = require("./helpers/data");
const request = require("supertest");
const orderService = require("../../src/services/order.service");
const paymentService = require("../../src/services/payment.service");

const sign = (text, secret) => createHmac("sha256", secret).update(text).digest("hex");

/** An order for these [variant, quantity] pairs, ready to be paid at Razorpay. */
async function checkout(lines) {
  const user = await createUser();
  const address = await createAddress(user);
  await fillCart(user, lines);
  const order = await orderService.createOrder(user.id, { addressId: address.id });
  const { body } = await as(user)
    .post("/payments/razorpay/create-order")
    .set("Idempotency-Key", key())
    .send({ orderId: order.id });
  const paid = {
    id: `pay_T${(mockNumber += 1)}`,
    order_id: body.data.razorpayOrderId,
    amount: body.data.amount,
    currency: "INR",
    status: "captured",
  };
  mockPayments.set(paid.id, paid);
  return { user, order, paid };
}

const verify = (
  { user, order, paid },
  signature = sign(`${paid.order_id}|${paid.id}`, process.env.RAZORPAY_KEY_SECRET),
  idempotencyKey = key(),
) =>
  as(user).post("/payments/razorpay/verify").set("Idempotency-Key", idempotencyKey).send({
    orderId: order.id,
    razorpayPaymentId: paid.id,
    razorpayOrderId: paid.order_id,
    razorpaySignature: signature,
  });

function webhook({ paid }, { eventId = key(), event = "payment.captured", secret = process.env.RAZORPAY_WEBHOOK_SECRET } = {}) {
  const body = JSON.stringify({ event, payload: { payment: { entity: paid } } });
  return request(app)
    .post("/api/payments/webhook")
    .set({ "Content-Type": "application/json", "x-razorpay-signature": sign(body, secret), "x-razorpay-event-id": eventId })
    .send(body);
}

const stateOf = async ({ order }) => {
  const { status, payments } = await prisma.order.findUnique({ where: { id: order.id }, include: { payments: true } });
  return { order: status, payment: payments[0].status };
};

beforeEach(async () => {
  mockPayments.clear();
  await emptyDatabase();
});
afterAll(closeConnections);

test("a payment confirms the order and takes only what was bought out of the cart", async () => {
  const { variants } = await createProduct({ sizes: [{ stock: 9 }, { stock: 9 }, { stock: 9 }] });
  const purchase = await checkout([[variants[0], 1], [variants[1], 2]]);
  // While paying in one tab, the customer goes on shopping in another.
  await fillCart(purchase.user, [[variants[0], 1], [variants[1], 5], [variants[2], 1]]);

  const { status, body } = await verify(purchase);

  expect(status).toBe(200);
  expect(body.data).toMatchObject({ confirmed: true });
  expect(await stateOf(purchase)).toEqual({ order: "CONFIRMED", payment: "PAID" });
  expect(await stockOf(variants[1])).toBe(7);
  const left = await prisma.cartItem.findMany({ select: { variantId: true, quantity: true }, orderBy: { quantity: "asc" } });
  expect(left).toEqual([
    { variantId: variants[2].id, quantity: 1 },
    { variantId: variants[1].id, quantity: 3 },
  ]);
});

test("a good try after a failed one in the same Razorpay window confirms the order", async () => {
  const { variants } = await createProduct();
  const purchase = await checkout([[variants[0], 1]]);
  const declined = { ...purchase.paid, id: "pay_Declined1", status: "failed" };
  expect((await webhook({ paid: declined }, { event: "payment.failed" })).status).toBe(200);
  expect(await stateOf(purchase)).toEqual({ order: "PENDING", payment: "FAILED" });

  const { status, body } = await verify(purchase);

  expect(status).toBe(200);
  expect(body.data.confirmed).toBe(true);
  expect(await stateOf(purchase)).toEqual({ order: "CONFIRMED", payment: "PAID" });
});

test("trying again after a failed payment stays with the same Razorpay order", async () => {
  const { variants } = await createProduct();
  const purchase = await checkout([[variants[0], 1]]);
  mockPayments.clear();
  await webhook({ paid: { ...purchase.paid, id: "pay_Declined2", status: "failed" } }, { event: "payment.failed" });

  const { body } = await as(purchase.user)
    .post("/payments/razorpay/create-order")
    .set("Idempotency-Key", key())
    .send({ orderId: purchase.order.id });

  expect(body.data.razorpayOrderId).toBe(purchase.paid.order_id);
  expect(await prisma.payment.count()).toBe(1);
});

describe("a payment the bank approved and Razorpay has not captured yet", () => {
  test("is captured at once", async () => {
    const { variants } = await createProduct();
    const purchase = await checkout([[variants[0], 1]]);
    purchase.paid.status = "authorized";

    expect((await verify(purchase)).status).toBe(200);
    expect(await stateOf(purchase)).toEqual({ order: "CONFIRMED", payment: "PAID" });
  });

  test("counts as paid when Razorpay was quicker", async () => {
    const { variants } = await createProduct();
    const purchase = await checkout([[variants[0], 1]]);
    purchase.paid.status = "authorized";
    const capture = jest.spyOn(mockGateway.payments, "capture").mockImplementation(async (id) => {
      mockPayments.set(id, { ...purchase.paid, status: "captured" });
      throw Object.assign(new Error("already captured"), { statusCode: 400 });
    });

    expect((await verify(purchase)).status).toBe(200);
    capture.mockRestore();
  });

  test("is looked at again when asked again with the same key", async () => {
    const { variants } = await createProduct();
    const purchase = await checkout([[variants[0], 1]]);
    purchase.paid.status = "authorized";
    const capture = jest
      .spyOn(mockGateway.payments, "capture")
      .mockRejectedValue(Object.assign(new Error("not now"), { statusCode: 400 }));
    const sameKey = key();

    expect((await verify(purchase, undefined, sameKey)).status).toBe(202);
    capture.mockRestore();
    expect((await verify(purchase, undefined, sameKey)).status).toBe(200);
  });

  test("is used instead of asking for a second payment", async () => {
    const { variants } = await createProduct();
    const purchase = await checkout([[variants[0], 1]]);
    purchase.paid.status = "authorized";

    const { body } = await as(purchase.user)
      .post("/payments/razorpay/create-order")
      .set("Idempotency-Key", key())
      .send({ orderId: purchase.order.id });

    expect(body.data).toMatchObject({ reconciled: true, confirmed: true });
  });

  test("is not captured for an order that is cancelled", async () => {
    const { variants } = await createProduct();
    const purchase = await checkout([[variants[0], 1]]);
    purchase.paid.status = "authorized";
    await prisma.order.update({ where: { id: purchase.order.id }, data: { status: "CANCELLED" } });

    expect((await verify(purchase)).status).toBe(202);
    expect(purchase.paid.status).toBe("authorized");
  });
});

test("a forged signature changes nothing", async () => {
  const { variants } = await createProduct();
  const purchase = await checkout([[variants[0], 1]]);

  expect((await verify(purchase, sign("something else", "another secret"))).status).toBe(400);
  expect((await webhook(purchase, { secret: "another secret" })).status).toBe(401);
  expect(await stateOf(purchase)).toEqual({ order: "PENDING", payment: "PENDING" });
});

test("nobody can confirm somebody else's order", async () => {
  const { variants } = await createProduct();
  const purchase = await checkout([[variants[0], 1]]);
  const stranger = await createUser();
  expect((await verify({ ...purchase, user: stranger })).status).toBe(404);
});

test("the shop, the webhook and its repetition at the same moment confirm the order once", async () => {
  const { variants } = await createProduct({ sizes: [{ stock: 9 }] });
  const purchase = await checkout([[variants[0], 1]]);
  await createUser({ role: "ADMIN" });
  const eventId = key();

  const answers = await Promise.all([verify(purchase), webhook(purchase, { eventId }), webhook(purchase, { eventId })]);
  // Razorpay sends an event again until it was answered with success.
  const again = await webhook(purchase, { eventId });

  expect(answers[0].status).toBeLessThan(500);
  expect(again.status).toBe(200);
  expect(await stateOf(purchase)).toEqual({ order: "CONFIRMED", payment: "PAID" });
  expect(await stockOf(variants[0])).toBe(8);
  expect(await prisma.paymentWebhookEvent.count()).toBe(1);
  expect((await webhook({ paid: { ...purchase.paid, amount: 1 } }, { eventId })).status).toBe(400);
});

test("an order that is cancelled in the moment it is paid stays cancelled and asks for a refund", async () => {
  const { variants } = await createProduct({ sizes: [{ stock: 5 }] });
  const purchase = await checkout([[variants[0], 2]]);
  const payment = await prisma.payment.findFirst({ where: { orderId: purchase.order.id } });

  // The confirmation has read the order (still PENDING) and waits for the
  // payment's row, which is held here. Meanwhile the order is cancelled.
  let confirming;
  await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM "payments" WHERE "id" = ${payment.id}::uuid FOR UPDATE`;
    confirming = paymentService.finalizeCapturedPayment({
      paymentId: payment.id,
      providerPaymentId: purchase.paid.id,
      payload: purchase.paid,
    });
    await somebodyWaits();
    await orderService.cancelOrder(purchase.user.id, purchase.order.id);
  });

  expect(await confirming).toMatchObject({ confirmed: false, refundRequired: true });
  expect(await stateOf(purchase)).toEqual({ order: "CANCELLED", payment: "PAID" });
  expect(await stockOf(variants[0])).toBe(5);
});

describe("leaving an order that is not paid for a new one", () => {
  const leave = ({ user, order }) => as(user).post(`/orders/${order.id}/cancel`).send({ unpaidOnly: true });

  test("cancels it and gives the stock back", async () => {
    const { variants } = await createProduct({ sizes: [{ stock: 5 }] });
    const purchase = await checkout([[variants[0], 2]]);
    mockPayments.clear(); // the customer closed the payment window

    expect((await leave(purchase)).status).toBe(200);
    expect(await stateOf(purchase)).toEqual({ order: "CANCELLED", payment: "PENDING" });
    expect(await stockOf(variants[0])).toBe(5);
  });

  test("confirms it if Razorpay has the money and did not tell us yet", async () => {
    const { variants } = await createProduct({ sizes: [{ stock: 5 }] });
    const purchase = await checkout([[variants[0], 2]]);

    expect((await leave(purchase)).status).toBe(409);
    expect(await stateOf(purchase)).toEqual({ order: "CONFIRMED", payment: "PAID" });
    expect(await stockOf(variants[0])).toBe(3);
  });

  test("cancels nothing while Razorpay cannot be asked", async () => {
    const { variants } = await createProduct();
    const purchase = await checkout([[variants[0], 1]]);
    const ask = jest.spyOn(mockGateway.orders, "fetchPayments").mockRejectedValue(new Error("no connection"));

    expect((await leave(purchase)).status).toBe(503);
    expect(await stateOf(purchase)).toEqual({ order: "PENDING", payment: "PENDING" });
    ask.mockRestore();
  });

  test("leaves a paid order alone, which the customer can still cancel on the order's page", async () => {
    const { variants } = await createProduct();
    const purchase = await checkout([[variants[0], 1]]);
    await verify(purchase);

    expect((await leave(purchase)).status).toBe(409);
    expect((await stateOf(purchase)).order).toBe("CONFIRMED");
    expect((await as(purchase.user).post(`/orders/${purchase.order.id}/cancel`)).status).toBe(200);
  });
});

test("asks the database as often for eight sizes as for one", async () => {
  const { variants } = await createProduct({ sizes: Array.from({ length: 8 }, () => ({})) });
  const confirm = async (lines) => {
    const { paid } = await checkout(lines);
    const payment = await prisma.payment.findUnique({ where: { providerOrderId: paid.order_id } });
    const counted = await statementsOf(() =>
      paymentService.finalizeCapturedPayment({ paymentId: payment.id, providerPaymentId: paid.id, payload: paid }),
    );
    // Telling the customer and the shop about it begins meanwhile.
    return counted.statements.filter((sql) => !sql.includes("notification")).length;
  };
  const one = await confirm([[variants[0], 1]]);
  expect(await confirm(variants.map((variant) => [variant, 1]))).toBe(one);
});

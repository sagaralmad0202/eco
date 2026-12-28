// Idempotency end to end: the real middleware, the real request timeout and
// a real Express app, with the idempotency_keys table replaced by an
// in-memory store that honours the same SQL contract (unique userId+key,
// conditional reclaim). Answers "can a customer ever get two orders?".

const express = require("express");
const request = require("supertest");

jest.mock("../src/lib/prisma", () => {
  const { randomUUID } = require("crypto");
  const rows = new Map(); // id -> row
  const find = (userId, key) => [...rows.values()].find((r) => r.userId === userId && r.key === key);
  const copy = (r) => (r ? [{ ...r }] : []);
  return {
    __rows: rows,
    async $executeRaw(strings, ...args) {
      const sql = strings.join("?");
      if (sql.includes("INSERT INTO")) {
        const [key, userId, requestPath, requestHash, expiresAt] = args;
        if (find(userId, key)) return 0;
        const now = new Date();
        const id = randomUUID();
        rows.set(id, { id, key, userId, requestPath, requestHash, status: "PROCESSING",
          responseStatus: null, responseBody: null, createdAt: now, updatedAt: now, expiresAt });
        return 1;
      }
      if (sql.includes("UPDATE")) {
        const [id, requestHash, cutoff] = args;
        const row = rows.get(id);
        if (row && row.status === "PROCESSING" && row.requestHash === requestHash && row.updatedAt < cutoff) {
          row.updatedAt = new Date();
          return 1;
        }
        return 0;
      }
      throw new Error(`unexpected SQL: ${sql}`);
    },
    async $queryRaw(strings, ...args) {
      const sql = strings.join("?");
      if (sql.includes(`WHERE "userId"`)) return copy(find(args[0], args[1]));
      if (sql.includes(`WHERE "id"`)) return copy(rows.get(args[0]));
      throw new Error(`unexpected SQL: ${sql}`);
    },
    idempotencyKey: {
      async update({ where, data }) {
        Object.assign(rows.get(where.id), data, { updatedAt: new Date() });
      },
      async deleteMany({ where }) {
        const row = rows.get(where.id);
        if (row && (!where.status || row.status === where.status)) rows.delete(where.id);
        return { count: row ? 1 : 0 };
      },
    },
  };
});

const prisma = require("../src/lib/prisma");
const requestId = require("../src/middleware/requestId");
const requestTimeout = require("../src/middleware/requestTimeout");
const { idempotency, canonicalJson } = require("../src/middleware/idempotency");
const asyncHandler = require("../src/utils/asyncHandler");
const { errorHandler } = require("../src/middleware/errorHandler");
const { createOrderSchema } = require("../src/middleware/validators/order.validators");
const { createRazorpayOrderSchema } = require("../src/middleware/validators/payment.validators");

const USER = "8c04efed-21f2-4389-9782-e4ec3aacd702";
const ADDRESS = "1f6b0c1e-2d3a-4b5c-8d9e-0a1b2c3d4e5f";

function buildApp({ handlerDelayMs = 0, timeoutMs = 0 } = {}) {
  const created = [];
  const app = express();
  app.use(requestId);
  app.use(express.json());
  // Only requests marked x-test-short get the tiny deadline, so the retry
  // behaves like production (its own 25s budget comfortably covers the wait).
  const short = requestTimeout({ ms: timeoutMs, paymentMs: timeoutMs });
  const normal = requestTimeout({ ms: 5000, paymentMs: 5000 });
  app.use((req, res, next) => (req.headers["x-test-short"] ? short : normal)(req, res, next));
  app.use((req, res, next) => {
    req.user = { id: USER };
    next();
  });
  app.post(
    "/api/orders",
    idempotency({ inProgressWaitMs: 2000 }),
    asyncHandler(async (req, res) => {
      await new Promise((r) => setTimeout(r, handlerDelayMs));
      const order = { id: `order-${created.length + 1}`, addressId: req.body.addressId };
      created.push(order);
      res.status(201).json({ success: true, data: order });
    }),
  );
  app.use(errorHandler);
  return { app, created };
}

const place = (app, key, body = { addressId: ADDRESS }, { short = false } = {}) => {
  const req = request(app).post("/api/orders").set("Idempotency-Key", key);
  if (short) req.set("x-test-short", "1");
  return req.send(body);
};

beforeEach(() => prisma.__rows.clear());

describe("same Idempotency-Key", () => {
  test("twice in a row returns the same order and creates it once", async () => {
    const { app, created } = buildApp();
    const first = await place(app, "ord-key-0001");
    const second = await place(app, "ord-key-0001");

    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(second.body).toEqual(first.body);
    expect(created).toHaveLength(1);
  });

  test("double-click: two concurrent requests create ONE order and both get it", async () => {
    const { app, created } = buildApp({ handlerDelayMs: 300 });
    const [a, b] = await Promise.all([place(app, "ord-key-0002"), place(app, "ord-key-0002")]);

    expect(created).toHaveLength(1);
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(a.body.data.id).toBe(b.body.data.id);
  });

  test("different keys are different checkout attempts (two orders)", async () => {
    const { app, created } = buildApp();
    await place(app, "ord-key-0003");
    await place(app, "ord-key-0004");
    expect(created).toHaveLength(2);
  });

  test("reused with a different payload is rejected with 409", async () => {
    const { app } = buildApp();
    await place(app, "ord-key-0005");
    const res = await place(app, "ord-key-0005", { addressId: ADDRESS, couponCode: "SAVE10" });
    expect(res.status).toBe(409);
  });
});

describe("timeout while the order is being created", () => {
  test("the client's retry gets the original order, not a second one", async () => {
    // Handler takes 400ms; the deadline answers 503 at 100ms.
    const { app, created } = buildApp({ handlerDelayMs: 400, timeoutMs: 100 });

    const first = await place(app, "ord-key-0006", undefined, { short: true });
    expect(first.status).toBe(503);
    expect(first.body.error.code).toBe("REQUEST_TIMEOUT");

    // The web client auto-retries a POST that carries an Idempotency-Key.
    // Before the fix, the 503 marked the key FAILED and this ran the
    // handler again in parallel: two orders.
    const retry = await place(app, "ord-key-0006");
    expect(retry.status).toBe(201);
    expect(created).toHaveLength(1);
    expect(retry.body.data.id).toBe(created[0].id);
  });
});

describe("request body hashing", () => {
  test("nested keys are part of the hash (were dropped before)", () => {
    expect(canonicalJson({ a: { city: "Pune" } })).not.toBe(canonicalJson({ a: { city: "Delhi" } }));
  });

  test("key order does not matter, at any depth", () => {
    expect(canonicalJson({ b: 1, a: { y: 2, x: 1 } })).toBe(canonicalJson({ a: { x: 1, y: 2 }, b: 1 }));
  });

  test("flat bodies hash exactly as before, so stored keys still match", () => {
    const body = { couponCode: "X", addressId: "a" };
    expect(canonicalJson(body)).toBe(JSON.stringify(body, Object.keys(body).sort()));
  });
});

describe("the frontend can never set the price", () => {
  test("order creation ignores any client-sent total, price or amount", () => {
    const parsed = createOrderSchema.parse({ addressId: ADDRESS, total: "1.00", amount: 100, items: [{ price: 1 }] });
    expect(parsed).toEqual({ addressId: ADDRESS });
  });

  test("Razorpay order creation takes only the order id (amount comes from the DB)", () => {
    const parsed = createRazorpayOrderSchema.parse({ orderId: ADDRESS, amount: 100, currency: "USD" });
    expect(parsed).toEqual({ orderId: ADDRESS });
  });
});

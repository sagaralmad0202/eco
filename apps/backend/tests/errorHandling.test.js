// The error contract every client depends on: one envelope, correct status
// codes, Retry-After on 503/429, request ids for tracing, no internals leaked.
//
// A small app is assembled from the real middleware so each case is isolated
// from routing, auth and the database.

const express = require("express");
const request = require("supertest");
const { z } = require("zod");
const { Prisma } = require("@prisma/client");

const requestId = require("../src/middleware/requestId");
const requestTimeout = require("../src/middleware/requestTimeout");
const validate = require("../src/middleware/validate");
const asyncHandler = require("../src/utils/asyncHandler");
const ApiError = require("../src/utils/ApiError");
const { callUpstream } = require("../src/utils/upstream");
const { errorHandler, notFoundHandler } = require("../src/middleware/errorHandler");

function buildApp({ timeoutMs = 50 } = {}) {
  const app = express();
  app.use(requestId);
  app.use(express.json());
  app.use(requestTimeout({ ms: timeoutMs, uploadMs: timeoutMs * 4 }));

  const signup = z.object({ email: z.string().email(), age: z.number().int().min(18) });
  app.post("/signup", validate(signup), (req, res) => res.status(201).json({ success: true }));

  app.get("/not-found", () => {
    throw new ApiError(404, "Product not found", undefined, "PRODUCT_NOT_FOUND");
  });
  app.get("/bug", asyncHandler(async () => {
    throw new Error("column users.password_hash does not exist at /srv/app/db.js:42");
  }));
  app.get("/db-down", asyncHandler(async () => {
    throw new Prisma.PrismaClientInitializationError("Can't reach database server at db:5432", "6.19.3");
  }));
  app.get("/redis-down", asyncHandler(async () => {
    const err = new Error("connect ECONNREFUSED 127.0.0.1:6379");
    err.code = "ECONNREFUSED";
    throw err;
  }));
  app.get("/slow", asyncHandler(async (req, res) => {
    await new Promise((r) => setTimeout(r, timeoutMs * 3));
    res.json({ success: true, late: true }); // after the timeout already answered
  }));
  app.get("/upstream", asyncHandler(async (req, res) => {
    const data = await callUpstream("Razorpay", () => new Promise(() => {}), { timeoutMs: 10 });
    res.json(data);
  }));

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}

describe("error envelope", () => {
  const app = buildApp();

  test("validation failures are 422 with field-level details", async () => {
    const res = await request(app).post("/signup").send({ email: "nope", age: 12 });
    expect(res.status).toBe(422);
    expect(res.body).toMatchObject({
      success: false,
      error: { code: "VALIDATION_ERROR", message: "Validation failed" },
    });
    expect(res.body.error.details).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ field: "email" }),
        expect.objectContaining({ field: "age" }),
      ]),
    );
    // Legacy mirror kept for the mobile app.
    expect(res.body.message).toBe("Validation failed");
    expect(res.body.details).toEqual(res.body.error.details);
  });

  test("ApiError keeps its status, message and custom code", async () => {
    const res = await request(app).get("/not-found");
    expect(res.status).toBe(404);
    expect(res.body.error).toEqual({ code: "PRODUCT_NOT_FOUND", message: "Product not found" });
  });

  test("unknown routes get a generic 404 that doesn't echo the path", async () => {
    const res = await request(app).get("/api/secret-admin-thing");
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe("ROUTE_NOT_FOUND");
    expect(JSON.stringify(res.body)).not.toContain("secret-admin-thing");
  });

  test("unexpected errors are a generic 500 with no stack or internal text", async () => {
    const res = await request(app).get("/bug");
    expect(res.status).toBe(500);
    expect(res.body.error).toEqual({ code: "INTERNAL_ERROR", message: "Something went wrong" });
    expect(res.body.stack).toBeUndefined(); // NODE_ENV=test, like production
    const raw = JSON.stringify(res.body);
    expect(raw).not.toContain("password_hash");
    expect(raw).not.toContain("/srv/app");
  });
});

describe("dependency failures return 503, not a crash", () => {
  const app = buildApp();

  test("database unreachable → 503 DATABASE_UNAVAILABLE with Retry-After", async () => {
    const res = await request(app).get("/db-down");
    expect(res.status).toBe(503);
    expect(res.headers["retry-after"]).toBe("10");
    expect(res.body.error.code).toBe("DATABASE_UNAVAILABLE");
    expect(JSON.stringify(res.body)).not.toContain("db:5432");
  });

  test("Redis/network refusal → 503 UPSTREAM_UNAVAILABLE", async () => {
    const res = await request(app).get("/redis-down");
    expect(res.status).toBe(503);
    expect(res.headers["retry-after"]).toBe("5");
    expect(res.body.error.code).toBe("UPSTREAM_UNAVAILABLE");
    expect(JSON.stringify(res.body)).not.toContain("6379");
  });

  test("callUpstream turns a hung provider into a named 503", async () => {
    const res = await request(app).get("/upstream");
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("UPSTREAM_UNAVAILABLE");
    expect(res.body.error.message).toMatch(/Razorpay is temporarily unavailable/);
  });
});

describe("request timeout", () => {
  test("a slow handler gets a 503 REQUEST_TIMEOUT, and its late reply doesn't crash", async () => {
    const app = buildApp({ timeoutMs: 40 });
    const res = await request(app).get("/slow");
    expect(res.status).toBe(503);
    expect(res.body.error.code).toBe("REQUEST_TIMEOUT");
    expect(res.headers["retry-after"]).toBe("2");
    // Let the handler finish; ERR_HTTP_HEADERS_SENT must be absorbed.
    await new Promise((r) => setTimeout(r, 150));
  });

  test("whatever checks or stores a password may take longer", async () => {
    const slow = express();
    slow.use(requestTimeout({ ms: 30, paymentMs: 5000 }));
    slow.use((_req, res) => setTimeout(() => res.headersSent || res.send("done"), 90));
    const status = async (method, path) => [`${method} ${path}`, (await request(slow)[method](path)).status];
    const longer = [
      ["post", "/api/auth/login"],
      ["post", "/api/auth/register"],
      ["post", "/api/auth/reset-password"],
      ["post", "/api/auth/change-password"],
      ["post", "/api/auth/oauth/google/native"],
      ["get", "/api/auth/oauth/google/callback?code=x"],
      ["delete", "/api/users/me"],
      ["delete", "/api/account/me"],
    ];
    const usual = [
      ["get", "/api/auth/me"],
      ["post", "/api/auth/refresh"],
      ["post", "/api/auth/logout"],
      ["get", "/api/users/me"],
    ];
    const answers = Object.fromEntries(await Promise.all([...longer, ...usual].map((one) => status(...one))));
    expect(answers).toEqual(
      Object.fromEntries([...longer.map(([m, p]) => [`${m} ${p}`, 200]), ...usual.map(([m, p]) => [`${m} ${p}`, 503])]),
    );
  });
});

describe("request id tracing", () => {
  const app = buildApp();

  test("every response carries X-Request-Id, and errors repeat it in the body", async () => {
    const res = await request(app).get("/bug");
    expect(res.headers["x-request-id"]).toMatch(/^[\w-]{8,64}$/);
    expect(res.body.requestId).toBe(res.headers["x-request-id"]);
  });

  test("a well-formed inbound id from the web client is kept end to end", async () => {
    const id = "6f1c2d9e-8a4b-4c3d-9e2f-1a2b3c4d5e6f";
    const res = await request(app).get("/not-found").set("X-Request-Id", id);
    expect(res.headers["x-request-id"]).toBe(id);
    expect(res.body.requestId).toBe(id);
  });

  test("a malformed inbound id (spaces, oversized, odd characters) is replaced", async () => {
    const res = await request(app).get("/not-found").set("X-Request-Id", "x; level=fatal msg=forged");
    expect(res.headers["x-request-id"]).not.toContain("forged");
    expect(res.headers["x-request-id"]).toMatch(/^[\w-]{8,64}$/);
  });
});

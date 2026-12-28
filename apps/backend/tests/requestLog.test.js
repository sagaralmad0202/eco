const express = require("express");
const request = require("supertest");

// The real logger, but writing into lists: the lines as they are, and read again.
const mockRaw = [];
const mockLines = [];
jest.mock("pino", () => {
  const actual = jest.requireActual("pino");
  const destination = () => ({
    write(line) {
      mockRaw.push(line);
      mockLines.push(JSON.parse(line));
    },
  });
  return Object.assign((options, output) => actual({ ...options, level: "debug" }, output), actual, { destination });
});

const logger = require("../src/lib/logger");
const requestContext = require("../src/lib/requestContext");
const requestId = require("../src/middleware/requestId");
const requestLog = require("../src/middleware/requestLog");
const { errorHandler, notFoundHandler } = require("../src/middleware/errorHandler");
const ApiError = require("../src/utils/ApiError");
const { safeUrl } = require("../src/utils/safeUrl");

const app = express();
app.use(requestId, requestLog, express.json());
app.post("/api/orders/:id", async (req, res) => {
  req.routePattern = "/api/orders/:id";
  req.user = { id: "user-1" };
  requestContext.add({ userId: req.user.id });
  await new Promise((resolve) => setTimeout(resolve, 5));
  logger.info({ step: "stock" }, "Somewhere deep inside");
  res.json({});
});
app.get("/api/health", (req, res) => res.json({}));
app.get("/api/hangs", () => {});
app.get("/api/refused", (req, res, next) => next(ApiError.conflict("Only 2 left")));
app.get("/api/broken", (req, res, next) => next(new Error("no such column")));
app.use(notFoundHandler, errorHandler);

const settled = () => new Promise((resolve) => setTimeout(resolve, 30));
beforeEach(() => {
  mockRaw.length = 0;
  mockLines.length = 0;
});

test("a request leaves one line that says what, who, how and how long", async () => {
  const { headers } = await request(app).post("/api/orders/42?coupon=X").send({ note: "ring twice" });
  await settled();
  const [inside, line] = mockLines;
  expect(line).toEqual({
    level: "info",
    time: expect.stringMatching(/^\d{4}-\d\d-\d\dT.*Z$/),
    service: "eco-api",
    version: expect.any(String),
    instance: expect.any(String),
    requestId: headers["x-request-id"],
    userId: "user-1",
    method: "POST",
    route: "/api/orders/:id",
    url: "/api/orders/42?coupon=X",
    status: 200,
    durationMs: expect.any(Number),
    msg: "request completed",
  });
  // Written by code that knows nothing about the request.
  expect(inside).toMatchObject({ step: "stock", requestId: headers["x-request-id"], userId: "user-1" });
});

test("a refusal says why, and an error comes with its details", async () => {
  await request(app).get("/api/refused");
  await request(app).get("/api/broken");
  await settled();
  expect(mockLines.map(({ level, status, code, reason, msg }) => [level, status, code, reason, msg])).toEqual([
    ["warn", 409, "CONFLICT", "Only 2 left", "request completed"],
    ["error", undefined, "INTERNAL_ERROR", undefined, "Request failed"],
    ["error", 500, "INTERNAL_ERROR", undefined, "request errored"],
  ]);
  expect(mockLines[1].err).toMatchObject({ message: "no such column", stack: expect.stringContaining("requestLog.test") });
  expect(new Set(mockLines.map((line) => line.requestId)).size).toBe(2);
});

test("no line repeats a name or carries the headers of the request", async () => {
  await request(app).post("/api/orders/42").set("User-Agent", "browser-1").set("X-Forwarded-For", "203.0.113.9").send({});
  await request(app).get("/api/broken").set("User-Agent", "browser-1").set("X-Forwarded-For", "203.0.113.9");
  await settled();
  expect(mockRaw).toHaveLength(4);
  for (const line of mockRaw) {
    expect(line).not.toMatch(/browser-1|203\.0\.113\.9|"headers"/);
    // Reading the line again would hide a name that is there twice.
    for (const name of ["requestId", "userId", "service", "time", "level"]) {
      expect(line.split(`"${name}":`).length).toBeLessThanOrEqual(2);
    }
  }
});

test("a visitor who leaves early still shows up, with the id", async () => {
  await request(app).get("/api/hangs").set("X-Request-Id", "left-early-1").timeout(30).catch(() => {});
  await settled();
  expect(mockLines).toEqual([expect.objectContaining({ requestId: "left-early-1", msg: "request aborted" })]);
});

test("health checks do not fill the log", async () => {
  await request(app).get("/api/health");
  await settled();
  expect(mockLines).toEqual([]);
});

test("secrets do not reach the log, wherever they are", () => {
  logger.info({
    password: "s3cret-1",
    user: { passwordHash: "s3cret-2" },
    req: { body: { newPassword: "s3cret-3" }, headers: { authorization: "Bearer s3cret-4", cookie: "accessToken=s3cret-5" } },
    job: { data: { resetUrl: "https://shop/reset?token=s3cret-6" } },
  });
  expect(JSON.stringify(mockLines)).not.toContain("s3cret");
  expect(JSON.stringify(mockLines).match(/\[Redacted\]/g)).toHaveLength(6);
});

test.each([
  ["/api/products?page=2&search=red%20shirt", "/api/products?page=2&search=red%20shirt"],
  ["/api/auth/verify-email?token=abc", "/api/auth/verify-email?token=[Redacted]"],
  ["/api/auth/oauth/google/callback?state=x&code=y&scope=email", "/api/auth/oauth/google/callback?state=[Redacted]&code=[Redacted]&scope=email"],
  ["/api/admin/customers?page=1&q=asha%40example.test", "/api/admin/customers?page=1&q=[Redacted]"],
  ["/api/orders", "/api/orders"],
  [undefined, ""],
])("the address %s is logged as %s", (address, logged) => {
  expect(safeUrl(address)).toBe(logged);
});

test("a wrong query is logged without its values", () => {
  // As Prisma words it.
  const wrong = new Error(
    '\nInvalid `prisma.user.create()` invocation:\n\n{\n  data: {\n    fullName: "Asha",\n+   passwordHash: String\n  }\n}\n\n' +
      "Argument `passwordHash` is missing.",
  );
  const away = new Error("\nInvalid `prisma.user.count()` invocation:\n\n\nCan't reach database server\n\nPlease make sure it is running.");
  logger.error({ err: wrong }, "Failed");
  logger.error({ err: Object.assign(new ApiError(503, "Try again"), { cause: wrong }) }, "Failed");
  logger.error({ err: away }, "Failed");
  expect(mockRaw.join()).not.toContain("Asha");
  expect(mockLines[0].err.message).toBe("`prisma.user.create()`: Argument `passwordHash` is missing.");
  expect(mockLines[0].err.stack).toContain("Argument `passwordHash` is missing.\n    at ");
  expect(mockLines[1].err.message).toBe("Try again: `prisma.user.create()`: Argument `passwordHash` is missing.");
  expect(mockLines[2].err.message).toBe("`prisma.user.count()`: Can't reach database server\n\nPlease make sure it is running.");
});

test("no email address gets into the log, on whatever way", () => {
  const refusal = Object.assign(new Error("550 <asha.rao+shop@mail.example.test>: unknown\nasha@example.test gone"), {
    rejected: ["asha@example.test"],
  });
  logger.warn({ err: refusal, link: "/reset?email=asha%40example.test" }, "Not sent to asha@example.test");
  logger.info({ path: "node_modules/@prisma/client", version: "express@4.22.3", quote: 'a "b" \u0001asha@example.test' });
  expect(mockRaw.join()).not.toMatch(/asha/i);
  const [warning, other] = mockLines;
  expect(warning.msg).toBe("Not sent to [address]");
  expect(warning.err.message).toBe("550 <[address]>: unknown\n[address] gone");
  // What only looks like one stays.
  expect(other).toMatchObject({ path: "node_modules/@prisma/client", version: "express@4.22.3" });

  // A very long word must not stop the server.
  const started = performance.now();
  logger.info({ long: `${"a".repeat(500_000)} @` });
  expect(performance.now() - started).toBeLessThan(500);
});

jest.mock("../src/lib/logger", () => ({ info: jest.fn(), warn: jest.fn(), error: jest.fn() }));
const logger = require("../src/lib/logger");
const latency = require("../src/lib/latency");
const requestContext = require("../src/lib/requestContext");

const answer = (ms, more) =>
  latency.requestDone({ method: "GET", route: "/api/products", status: 200, ms, ...more });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

beforeEach(() => {
  latency.resetForTesting();
  jest.clearAllMocks();
});

test("the times are those that 50, 95 and 99 of 100 answers did not exceed", () => {
  for (let ms = 100; ms >= 1; ms -= 1) answer(ms);
  answer(5000, { status: latency.GIVEN_UP }); // nobody knows how long it would have taken
  answer(60, { method: "POST", route: "/api/orders", status: 503 });
  const { total, routes, points } = latency.report({ minutes: 60, stepMinutes: 5 });
  expect(routes).toEqual([
    { method: "GET", route: "/api/products", target: 700, requests: 101, failed: 0, p50: 50, p95: 95, p99: 99 },
    { method: "POST", route: "/api/orders", target: 800, requests: 1, failed: 1, p50: 60, p95: 60, p99: 60 },
  ]);
  expect(total).toMatchObject({ requests: 102, failed: 1 });
  expect(points).toHaveLength(12);
  expect(points.at(-1)).toMatchObject({ requests: 102 });
  expect(points[0]).toMatchObject({ requests: 0, p95: null });
});

test("a slow address is reported once, and once more when it is fast again", () => {
  for (let i = 0; i < 19; i += 1) answer(900);
  latency.lookForSlowRoutes();
  expect(logger.warn).not.toHaveBeenCalled(); // too few to say so
  answer(900);
  latency.lookForSlowRoutes();
  latency.lookForSlowRoutes();
  expect(logger.warn).toHaveBeenCalledTimes(1);
  expect(logger.warn.mock.calls[0][0]).toEqual({ slowRoute: "GET /api/products", p95Ms: 900, targetMs: 700, requests: 20 });
  for (let i = 0; i < 500; i += 1) answer(20);
  latency.lookForSlowRoutes();
  latency.lookForSlowRoutes();
  expect(logger.info).toHaveBeenCalledTimes(1);
});

test("waiting for others is added up, and counted once when it happens at the same time", async () => {
  await requestContext.run({}, async () => {
    const outside = requestContext.outside();
    await Promise.all([outside.time(() => wait(60)), outside.time(() => wait(60))]);
    await expect(outside.time(async () => { throw new Error("away"); })).rejects.toThrow("away");
    expect(outside.total()).toBeGreaterThanOrEqual(55);
    expect(outside.total()).toBeLessThan(110);
  });
});

// The limits without Redis must behave like the Lua scripts. Both get the same
// random operations at the same moments, and every answer is compared.
const RedisMock = require("ioredis-mock");
const env = require("../src/config/env");
const redis = require("../src/lib/redis");
const memoryStore = require("../src/lib/rateLimiter/memoryStore");
const { checkSlidingWindow } = require("../src/lib/rateLimiter/limiter");
const { loginThrottle, completeLoginAttempt } = require("../src/middleware/loginThrottle");

const saved = { ...env };
const clock = { now: 0 };
let mock;

/** The Lua scripts take the time from Redis; here both sides read `clock`. */
function mockWithClock() {
  const client = new RedisMock();
  client.defineCommand = (name, { lua, numberOfKeys }) => {
    client[name] = (...args) =>
      client.eval(
        lua.replace(
          /redis\.call\(\s*["']TIME["']\s*\)/g,
          `{ '${Math.floor(clock.now / 1000)}', '${(clock.now % 1000) * 1000}' }`,
        ),
        numberOfKeys,
        ...args,
      );
  };
  return client;
}

// The same "random" numbers on every run, so a failure can be repeated.
function random(seed) {
  let state = seed;
  return (max) => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return Math.floor((state / 2147483648) * max);
  };
}

const withRedis = async (work) => {
  redis._setRedisClientForTesting(mock, true);
  return work();
};
const withoutRedis = async (work) => {
  redis._setRedisClientForTesting(null, false);
  return work();
};

beforeEach(async () => {
  Object.assign(env, saved, {
    RATE_LIMIT_ENABLED: true,
    REDIS_URL: undefined,
    LOGIN_MAX_ATTEMPTS: 3,
    LOGIN_WINDOW_MS: 60_000,
    LOGIN_BLOCK_DURATION_MS: 45_000,
    LOGIN_ATTEMPT_LEASE_MS: 10_000,
  });
  process.env.USE_REDIS_MOCK = "false";
  // tests/setup.js gives every test a Redis; here there is none unless asked for.
  redis._setRedisClientForTesting(null, false);
  clock.now = 1_798_000_000_000;
  jest.spyOn(Date, "now").mockImplementation(() => clock.now);
  mock = mockWithClock();
  await mock.flushall();
  memoryStore.clearForTesting();
});
afterEach(() => {
  jest.restoreAllMocks();
  redis._setRedisClientForTesting(null, false);
  process.env.USE_REDIS_MOCK = "true";
  Object.assign(env, saved);
});

test("sliding window: 600 random requests get the same answers as in Redis", async () => {
  const pick = random(7);
  let refused = 0;
  for (let i = 0; i < 600; i += 1) {
    clock.now += pick(4) * 250;
    const key = `parity:window:${pick(3)}`;
    const expected = await withRedis(() => checkSlidingWindow(key, 5, 10_000));
    const actual = await withoutRedis(() => checkSlidingWindow(key, 5, 10_000));
    expect({ i, ...actual }).toEqual({ i, ...expected });
    if (!actual.allowed) refused += 1;
  }
  // Otherwise the comparison would say little.
  expect(refused).toBeGreaterThan(50);
});

test("sign-in attempts: 1500 random steps get the same answers as in Redis", async () => {
  const pick = random(11);
  const headers = ["X-RateLimit-Remaining", "X-RateLimit-Reset", "Retry-After"];
  const response = () => {
    const res = { status: 200, seen: {} };
    return {
      result: res,
      res: {
        setHeader: (name, value) => {
          if (headers.includes(name)) res.seen[name] = value;
        },
        status(code) {
          res.status = code;
          return this;
        },
        json: () => {},
      },
    };
  };
  const acquire = async (email) => {
    const req = { body: { email }, headers: {}, id: "test" };
    const { res, result } = response();
    await loginThrottle(req, res, () => {});
    return { req, result };
  };
  const finish = async (req, outcome) => {
    try {
      await completeLoginAttempt(req, outcome);
      return "done";
    } catch (err) {
      return err.statusCode;
    }
  };

  const open = [];
  const seen = { 200: 0, 429: 0, done: 0, 503: 0 };
  for (let i = 0; i < 1500; i += 1) {
    // Whole seconds, so that many steps land exactly on the end of a block or lease.
    clock.now += pick(4) === 0 ? pick(21) * 1000 : pick(2) * 1000;
    if (open.length && pick(5) < 2) {
      const [pair] = open.splice(pick(open.length), 1);
      const outcome = ["success", "failure", "failure", "failure", "release"][pick(5)];
      const expected = await withRedis(() => finish(pair.redis, outcome));
      const actual = await withoutRedis(() => finish(pair.memory, outcome));
      expect({ i, outcome, actual }).toEqual({ i, outcome, actual: expected });
      seen[actual] += 1;
    } else {
      const email = `shopper${pick(4)}@example.test`;
      const expected = await withRedis(() => acquire(email));
      const actual = await withoutRedis(() => acquire(email));
      expect({ i, ...actual.result }).toEqual({ i, ...expected.result });
      seen[actual.result.status] += 1;
      if (actual.req.loginAttempt) open.push({ redis: expected.req, memory: actual.req });
    }
  }
  for (const count of Object.values(seen)) expect(count).toBeGreaterThan(50);
});

test("without Redis an account is locked after too many wrong passwords, and only that one", async () => {
  const attempt = async (email, outcome) => {
    const req = { body: { email }, headers: {}, id: "test" };
    const next = jest.fn();
    const res = { setHeader: () => {}, status: jest.fn().mockReturnThis(), json: () => {} };
    await loginThrottle(req, res, next);
    if (next.mock.calls.length) await completeLoginAttempt(req, outcome);
    return next.mock.calls.length ? 200 : res.status.mock.calls[0][0];
  };
  expect(redis.isRedisConfigured()).toBe(false);
  for (let i = 0; i < 3; i += 1) expect(await attempt("a@example.test", "failure")).toBe(200);
  expect(await attempt("A@Example.test ", "failure")).toBe(429);
  expect(await attempt("b@example.test", "success")).toBe(200);
  clock.now += 45_000;
  expect(await attempt("a@example.test", "success")).toBe(200);
});

test("the memory it may use is limited", () => {
  const { hitWindow, MAX_KEYS } = memoryStore;
  expect(hitWindow("first", 1, 60_000).allowed).toBe(true);
  expect(hitWindow("first", 1, 60_000).allowed).toBe(false);
  for (let i = 0; i < MAX_KEYS; i += 1) hitWindow(`key-${i}`, 1, 60_000);
  // The oldest entry made room, so it counts from the beginning again.
  expect(hitWindow("first", 1, 60_000).allowed).toBe(true);
  expect(hitWindow(`key-${MAX_KEYS - 1}`, 1, 60_000).allowed).toBe(false);
});

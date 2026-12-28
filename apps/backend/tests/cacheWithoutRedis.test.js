const env = require("../src/config/env");
const redis = require("../src/lib/redis");
const cache = require("../src/lib/cache");
const memory = require("../src/lib/cache/memoryStore");

// tests/setup.js gives every test an empty mock of Redis.
const redisGoesAway = () => redis._setRedisClientForTesting(redis.getRedisClient(), false);
const redisComesBack = () => redis._setRedisClientForTesting(redis.getRedisClient(), true);

function withoutRedis() {
  const before = { url: env.REDIS_URL, mock: process.env.USE_REDIS_MOCK };
  env.REDIS_URL = undefined;
  process.env.USE_REDIS_MOCK = "false";
  redis._setRedisClientForTesting(null, false);
  return () => {
    env.REDIS_URL = before.url;
    process.env.USE_REDIS_MOCK = before.mock;
  };
}

afterEach(() => {
  jest.useRealTimers();
  env.CACHE_ENABLED = true;
});

describe("the memory of one server", () => {
  beforeEach(() => jest.useFakeTimers());

  test("keeps a value until its time is up, never longer than a minute", () => {
    expect(memory.set("cache:test:a", '"a"', 5)).toBe(5);
    expect(memory.set("cache:test:b", '"b"', 600)).toBe(memory.MAX_SECONDS);

    jest.advanceTimersByTime(4_999);
    expect(memory.get("cache:test:a")).toBe('"a"');
    jest.advanceTimersByTime(1);
    expect(memory.get("cache:test:a")).toBeNull();
    jest.advanceTimersByTime(54_999);
    expect(memory.get("cache:test:b")).toBe('"b"');
    jest.advanceTimersByTime(1);
    expect(memory.get("cache:test:b")).toBeNull();
    expect(memory.size()).toEqual({ entries: 0, chars: 0 });
  });

  test("makes room by dropping what was used longest ago", () => {
    const big = "x".repeat(1_000_000);
    for (let i = 0; i < 20; i += 1) memory.set(`cache:test:${i}`, big, 60);
    expect(memory.size()).toEqual({ entries: 20, chars: memory.MAX_CHARS });
    memory.get("cache:test:0");

    memory.set("cache:test:new", big, 60);

    expect(memory.size()).toEqual({ entries: 20, chars: memory.MAX_CHARS });
    expect(memory.get("cache:test:0")).toBe(big);
    expect(memory.get("cache:test:1")).toBeNull();
  });

  test("counts a replaced value once", () => {
    memory.set("cache:test:a", "12345", 60);
    memory.set("cache:test:a", "12", 60);
    expect(memory.size()).toEqual({ entries: 1, chars: 2 });
  });

  test("keeps neither personal data nor something huge", () => {
    expect(memory.set("cache:user:profile:1", "{}", 60)).toBe(0);
    expect(memory.set("cache:test:huge", "x".repeat(1_000_001), 60)).toBe(0);
    expect(memory.size().entries).toBe(0);
  });

  test("deletes exactly the keys that fit a pattern", () => {
    const keys = ["cache:product:id:1", "cache:products:list:1", "cache:products:list:facets:1", "cache:x.y:1", "cache:xzy:1"];
    const left = (pattern) => {
      memory.clear();
      for (const key of keys) memory.set(key, "1", 60);
      const removed = memory.removePattern(pattern);
      const rest = keys.filter((key) => memory.get(key));
      expect(removed).toBe(keys.length - rest.length);
      return rest;
    };
    expect(left("cache:products:list:*")).toEqual([keys[0], keys[3], keys[4]]);
    expect(left("cache:product:*")).toEqual(keys.slice(1));
    expect(left("cache:products:list:1")).toEqual(keys.filter((key) => key !== keys[1]));
    expect(left("cache:products:list")).toEqual(keys);
    expect(left("cache:x.y:*")).toEqual(keys.filter((key) => key !== keys[3]));
    expect(left("cache:*:1")).toEqual([]);
  });
});

describe("without a Redis", () => {
  let restore;
  beforeEach(() => {
    restore = withoutRedis();
  });
  afterEach(() => restore());

  test("the second visitor is answered from memory, until something changes", async () => {
    const read = jest.fn().mockResolvedValue({ price: "10.00" });
    const page = () => cache.wrap("cache:product:slug:coat", 600, read);
    expect(await page()).toEqual({ price: "10.00" });
    expect(await page()).toEqual({ price: "10.00" });
    expect(read).toHaveBeenCalledTimes(1);
    expect(cache.getMetrics()).toMatchObject({ store: "memory", isReady: false, hits: 1, misses: 1, errors: 0 });

    expect(await cache.del("cache:product:slug:coat")).toBe(true);
    read.mockResolvedValue({ price: "12.00" });
    expect(await page()).toEqual({ price: "12.00" });
  });

  test("nobody can change what is stored", async () => {
    await cache.set("cache:test:list", [{ name: "Coat" }], 60);
    (await cache.get("cache:test:list"))[0].name = "changed";
    expect(await cache.get("cache:test:list")).toEqual([{ name: "Coat" }]);
  });

  test("CACHE_ENABLED=false keeps nothing at all", async () => {
    env.CACHE_ENABLED = false;
    const read = jest.fn().mockResolvedValue(1);
    await cache.wrap("cache:test:a", 60, read);
    await cache.wrap("cache:test:a", 60, read);
    expect(read).toHaveBeenCalledTimes(2);
    expect(cache.getMetrics().store).toBe("off");
  });
});

describe("a change while data is being read", () => {
  /** A read from the database that can be stopped halfway. */
  function slowRead() {
    const calls = [];
    const read = () => new Promise((resolve) => calls.push(resolve));
    return { read, calls };
  }
  const settle = () => new Promise((resolve) => setImmediate(resolve));
  async function until(condition) {
    for (let i = 0; i < 100 && !condition(); i += 1) await settle();
    expect(condition()).toBe(true);
  }

  test.each(["redis", "memory"])("is not overwritten with the old data (%s)", async (store) => {
    const restore = store === "memory" ? withoutRedis() : () => {};
    const { read, calls } = slowRead();
    const page = () => cache.wrap("cache:product:slug:coat", 600, read);

    const early = page();
    await until(() => calls.length === 1);
    await cache.del("cache:product:slug:coat");
    // Asked after the change: must not wait for the answer from before it.
    const late = page();
    await until(() => calls.length === 2);
    calls[1]("new");
    expect(await late).toBe("new");
    calls[0]("old");
    expect(await early).toBe("old");

    expect(await cache.get("cache:product:slug:coat")).toBe("new");
    restore();
  });

  test("also counts when another server made it", async () => {
    const { read, calls } = slowRead();
    const early = cache.wrap("cache:products:list:1", 600, read);
    await until(() => calls.length === 1);
    // What another server writes when it deletes something in this group.
    await redis.getRedisClient().set("cache:version:products", "changed-elsewhere");
    calls[0]("old");
    expect(await early).toBe("old");
    expect(await cache.get("cache:products:list:1")).toBeNull();
  });

  test("in another group does not matter", async () => {
    const { read, calls } = slowRead();
    const early = cache.wrap("cache:products:list:1", 600, read);
    await until(() => calls.length === 1);
    await cache.del("cache:review:summary:1");
    calls[0]("still right");
    await early;
    expect(await cache.get("cache:products:list:1")).toBe("still right");
  });
});

describe("while Redis is away", () => {
  test("this server uses its own memory, and Redis is told of the changes later", async () => {
    await cache.set("cache:product:slug:coat", "old", 600);
    await cache.set("cache:product:slug:shoe", "right", 600);
    await cache.set("cache:products:list:1", "old", 600);

    redisGoesAway();
    expect(await cache.get("cache:product:slug:coat")).toBeNull();
    expect(await cache.del("cache:product:slug:coat")).toBe(false);
    expect(await cache.delPattern("cache:products:list:*")).toBe(false);
    await cache.set("cache:product:slug:coat", "new", 600);
    expect(await cache.get("cache:product:slug:coat")).toBe("new");

    redisComesBack();
    expect(await cache.get("cache:product:slug:coat")).toBeNull();
    expect(await cache.get("cache:products:list:1")).toBeNull();
    expect(await cache.get("cache:product:slug:shoe")).toBe("right");
  });

  test("another server learns of the change as well", async () => {
    const before = await redis.getRedisClient().get("cache:version:products");
    redisGoesAway();
    await cache.delPattern("cache:products:list:*");
    redisComesBack();
    await cache.versionOf("products");
    expect(await redis.getRedisClient().get("cache:version:products")).not.toBe(before);
  });

  test("a very long list of changes is shortened to their groups", async () => {
    await cache.set("cache:product:id:never-changed", "gone too", 600);
    await cache.set("cache:review:summary:1", "stays", 600);
    redisGoesAway();
    for (let i = 0; i < 501; i += 1) await cache.del(`cache:product:id:${i}`);
    redisComesBack();
    expect(await cache.get("cache:product:id:never-changed")).toBeNull();
    expect(await cache.get("cache:review:summary:1")).toBe("stays");
  });

  test("a command that fails is answered from memory and counted", async () => {
    const client = redis.getRedisClient();
    const failing = ["get", "set", "setex"].map((name) =>
      jest.spyOn(client, name).mockRejectedValue(new Error("Command timed out")),
    );
    const read = jest.fn().mockResolvedValue("from the database");
    expect(await cache.wrap("cache:products:list:1", 60, read)).toBe("from the database");
    expect(await cache.get("cache:products:list:1")).toBe("from the database");
    expect(cache.getMetrics().errors).toBeGreaterThan(0);
    failing.forEach((spy) => spy.mockRestore());
  });
});

test("the history of keys stays limited, however many different searches there are", async () => {
  for (let i = 0; i < 1_200; i += 1) {
    cache.cacheEventEmitter.recordEvent({ type: "CACHE_MISS", key: `cache:products:list:${i}` });
  }
  expect(cache.cacheEventEmitter.keyLifecycles.size).toBe(1_000);
  expect(cache.cacheEventEmitter.getKeyLifecycle("cache:products:list:0")).toEqual([]);
  expect(cache.cacheEventEmitter.getKeyLifecycle("cache:products:list:1199")).toHaveLength(1);
});

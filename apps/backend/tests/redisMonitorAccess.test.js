// The cache monitor can read and delete everything in the cache.
const request = require("supertest");
const env = require("../src/config/env");
const prisma = require("../src/lib/prisma");
const { set, get } = require("../src/lib/cache");
const { signAccessToken } = require("../src/utils/jwt");
const app = require("../src/app");

const ROUTES = [
  ["get", "/overview"],
  ["get", "/events"],
  ["get", "/events/recent"],
  ["get", "/keys"],
  ["get", "/keys/cache%3Aa"],
  ["get", "/lifecycle/cache%3Aa"],
  ["get", "/analytics"],
  ["post", "/keys/delete"],
  ["post", "/keys/invalidate"],
];
const person = (role) => ({ id: "a1a1a1a1-b2b2-4c3c-8d4d-e5e5e5e5e5e5", email: "x@shop.test", role, isActive: true });
const token = signAccessToken(person("ADMIN"));
const saved = { ...env };

let signedInAs;
beforeEach(() => {
  env.RATE_LIMIT_ENABLED = false;
  jest.spyOn(prisma.user, "findUnique").mockImplementation(async () => signedInAs);
});
afterEach(() => {
  jest.restoreAllMocks();
  Object.assign(env, saved);
});

const call = ([method, path], body) => {
  const req = request(app)[method](`/api/admin/redis${path}`).set("Authorization", `Bearer ${token}`);
  return body ? req.send(body) : req;
};

describe.each(["production", "development"])("with NODE_ENV=%s", (mode) => {
  beforeEach(() => Object.assign(env, { NODE_ENV: mode, LOCAL_DEV: mode === "development" }));

  test.each(ROUTES)("%s %s is closed to guests and customers", async (method, path) => {
    expect((await request(app)[method](`/api/admin/redis${path}`)).status).toBe(401);
    // A token in the address is not a sign-in.
    signedInAs = person("ADMIN");
    expect((await request(app)[method](`/api/admin/redis${path}?token=${token}`)).status).toBe(401);
    signedInAs = person("CUSTOMER");
    expect((await call([method, path])).status).toBe(403);
  });
});

describe("for an administrator", () => {
  beforeEach(() => {
    signedInAs = person("ADMIN");
  });

  test("the choices of the page work", async () => {
    await set("cache:monitor:a", { a: 1 }, 60);
    const { status, body } = await call(["get", "/keys?pattern=cache:monitor:*&cursor=0&type=STRING&limit=50"]);
    expect(status).toBe(200);
    expect(body.keys.map(({ key }) => key)).toEqual(["cache:monitor:a"]);
    expect((await call(["get", "/keys?pattern=&type="])).status).toBe(200);
    expect((await call(["get", "/events/recent?type=CACHE_SET&keyPattern=cache:monitor"])).body.data[0].key).toBe("cache:monitor:a");
    expect((await call(["get", "/analytics?range=5m"])).status).toBe(200);
  });

  test.each([
    ["get", "/keys?cursor=1;drop"],
    ["get", "/keys?limit=100000"],
    ["get", "/keys?type=everything"],
    ["get", "/keys?pattern=a&pattern=b"],
    ["get", "/analytics?range=forever"],
    ["get", "/events/recent?limit=-1"],
  ])("%s %s is refused", async (...route) => {
    expect((await call(route)).status).toBe(422);
  });

  test("deleting takes one key; a pattern has its own, limited action", async () => {
    await set("cache:monitor:a", 1, 60);
    expect((await call(["post", "/keys/delete"], { key: "cache:monitor:*" })).status).toBe(422);
    expect((await call(["post", "/keys/delete"], {})).status).toBe(422);
    expect((await call(["post", "/keys/invalidate"], { pattern: "*" })).status).toBe(400);
    expect(await get("cache:monitor:a")).toBe(1);
    expect((await call(["post", "/keys/delete"], { key: "cache:monitor:a" })).status).toBe(200);
    expect(await get("cache:monitor:a")).toBeNull();
  });

  test("a pattern in the event filter is text, not a regular expression", async () => {
    await set("cache:monitor:a", 1, 60);
    const started = Date.now();
    const { status, body } = await call(["get", `/events/recent?keyPattern=${encodeURIComponent("(a+)+$(((")}`]);
    expect(status).toBe(200);
    expect(body.data).toEqual([]);
    expect(Date.now() - started).toBeLessThan(1000);
  });

  test("the live stream greets, then sends every event", async () => {
    const server = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    try {
      const stop = new AbortController();
      const response = await fetch(`http://127.0.0.1:${server.address().port}/api/admin/redis/events`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: stop.signal,
      });
      expect(response.headers.get("content-type")).toContain("text/event-stream");
      const reader = response.body.getReader();
      let text = "";
      const until = async (part) => {
        while (!text.includes(part)) text += Buffer.from((await reader.read()).value).toString();
      };
      await until("event: connected");
      await set("cache:monitor:live", 1, 60);
      await until("cache:monitor:live");
      expect(text).toMatch(/\n\ndata: \{.*cache:monitor:live/);
      stop.abort();
    } finally {
      server.closeAllConnections();
      await new Promise((resolve) => server.close(resolve));
    }
  });
});

const express = require("express");
const request = require("supertest");
const env = require("../src/config/env");
const { trustedProxies, isProxyAddress } = require("../src/config/proxies");
const { isVisitorAddress } = require("../src/lib/rateLimiter/keys");

const ipFor = async (setting, forwarded) => {
  const app = express();
  app.set("trust proxy", trustedProxies(setting));
  app.get("/", (req, res) => res.send(req.ip));
  const req = request(app).get("/");
  if (forwarded) req.set("X-Forwarded-For", forwarded);
  return (await req).text.replace("::ffff:", "");
};

const VISITOR = "49.36.10.20";
const EDGE = "172.70.1.2"; // Cloudflare

test("the visitor is the first address from the right that is not a proxy", async () => {
  expect(await ipFor("cloudflare", `${VISITOR}, ${EDGE}, 10.1.2.3`)).toBe(VISITOR);
  expect(await ipFor("cloudflare", `${VISITOR}, ${EDGE}`)).toBe(VISITOR);
  expect(await ipFor("cloudflare", VISITOR)).toBe(VISITOR);
  expect(await ipFor("cloudflare", `2405:201:1:2::3, ${EDGE}`)).toBe("2405:201:1:2::3");
});

test("an address that the visitor sends along is not believed", async () => {
  expect(await ipFor("cloudflare", `1.1.1.1, ${VISITOR}, ${EDGE}`)).toBe(VISITOR);
  expect(await ipFor("cloudflare", `10.0.0.1, 127.0.0.1, ${VISITOR}, ${EDGE}`)).toBe(VISITOR);
});

test("a Cloudflare Worker is a visitor, not our proxy", async () => {
  const worker = "2a06:98c0:3600::103";
  expect(isProxyAddress(worker)).toBe(false);
  expect(isProxyAddress("2a06:98c0:1::1")).toBe(true);
  expect(await ipFor("cloudflare", `1.1.1.1, ${worker}, ${EDGE}`)).toBe(worker);
});

test("by default nobody is believed, and a list of our own proxies works as before", async () => {
  expect(await ipFor("false", VISITOR)).toBe("127.0.0.1");
  expect(await ipFor("127.0.0.1/8, ::1", VISITOR)).toBe(VISITOR);
});

test("on a public server a proxy's address never counts as a shopper", () => {
  const saved = env.PUBLIC_SERVER;
  try {
    env.PUBLIC_SERVER = true;
    expect(isVisitorAddress(VISITOR)).toBe(true);
    expect(isVisitorAddress("2405:201:1:2::3")).toBe(true);
    for (const address of [EDGE, "::ffff:172.70.1.2", "10.1.2.3", "127.0.0.1", "::1", "nonsense", undefined]) {
      expect(isVisitorAddress(address)).toBe(false);
    }
    env.PUBLIC_SERVER = false;
    expect(isVisitorAddress("127.0.0.1")).toBe(true);
  } finally {
    env.PUBLIC_SERVER = saved;
  }
});

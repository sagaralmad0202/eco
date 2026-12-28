const mockWarn = jest.fn();
jest.mock("../src/lib/logger", () => ({ ...require("pino")({ level: "silent" }), warn: mockWarn }));

const express = require("express");
const jwt = require("jsonwebtoken");
const request = require("supertest");
const env = require("../src/config/env");
const { createRateLimiterMiddleware } = require("../src/middleware/rateLimiter");
const { visitorAddress } = require("../src/utils/visitorAddress");

const SECRET = "only-for-this-test-".repeat(2);
const VISITOR = "49.36.10.20";

// As Netlify does it: docs.netlify.com, "Signed proxy redirects".
const sign = (secret = SECRET, claims = {}, options = {}) =>
  jwt.sign(
    {
      deploy_context: "production",
      exp: Math.floor(Date.now() / 1000) + 60,
      iss: "netlify",
      netlify_id: "00000000-0000-4000-8000-000000000000",
      site_url: "https://shop.example",
      ...claims,
    },
    secret,
    { algorithm: "HS256", noTimestamp: true, ...options },
  );
const throughNetlify = (address = VISITOR, signature = sign()) => ({
  "x-nf-client-connection-ip": address,
  ...(signature && { "x-nf-sign": signature }),
});

const saved = { ...env };
beforeEach(() => {
  env.NETLIFY_PROXY_SECRET = SECRET;
});
afterEach(() => Object.assign(env, { ...saved, NETLIFY_PROXY_SECRET: undefined }));

const seen = async (headers) => {
  const app = express();
  app.get("/", (req, res) => res.send(visitorAddress(req)));
  return (await request(app).get("/").set(headers)).text.replace("::ffff:", "");
};

test("behind Netlify, the visitor is the address that Netlify names and signs", async () => {
  expect(await seen(throughNetlify())).toBe(VISITOR);
  expect(await seen(throughNetlify("2405:201:1:2::3"))).toBe("2405:201:1:2::3");
});

test.each([
  ["without a signature", () => throughNetlify(VISITOR, null)],
  ["signed with another secret", () => throughNetlify(VISITOR, sign("somebody-else-".repeat(4)))],
  ["with an old signature", () => throughNetlify(VISITOR, sign(SECRET, { exp: Math.floor(Date.now() / 1000) - 3600 }))],
  ["signed for something else", () => throughNetlify(VISITOR, sign(SECRET, { iss: "somebody" }))],
  ["with a signature of the kind none", () => throughNetlify(VISITOR, sign("", {}, { algorithm: "none" }))],
  ["that is no address", () => throughNetlify("not an address")],
])("an address %s is not believed", async (_, headers) => {
  expect(await seen(headers())).toBe("127.0.0.1");
});

test("without a secret here, no signature is believed, and the log says it once", async () => {
  env.NETLIFY_PROXY_SECRET = undefined;
  mockWarn.mockClear();
  let fresh;
  jest.isolateModules(() => {
    fresh = require("../src/utils/visitorAddress").visitorAddress;
    require("../src/config/env").NETLIFY_PROXY_SECRET = undefined;
  });
  for (let i = 0; i < 3; i += 1) {
    expect(fresh({ headers: throughNetlify(), ip: "3.3.3.3" })).toBe("3.3.3.3");
  }
  expect(mockWarn).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(mockWarn.mock.calls)).not.toContain(VISITOR);
});

test("each visitor of the shop has a limit of their own", async () => {
  Object.assign(env, { RATE_LIMIT_ENABLED: true, PUBLIC_SERVER: false });
  const app = express();
  app.post("/", createRateLimiterMiddleware({ method: "POST", route: "/api/auth/login" }), (req, res) => res.send("ok"));
  const signIns = async (count, headers) => {
    const answers = [];
    for (let i = 0; i < count; i += 1) answers.push((await request(app).post("/").set(headers)).status);
    return answers;
  };

  expect(await signIns(6, throughNetlify("49.36.10.21"))).toEqual([200, 200, 200, 200, 200, 429]);
  expect(await signIns(1, throughNetlify("49.36.10.22"))).toEqual([200]);
  // A visitor who invents addresses, past Netlify, stays the same visitor.
  const invented = [1, 2, 3, 4, 5, 6].map((n) => throughNetlify(`49.36.20.${n}`, null));
  const answers = [];
  for (const headers of invented) answers.push(...(await signIns(1, headers)));
  expect(answers).toEqual([200, 200, 200, 200, 200, 429]);
});

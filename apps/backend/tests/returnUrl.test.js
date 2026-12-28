jest.mock("../src/lib/prisma", () => ({}));
jest.mock("../src/services/oauth.service", () => ({
  createState: jest.fn().mockResolvedValue("https://provider.example/auth"),
  pruneExpiredStates: jest.fn(),
  handleCallback: jest.fn(),
  issueExchangeCode: jest.fn(),
}));

const request = require("supertest");
const env = require("../src/config/env");
const oauthService = require("../src/services/oauth.service");
const { allowedReturnUrl } = require("../src/utils/returnUrl");
const app = require("../src/app");

const saved = { ...env };
beforeEach(() => {
  jest.clearAllMocks();
  Object.assign(env, saved, {
    NODE_ENV: "production",
    RATE_LIMIT_ENABLED: false,
    CLIENT_ORIGIN: "https://shop.example,https://www.shop.example/",
  });
});
afterAll(() => Object.assign(env, saved));

test.each([
  "https://shop.example/oauth/callback",
  "https://www.shop.example/oauth/callback",
  "ecomobile://oauth",
  "exp+eco-mobile://oauth",
])("%s is allowed everywhere", (url) => {
  expect(allowedReturnUrl(url)).toBe(url);
});

test.each([
  "https://evil.example/oauth/callback",
  "https://shop.example.evil.example/oauth/callback",
  "https://shop.example@evil.example/oauth/callback",
  "https://user:pass@shop.example/oauth/callback",
  "http://shop.example/oauth/callback",
  "https://shop.example:8443/oauth/callback",
  "https://shop.example/redirect?to=https://evil.example",
  "//evil.example/oauth/callback",
  "javascript:alert(1)//oauth/callback",
  "data:text/html,<script>1</script>",
  "ecomobile.evil://oauth",
  "/oauth/callback",
  "",
  undefined,
  ["https://shop.example/oauth/callback"],
  `https://shop.example/oauth/callback?x=${"a".repeat(600)}`,
])("%s is refused", (url) => {
  expect(allowedReturnUrl(url)).toBeNull();
});

test("a developer's own shop and Expo Go work in development only", () => {
  const local = ["http://localhost:5173/oauth/callback", "http://127.0.0.1:3000/oauth/callback", "exp://192.168.1.4:8081/--/oauth"];
  expect(local.map(allowedReturnUrl)).toEqual([null, null, null]);
  env.NODE_ENV = "development";
  expect(local.map(allowedReturnUrl)).toEqual(local);
});

describe("the sign-in routes", () => {
  const stateFor = (url) => `random.${Buffer.from(url).toString("base64url")}`;

  test("a foreign address is dropped when the sign-in starts", async () => {
    await request(app).get("/api/auth/oauth/google").query({ return_url: "https://evil.example/oauth/callback" });
    expect(oauthService.createState.mock.calls[0][1]).toBeNull();
    await request(app).get("/api/auth/oauth/google/url").query({ return_url: "ecomobile://oauth" });
    expect(oauthService.createState.mock.calls[1][1]).toBe("ecomobile://oauth");
  });

  test("the sign-in code never goes to a foreign address", async () => {
    oauthService.handleCallback.mockResolvedValue({ id: "u1" });
    oauthService.issueExchangeCode.mockResolvedValue("one-time-code");
    const to = async (url) =>
      (await request(app).get("/api/auth/oauth/google/callback").query({ code: "x", state: stateFor(url) })).headers.location;

    expect(await to("https://evil.example/oauth/callback")).toBe("https://shop.example/oauth/callback?code=one-time-code");
    expect(await to("https://www.shop.example/oauth/callback")).toBe("https://www.shop.example/oauth/callback?code=one-time-code");
    expect(await to("ecomobile://oauth")).toBe("ecomobile://oauth?code=one-time-code");
  });

  test("a made-up state cannot turn the error page into a redirect to anywhere", async () => {
    oauthService.handleCallback.mockRejectedValue(Object.assign(new Error("no"), { statusCode: 401 }));
    for (const state of [stateFor("https://evil.example/"), "a.b.c", "x.%%%", ""]) {
      const { status, headers } = await request(app).get("/api/auth/oauth/google/callback").query({ state });
      expect(status).toBe(303);
      expect(headers.location).toMatch(/^https:\/\/shop\.example\/oauth\/callback\?error=/);
    }
    const twice = await request(app).get("/api/auth/oauth/google/callback?state=a.b&state=c.d");
    expect(twice.headers.location).toMatch(/^https:\/\/shop\.example\/oauth\/callback\?error=/);
  });
});

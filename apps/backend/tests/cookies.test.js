const express = require("express");
const request = require("supertest");
const env = require("../src/config/env");
const cookies = require("../src/utils/cookies");

const app = express();
app.get("/in", (req, res) => {
  cookies.setAuthCookies(res, { accessToken: "a", refreshToken: "r" });
  cookies.setCartCookie(res, "c");
  res.end();
});
app.get("/out", (req, res) => {
  cookies.clearAuthCookies(res);
  cookies.clearCartCookie(res);
  res.end();
});

const secure = env.COOKIE_SECURE;
afterEach(() => {
  env.COOKIE_SECURE = secure;
});

test("scripts cannot read them, other sites cannot send them, http cannot carry them", async () => {
  env.COOKIE_SECURE = true;
  const { headers } = await request(app).get("/in");
  expect(headers["set-cookie"]).toHaveLength(3);
  for (const cookie of headers["set-cookie"]) {
    expect(cookie).toContain("; HttpOnly");
    expect(cookie).toContain("; Secure");
    expect(cookie).toContain("; SameSite=Lax");
  }
});

test("each cookie lives as long as what is inside it, and the refresh token only travels to /api/auth", async () => {
  const [access, refresh, cart] = (await request(app).get("/in")).headers["set-cookie"];
  expect(env.JWT_ACCESS_EXPIRES_IN).toBe("15m");
  expect(access).toMatch(/^accessToken=a; Max-Age=900; Path=\/;/);
  expect(env.JWT_REFRESH_EXPIRES_IN).toBe("7d");
  expect(refresh).toMatch(/^refreshToken=r; Max-Age=604800; Path=\/api\/auth;/);
  expect(cart).toMatch(/^cart_session=c; Max-Age=2592000; Path=\/;/);
  // A developer's machine has no https.
  expect(access).not.toContain("Secure");
});

test("signing out removes every cookie where it was set", async () => {
  const removed = (await request(app).get("/out")).headers["set-cookie"];
  expect(removed).toEqual([
    expect.stringMatching(/^accessToken=; Path=\/; Expires=Thu, 01 Jan 1970/),
    expect.stringMatching(/^refreshToken=; Path=\/api\/auth; Expires=Thu, 01 Jan 1970/),
    expect.stringMatching(/^cart_session=; Path=\/; Expires=Thu, 01 Jan 1970/),
  ]);
});

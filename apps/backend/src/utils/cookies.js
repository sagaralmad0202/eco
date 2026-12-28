// Every cookie this server sets, and with which protection.
//
// httpOnly: scripts on the page cannot read it, so an injected script cannot
//           steal a session.
// secure:   only sent over https (config/env.js; a server on the internet always
//           has this on).
// sameSite: "lax" keeps it out of requests that another website starts. The
//           Origin check in middleware/csrf.js is the second lock.
const env = require("../config/env");
const { durationMs } = require("./duration");

const ACCESS_COOKIE = "accessToken";
const REFRESH_COOKIE = "refreshToken";
const CART_COOKIE = "cart_session";

// The cart cookie names a shopping session, not a sign-in. A month: somebody who
// leaves a full basket and comes back next week still finds it.
const CART_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;

// The refresh token opens new sessions, so it only travels where it is needed.
const REFRESH_PATH = "/api/auth";

const options = (path) => ({ httpOnly: true, secure: env.COOKIE_SECURE, sameSite: "lax", path });

/** The cookies live exactly as long as the tokens inside them. */
function setAuthCookies(res, { accessToken, refreshToken }) {
  if (accessToken) {
    res.cookie(ACCESS_COOKIE, accessToken, { ...options("/"), maxAge: durationMs(env.JWT_ACCESS_EXPIRES_IN) });
  }
  if (refreshToken) {
    res.cookie(REFRESH_COOKIE, refreshToken, {
      ...options(REFRESH_PATH),
      maxAge: durationMs(env.JWT_REFRESH_EXPIRES_IN),
    });
  }
}

// A browser only removes a cookie when path and flags match the ones it was set with.
function clearAuthCookies(res) {
  res.clearCookie(ACCESS_COOKIE, options("/"));
  res.clearCookie(REFRESH_COOKIE, options(REFRESH_PATH));
}

const setCartCookie = (res, sessionId) =>
  res.cookie(CART_COOKIE, sessionId, { ...options("/"), maxAge: CART_MAX_AGE_MS });
const clearCartCookie = (res) => res.clearCookie(CART_COOKIE, options("/"));

module.exports = {
  ACCESS_COOKIE,
  REFRESH_COOKIE,
  CART_COOKIE,
  setAuthCookies,
  clearAuthCookies,
  setCartCookie,
  clearCartCookie,
};

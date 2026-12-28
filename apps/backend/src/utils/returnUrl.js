// Where a social sign-in may send the browser when it is done.
//
// The address comes from the request, and the one-time sign-in code is added to
// it. Without this list a prepared link could deliver that code to any website.
const env = require("../config/env");

const CALLBACK_PATH = "/oauth/callback";
// apps/mobile/app.json, "scheme".
const APP_SCHEMES = ["ecomobile:", "exp+eco-mobile:"];

const shopOrigins = () => env.CLIENT_ORIGIN.split(",").map((origin) => origin.trim().replace(/\/$/, ""));

/** The address when a sign-in may end there, otherwise null. */
function allowedReturnUrl(value) {
  if (typeof value !== "string" || value.length > 500) return null;
  let url;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.username || url.password) return null;
  if (APP_SCHEMES.includes(url.protocol)) return url.href;

  // Expo Go and a shop on the developer's own machine.
  const development = env.NODE_ENV === "development";
  if (url.protocol === "exp:") return development ? url.href : null;

  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  const known = shopOrigins().includes(url.origin) || (development && local && /^https?:$/.test(url.protocol));
  return known && url.pathname === CALLBACK_PATH ? url.href : null;
}

/** The shop's own page, when the request names no address. */
const defaultReturnUrl = () => `${shopOrigins()[0]}${CALLBACK_PATH}`;

module.exports = { allowedReturnUrl, defaultReturnUrl };

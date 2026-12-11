// Development-only HTTPS tunnel, so Google sign-in works on a physical phone
// without adb. Google redirects only to localhost or public https URLs, and on
// a phone "localhost" is the phone itself; the tunnel gives the local API a
// fixed public address (NGROK_DOMAIN) that Google can send the phone back to.
// See NGROK_* in config/env.js and redirectUriFor() in oauth.controller.js.

const env = require("../config/env");
const logger = require("./logger");

/**
 * Opens the tunnel when NGROK_AUTHTOKEN and NGROK_DOMAIN are set (never in
 * production). Never throws: without the tunnel only phone Google sign-in is
 * affected, so the API keeps running. Resolves to a function that closes it.
 */
async function startDevTunnel() {
  if (!env.DEV_TUNNEL_ORIGIN) return async () => {};

  try {
    // devDependency, so it's only loaded here.
    const ngrok = require("@ngrok/ngrok");
    const listener = await ngrok.forward({
      addr: env.PORT,
      authtoken: env.NGROK_AUTHTOKEN,
      domain: env.NGROK_DOMAIN,
    });
    logger.info(
      { tunnel: listener.url(), googleRedirect: `${listener.url()}/auth/google/callback` },
      `Dev tunnel up: ${listener.url()} → http://localhost:${env.PORT} (Google sign-in on phones)`,
    );
    return async () => {
      await listener.close().catch(() => {});
    };
  } catch (err) {
    logger.warn(
      { err: { message: err.message } },
      "Dev tunnel did not start; Google sign-in on a phone will fail until it does. " +
        "Check NGROK_AUTHTOKEN / NGROK_DOMAIN in backend/.env, or stop any other `npm run tunnel`.",
    );
    return async () => {};
  }
}

module.exports = { startDevTunnel };

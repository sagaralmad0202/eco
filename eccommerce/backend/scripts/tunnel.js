/**
 * Public HTTPS tunnel to the local API, for testing Google sign-in on a phone.
 *
 * Google only redirects to localhost or a public https:// URL, and on a phone
 * "localhost" is the phone itself. This forwards https://<NGROK_DOMAIN> to the
 * local backend so Google's redirect can reach it.
 *
 * Setup (once):
 *   1. Free account at https://dashboard.ngrok.com → copy your authtoken and
 *      claim your free static domain (Domains page).
 *   2. backend/.env:  NGROK_AUTHTOKEN=...   NGROK_DOMAIN=your-name.ngrok-free.app
 *      (keep GOOGLE_REDIRECT_URI on localhost — the simulator and web use it.)
 *   3. Google Cloud Console → Credentials → your Web OAuth client →
 *      Authorized redirect URIs → add https://your-name.ngrok-free.app/auth/google/callback
 *
 * `npm start` opens this tunnel by itself (src/lib/devTunnel.js). Use this
 * script only when the API runs some other way; don't run both at once.
 */
const path = require("path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });
const ngrok = require("@ngrok/ngrok");

const port = Number(process.env.PORT) || 5000;
const { NGROK_AUTHTOKEN: authtoken, NGROK_DOMAIN: domain } = process.env;

if (!authtoken || !domain) {
  console.error("Set NGROK_AUTHTOKEN and NGROK_DOMAIN in backend/.env (see the comment at the top of scripts/tunnel.js).");
  process.exit(1);
}

(async () => {
  const listener = await ngrok.forward({ addr: port, authtoken, domain });
  console.log(`\nTunnel up: ${listener.url()} → http://localhost:${port}`);
  console.log(`Phones are sent back to ${listener.url()}/auth/google/callback — make sure it's in Google Cloud Console.`);
  console.log("\nKeep this running. Ctrl+C to stop.");
})().catch((err) => {
  console.error("ngrok failed:", err.message);
  process.exit(1);
});

process.on("SIGINT", async () => {
  await ngrok.disconnect().catch(() => {});
  process.exit(0);
});

const ipaddr = require("ipaddr.js");
const jwt = require("jsonwebtoken");
const env = require("../config/env");
const logger = require("../lib/logger");

let warned = false;

// The shop's website passes /api on to this server, so all its visitors arrive
// with an address of Netlify and would share one rate limit. Netlify names the
// visitor in a header. Anybody can send such a header, so it only counts when
// the request is signed with the secret that Netlify and this server share.
// https://docs.netlify.com/manage/routing/redirects/rewrites-proxies/#signed-proxy-redirects
function addressFromNetlify(req) {
  const signature = req.headers?.["x-nf-sign"];
  const address = req.headers?.["x-nf-client-connection-ip"];
  if (!signature || !ipaddr.isValid(address ?? "")) return null;
  try {
    jwt.verify(signature, env.NETLIFY_PROXY_SECRET, {
      algorithms: ["HS256"],
      issuer: "netlify",
      clockTolerance: 60,
    });
    return address;
  } catch (err) {
    if (!warned) {
      warned = true;
      logger.warn(
        { event: "netlify_signature_refused", reason: err.message },
        "Netlify's signature does not fit, so its visitors share one rate limit. NETLIFY_PROXY_SECRET must be the same here and in Netlify.",
      );
    }
    return null;
  }
}

/** The visitor's network address: for limits, and to note who changed something. */
function visitorAddress(req) {
  req.visitorAddress ??= addressFromNetlify(req) ?? req.ip;
  return req.visitorAddress;
}

module.exports = { visitorAddress };

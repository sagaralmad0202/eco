const env = require("../config/env");
const { checkSlidingWindow } = require("../lib/rateLimiter/limiter");
const { ACCESS_COOKIE } = require("../utils/cookies");
const { verifyAccessToken } = require("../utils/jwt");
const { visitorAddress } = require("../utils/visitorAddress");
const {
  isVisitorAddress,
  normalizeIp,
  identityDigest,
  makeKey,
} = require("../lib/rateLimiter/keys");
const { resolvePolicies } = require("../lib/rateLimiter/policies");
const {
  recordEvent,
  setRateLimitHeaders,
  sendRateLimitResponse,
} = require("../lib/rateLimiter/response");

function resolveClientIdentifier(req, strategy = "user-or-ip") {
  if (strategy !== "ip") {
    if (req.user?.id) return { type: "user", id: req.user.id };
    const header = req.headers.authorization || "";
    // The shop and the admin site have only the cookie after a page was reloaded.
    const token = header.startsWith("Bearer ") ? header.slice(7).trim() : req.cookies?.[ACCESS_COOKIE];
    if (token) {
      try {
        const payload = verifyAccessToken(token);
        if (typeof payload.sub === "string" && payload.sub)
          return { type: "user", id: payload.sub };
      } catch {
        // Route auth retains its 401 behavior; bad tokens cannot invent buckets.
      }
    }
  }
  return {
    type: "ip",
    id: normalizeIp(visitorAddress(req) || req.socket?.remoteAddress || "unknown"),
  };
}
function createRateLimiterMiddleware({ method, route } = {}) {
  if (!route) throw new TypeError("A canonical registered route is required");
  return async function rateLimiter(req, res, next) {
    // For the log and the metrics: one name for all orders, not one per order.
    req.routePattern = route;
    if (!env.RATE_LIMIT_ENABLED) return next();
    try {
      const policies = resolvePolicies(method || req.method, route);
      let primary;
      for (const policy of policies) {
        const client = resolveClientIdentifier(req, policy.identity);
        if (client.type === "ip" && !isVisitorAddress(visitorAddress(req))) {
          recordEvent(policy.id, "visitor_address_unknown");
          continue;
        }
        const key = makeKey(policy.id, identityDigest(client.type, client.id));
        const result = await checkSlidingWindow(
          key,
          policy.limit,
          policy.windowMs,
          {
            failOpen: policy.failOpen,
            policy: policy.id,
          },
        );
        if (!result.allowed)
          return sendRateLimitResponse(req, res, result, policy.id);
        if (result.failedOpen) recordEvent(policy.id, "unavailable_open");
        primary ||= result;
      }
      if (primary) setRateLimitHeaders(res, primary);
      return next();
    } catch (err) {
      return next(err);
    }
  };
}
module.exports = { createRateLimiterMiddleware, resolveClientIdentifier };

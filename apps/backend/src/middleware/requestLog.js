// One line per request: what was asked, by whom, how it ended and how long it
// took. Used by the API and by the gateway in front of it.
//
// Bodies, headers and IP addresses are left out on purpose. Whoever needs to
// follow one customer's request has the request id and the user id.

const pinoHttp = require("pino-http");

const env = require("../config/env");
const logger = require("../lib/logger");
const requestContext = require("../lib/requestContext");
const { isMonitoring } = require("../utils/monitoring");
const { safeUrl } = require("../utils/safeUrl");

const summary = (req, res, { durationMs }) => ({
  // Also here: a request that was broken off ends outside of its context.
  requestId: req.id,
  userId: req.user?.id,
  method: req.method,
  route: req.routePattern, // "/api/orders/:id", see middleware/rateLimiter.js
  url: safeUrl(req.originalUrl),
  status: res.statusCode,
  durationMs,
  // The part of it that was spent waiting for Razorpay, the file storage and so on.
  outsideMs: Math.round(req.outside.total()) || undefined,
  ...res.locals?.refusal, // why, see middleware/errorHandler.js
});

const logRequest = pinoHttp({
  logger,
  genReqId: (req) => req.id,
  quietResLogger: true,
  customAttributeKeys: { responseTime: "durationMs" },
  customSuccessObject: summary,
  // The error itself has a line of its own, with everything about it.
  customErrorObject: (req, res, err, values) => summary(req, res, values),
  customLogLevel(req, res, err) {
    if (req.rateLimitHandled) return "silent";
    if (err || res.statusCode >= 500) return "error";
    if (res.statusCode >= 400) return "warn";
    if (isMonitoring(req.originalUrl)) return "silent";
    // A developer's terminal only shows what went wrong.
    return env.LOCAL_DEV ? "debug" : "info";
  },
});

module.exports = (req, res, next) => {
  // Otherwise pino-http hands out one that adds the whole request to every line.
  req.log = logger;
  req.outside = requestContext.outside();
  return logRequest(req, res, next);
};

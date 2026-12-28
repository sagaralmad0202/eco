// Measures how long each request takes, for lib/latency.js.
const { requestDone, GIVEN_UP } = require("../lib/latency");
const requestContext = require("../lib/requestContext");
const { isMonitoring } = require("../utils/monitoring");

module.exports = function requestMetrics(req, res, next) {
  // Pictures and the documentation are files; OPTIONS is only a question of the browser.
  const counts = /^\/(api|auth)\//.test(req.url) && !isMonitoring(req.url) && req.method !== "OPTIONS";
  if (!counts) return next();

  const started = performance.now();
  const outside = requestContext.outside();
  res.once("close", () => {
    // A stream of news stays open on purpose.
    if (String(res.getHeader("content-type")).startsWith("text/event-stream")) return;
    requestDone({
      method: req.method,
      // One name for all orders, not one per order. Requests without a name
      // were refused before, for example because of the page they came from.
      route: req.routePattern ?? "none",
      status: res.writableFinished ? res.statusCode : GIVEN_UP,
      ms: Math.max(0, performance.now() - started - outside.total()),
    });
  });
  return next();
};

// Per-request deadline.
//
// server.requestTimeout (60s, in server.js) only protects the socket from
// slow clients: when it fires, the connection is cut and the client sees a
// network error, not an answer. This middleware is the application-level
// deadline: if a handler is still working after `ms`, the client gets a
// proper 503 JSON body with Retry-After and the request id.
//
// The default (9s) is set just below the web client's 10s timeout, so the
// browser receives this clean 503 (which it can auto-retry for GETs) instead
// of aborting blind. Multipart uploads get a longer budget.
//
// `req.signal` is aborted at the deadline: pass it to fetch() / SDK calls so
// the abandoned work actually stops instead of finishing for nobody.

const ApiError = require("../utils/ApiError");
const env = require("../config/env");
const { sendError } = require("./errorHandler");

// Money paths: order placement and Razorpay calls. They get a longer budget
// (the web client uses a matching 30s timeout for them), and they are
// protected by the idempotency middleware, which keeps a timed-out key
// PROCESSING so a retry can never run the order twice.
function isPaymentPath(req) {
  const path = req.originalUrl.split("?")[0].replace(/\/+$/, "");
  return (
    (req.method === "POST" && path === "/api/orders") ||
    path.startsWith("/api/payments/razorpay/")
  );
}

// Checking and storing a password is slow on purpose. In the older form (bcrypt)
// each takes about five seconds on a tenth of a processor, and changing a password
// needs both. Cut off after nine seconds, the visitor would only try again.
const PASSWORD_PATHS = [
  /^POST \/api\/auth\/(login|register|reset-password|change-password|oauth\/google\/native)\/*$/,
  /^GET \/api\/auth\/oauth\/\w+\/callback\/*$/,
  /^DELETE \/api\/(users|account)\/me\/*$/,
];
function isPasswordPath(req) {
  const request = `${req.method} ${req.originalUrl.split("?")[0]}`;
  return PASSWORD_PATHS.some((path) => path.test(request));
}

module.exports = function requestTimeout({
  ms = env.REQUEST_TIMEOUT_MS,
  uploadMs = env.UPLOAD_REQUEST_TIMEOUT_MS,
  paymentMs = env.PAYMENT_REQUEST_TIMEOUT_MS,
  assistantMs = env.ASSISTANT_REQUEST_TIMEOUT_MS,
  skip = (req) => req.originalUrl.startsWith("/api/payments/webhook"),
} = {}) {
  return function requestTimeoutMiddleware(req, res, next) {
    if (!ms || skip(req)) return next();

    let limit = ms;
    if (req.is("multipart/form-data")) limit = uploadMs;
    else if (isPaymentPath(req) || isPasswordPath(req)) limit = paymentMs;
    // Several answers of the model in a row, with lookups in between.
    else if (req.originalUrl.startsWith("/api/admin/assistant")) limit = assistantMs;
    const controller = new AbortController();
    req.signal = controller.signal;

    const timer = setTimeout(() => {
      req.timedOut = true;
      controller.abort();
      if (!res.headersSent) {
        const err = new ApiError(
          503,
          "The server took too long to respond. Please try again.",
          undefined,
          "REQUEST_TIMEOUT",
        );
        err.retryAfter = 2;
        sendError(err, req, res);
      }
    }, limit);
    timer.unref?.();

    const clear = () => clearTimeout(timer);
    res.on("finish", clear);
    res.on("close", clear);
    return next();
  };
};

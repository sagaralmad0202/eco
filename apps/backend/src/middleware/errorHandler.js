// Central error handler. Must be registered LAST in app.js, and must keep
// all four arguments — Express identifies error middleware by arity.
//
// Response shape for every error:
//
//   {
//     success: false,
//     error:   { code, message, details? },   // the contract clients should read
//     message, details?,                        // legacy mirror (mobile app, old web builds)
//     requestId                                 // also sent as the X-Request-Id header
//   }
//
// The legacy top-level fields stay until every client reads `error`; removing
// them now would break the shipped mobile app, which cannot be hot-fixed.

const { Prisma } = require("@prisma/client");
const { ZodError } = require("zod");
const ApiError = require("../utils/ApiError");
const env = require("../config/env");
const logger = require("../lib/logger");
const { sendRateLimitResponse } = require("../lib/rateLimiter/response");
const { dropDeadConnections } = require("../lib/reconnect");
const { safeUrl } = require("../utils/safeUrl");

const CODE_BY_STATUS = {
  400: "BAD_REQUEST",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  409: "CONFLICT",
  410: "GONE",
  413: "PAYLOAD_TOO_LARGE",
  422: "VALIDATION_ERROR",
  429: "RATE_LIMITED",
  500: "INTERNAL_ERROR",
  502: "BAD_GATEWAY",
  503: "SERVICE_UNAVAILABLE",
  504: "GATEWAY_TIMEOUT",
};

// Failures of something we depend on (database, Redis, a payment or mail
// provider), not bugs in this request. 503 + Retry-After tells the client
// "try again shortly" — and the web client auto-retries safe requests on it.
const TRANSIENT_NET_CODES = new Set([
  "ECONNREFUSED",
  "ECONNRESET",
  "ETIMEDOUT",
  "EAI_AGAIN",
  "ENOTFOUND",
  "EPIPE",
  "EHOSTUNREACH",
  "UND_ERR_CONNECT_TIMEOUT",
]);
// P1001 can't reach DB, P1002 timed out, P1008 operation timed out,
// P1017 server closed the connection, P2024 connection-pool timeout,
// P2028 transaction timed out, P2034 deadlock or write conflict,
// P2037 the database has no connection left.
const TRANSIENT_PRISMA_CODES = new Set(["P1001", "P1002", "P1008", "P1017", "P2024", "P2028", "P2034", "P2037"]);
// A raw query (P2010) reports the database's own code instead: none when no
// answer came in time, 08 connection, 40 deadlock, 53 too many connections,
// 55P03 locked, 57 stopped by the server.
const TRANSIENT_SQL_CODES = /^(N\/A$|08|40|53|55P03|57)/;

function isTransientDependencyError(err) {
  if (!err) return false;
  if (TRANSIENT_NET_CODES.has(err.code)) return true;
  if (TRANSIENT_NET_CODES.has(err.cause?.code)) return true;
  if (err.name === "AbortError" || err.name === "TimeoutError") return true;
  // ioredis: command rejected while the connection is down.
  if (err.name === "MaxRetriesPerRequestError") return true;
  if (/Connection is closed|Stream isn't writeable/i.test(err.message ?? "")) return true;
  return false;
}

function notFoundHandler(req, res, next) {
  // The method + path go to the log, not the client message.
  next(new ApiError(404, "The requested endpoint does not exist", undefined, "ROUTE_NOT_FOUND"));
}

/** Map any thrown value to { statusCode, code, message, details }. */
function classify(err) {
  if (err instanceof ZodError) {
    // 422: the JSON parsed fine, but the values break the rules. Each issue
    // carries the field path so the client can show it under the right input.
    return {
      statusCode: 422,
      code: "VALIDATION_ERROR",
      message: "Validation failed",
      details: err.issues.map((i) => ({ field: i.path.join("."), message: i.message })),
    };
  }
  if (err instanceof ApiError) {
    return {
      statusCode: err.statusCode,
      code: err.code ?? CODE_BY_STATUS[err.statusCode],
      message: err.message,
      details: err.details,
      retryAfter: err.retryAfter,
    };
  }
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      const field = err.meta?.target?.[0] ?? "value";
      return { statusCode: 409, code: "CONFLICT", message: `That ${field} is already in use` };
    }
    if (err.code === "P2025") {
      return { statusCode: 404, code: "NOT_FOUND", message: "Record not found" };
    }
    if (
      TRANSIENT_PRISMA_CODES.has(err.code) ||
      (err.code === "P2010" && TRANSIENT_SQL_CODES.test(err.meta?.code))
    ) {
      return {
        statusCode: 503,
        code: "DATABASE_UNAVAILABLE",
        message: "The service is busy right now. Please try again.",
        retryAfter: 5,
      };
    }
    return { statusCode: 400, code: "BAD_REQUEST", message: "Database request failed" };
  }
  if (
    err instanceof Prisma.PrismaClientInitializationError ||
    err instanceof Prisma.PrismaClientRustPanicError
  ) {
    return {
      statusCode: 503,
      code: "DATABASE_UNAVAILABLE",
      message: "The service is temporarily unavailable. Please try again.",
      retryAfter: 10,
    };
  }
  if (isTransientDependencyError(err)) {
    return {
      statusCode: 503,
      code: "UPSTREAM_UNAVAILABLE",
      message: "A service we depend on is unavailable. Please try again shortly.",
      retryAfter: 5,
    };
  }
  if (err?.type === "entity.too.large") {
    return { statusCode: 413, code: "PAYLOAD_TOO_LARGE", message: "Request body is too large" };
  }
  if (err?.type === "entity.parse.failed") {
    return { statusCode: 400, code: "INVALID_JSON", message: "Request body is not valid JSON" };
  }
  // Unknown = a bug. The real message stays in the log; the client gets a
  // generic line, because error text can carry SQL, paths or secrets.
  return { statusCode: 500, code: "INTERNAL_ERROR", message: "Something went wrong" };
}

/** Write the error response. Exported for middleware that ends a request itself (timeouts). */
function sendError(err, req, res) {
  const { statusCode, code, message, details, retryAfter } = classify(err);
  const log = req.log ?? logger;

  // The line of the request itself (middleware/requestLog.js) says why it was refused.
  if (res.locals) res.locals.refusal = { code, ...(statusCode < 500 && { reason: message }) };
  if (statusCode >= 500) {
    log.error({ err, code, method: req.method, url: safeUrl(req.originalUrl) }, "Request failed");
  }
  // This request met a dead connection. The next one should not.
  if (err?.code === "P1017") dropDeadConnections(require("../lib/prisma")).catch(() => {});

  if (retryAfter) res.setHeader("Retry-After", String(retryAfter));

  // Never on a public server, whatever NODE_ENV says there.
  const exposeStack = env.LOCAL_DEV && statusCode >= 500;
  res.status(statusCode).json({
    success: false,
    error: {
      code,
      message,
      ...(details ? { details } : {}),
    },
    message,
    ...(details ? { details } : {}),
    // Lets a user quote one short id in a bug report instead of pasting logs.
    requestId: req.id,
    ...(exposeStack ? { stack: err.stack } : {}),
  });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err.rateLimitUnavailable) {
    return sendRateLimitResponse(req, res, { failedClosed: true, retryAfter: 1 }, "login-account");
  }

  // The response already went out — typically our timeout answered 503 and
  // the slow handler finished afterwards. Writing again would throw
  // ERR_HTTP_HEADERS_SENT; log it and stop.
  if (res.headersSent) {
    (req.log ?? logger).warn(
      { err: { message: err?.message, code: err?.code }, timedOut: Boolean(req.timedOut) },
      "Error after response was sent",
    );
    return undefined;
  }

  return sendError(err, req, res);
}

module.exports = { errorHandler, notFoundHandler, sendError, classify };

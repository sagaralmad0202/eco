// One error shape for every failed request.
//
// Every rejection that leaves the API client has gone through normalizeError,
// so components never inspect Axios internals, HTTP codes or server bodies.
// They branch on `type`, show `userMessage`, and offer Retry when
// `retryable` is true.
//
// The result is a PLAIN object, not an Error subclass: thunks pass it to
// rejectWithValue, and Redux Toolkit's serializability check rejects class
// instances. The raw Axios error is kept on a non-enumerable property, so it
// is there for debugging but never copied into the store or a log by spread.

import axios from "axios";

export const ErrorType = Object.freeze({
  OFFLINE: "OFFLINE",
  NETWORK: "NETWORK",
  TIMEOUT: "TIMEOUT",
  UNAUTHORIZED: "UNAUTHORIZED",
  FORBIDDEN: "FORBIDDEN",
  NOT_FOUND: "NOT_FOUND",
  VALIDATION: "VALIDATION",
  RATE_LIMITED: "RATE_LIMITED",
  SERVER: "SERVER",
  CANCELLED: "CANCELLED",
  UNKNOWN: "UNKNOWN",
});

/** `code` of the error while a sleeping server starts and its host refuses requests. */
export const SERVER_STARTING = "SERVER_STARTING";

const DEFAULT_MESSAGES = {
  OFFLINE: "You're offline. Check your connection and try again.",
  NETWORK: "We couldn't reach the server. Check your connection and try again.",
  TIMEOUT: "This is taking too long. Please try again.",
  UNAUTHORIZED: "Your session has ended. Please sign in again.",
  FORBIDDEN: "You don't have permission to do that.",
  NOT_FOUND: "We couldn't find what you were looking for.",
  VALIDATION: "Please check the highlighted fields and try again.",
  RATE_LIMITED: "Too many requests. Please wait a moment and try again.",
  SERVER: "Something went wrong on our side. Please try again in a moment.",
  CANCELLED: "The request was cancelled.",
  UNKNOWN: "Something went wrong. Please try again.",
};

export function rateLimitMessage(seconds) {
  if (!seconds || seconds < 1) return DEFAULT_MESSAGES.RATE_LIMITED;
  const s = Math.ceil(seconds);
  return `Too many requests, please wait ${s} second${s === 1 ? "" : "s"}.`;
}

// Types a user can sensibly fix by pressing Retry. Automatic retry is a
// separate, stricter decision (see retry.js): a 500 is worth a manual retry
// but not an automatic one, because it usually means a bug, not a blip.
const USER_RETRYABLE = new Set([
  ErrorType.OFFLINE,
  ErrorType.NETWORK,
  ErrorType.TIMEOUT,
  ErrorType.RATE_LIMITED,
  ErrorType.SERVER,
]);

const API_ERROR = Symbol.for("eco.apiError");

export function isApiError(value) {
  return Boolean(value && value[API_ERROR]);
}

/** Seconds from a Retry-After header (delta-seconds or HTTP date), or null. */
export function parseRetryAfter(value, now = Date.now()) {
  if (value === undefined || value === null || value === "") return null;
  const asNumber = Number(value);
  if (Number.isFinite(asNumber)) return Math.max(0, asNumber);
  const asDate = Date.parse(value);
  if (Number.isNaN(asDate)) return null;
  return Math.max(0, Math.ceil((asDate - now) / 1000));
}

function typeForStatus(status) {
  if (status === 401) return ErrorType.UNAUTHORIZED;
  if (status === 403) return ErrorType.FORBIDDEN;
  if (status === 404 || status === 410) return ErrorType.NOT_FOUND;
  if (status === 408) return ErrorType.TIMEOUT;
  if (status === 429) return ErrorType.RATE_LIMITED;
  if ([400, 409, 413, 422].includes(status)) return ErrorType.VALIDATION;
  if (status >= 500) return ErrorType.SERVER;
  return ErrorType.UNKNOWN;
}

// The backend's ApiError messages for 4xx are written for shoppers ("That
// email is already in use"), so they beat a generic line. Anything that looks
// like an internal leak — a stack frame, a file path, a very long blob — is
// dropped in favour of the default. 5xx bodies are never shown.
const LEAKY = /(\bat\s.+\(.+:\d+:\d+\))|(\/node_modules\/)|(\b[A-Z]:\\)|(prisma|sql|ECONN|stack)/i;
function safeServerMessage(text) {
  if (typeof text !== "string") return null;
  const trimmed = text.trim();
  if (!trimmed || trimmed.length > 200 || trimmed.includes("\n") || LEAKY.test(trimmed)) {
    return null;
  }
  return trimmed;
}

function readBody(data) {
  if (!data || typeof data !== "object") return {};
  // New envelope { success:false, error:{ code, message, details } } and the
  // legacy top-level { message, details } are both accepted, so the web app
  // works against old and new backends during a rolling deploy.
  const envelope = data.error && typeof data.error === "object" ? data.error : null;
  const details = envelope?.details ?? data.details ?? data.errors;
  return {
    code: envelope?.code ?? data.code ?? null,
    message: envelope?.message ?? data.message ?? null,
    details: Array.isArray(details) ? details : null,
    retryAfter: data.retryAfter ?? envelope?.retryAfter ?? null,
    requestId: data.requestId ?? null,
  };
}

function header(headers, name) {
  if (!headers) return undefined;
  if (typeof headers.get === "function") return headers.get(name) ?? undefined;
  return headers[name] ?? headers[name.toLowerCase()];
}

function build(fields, raw) {
  const userMessage = fields.userMessage ?? DEFAULT_MESSAGES[fields.type];
  const error = {
    type: fields.type,
    status: fields.status ?? null,
    // `message` equals `userMessage` on purpose: every existing caller
    // (thunks, toasts, forms) already renders err.message, so this guarantees
    // none of them can ever display a raw server or Axios string.
    message: userMessage,
    userMessage,
    retryable: fields.retryable ?? USER_RETRYABLE.has(fields.type),
    code: fields.code ?? null,
    fieldErrors: fields.fieldErrors ?? null,
    retryAfter: fields.retryAfter ?? null,
    requestId: fields.requestId ?? null,
    method: fields.method ?? null,
    url: fields.url ?? null,
    // Technical cause, for logs and the dev console only.
    devMessage: fields.devMessage ?? null,
  };
  Object.defineProperty(error, API_ERROR, { value: true });
  Object.defineProperty(error, "raw", { value: raw, enumerable: false });
  return error;
}

/**
 * Convert anything thrown during a request into the shared shape.
 * Idempotent: an already-normalized error is returned unchanged.
 */
export function normalizeError(error) {
  if (isApiError(error)) return error;

  const config = error?.config ?? {};
  const base = {
    method: config.method ? config.method.toUpperCase() : null,
    url: config.url ?? null,
    devMessage: error?.message ?? String(error),
  };

  // Our own AbortController fired for a timeout; anything else that aborted
  // the request was the caller (unmount, newer search, explicit cancel).
  if (axios.isCancel(error) || error?.code === "ERR_CANCELED" || error?.name === "AbortError") {
    return build({ ...base, type: config._timedOut ? ErrorType.TIMEOUT : ErrorType.CANCELLED,
      retryable: config._timedOut ? true : false }, error);
  }

  if (error?.code === "ERR_OFFLINE") {
    return build({ ...base, type: ErrorType.OFFLINE }, error);
  }

  if (error?.code === "ECONNABORTED" || error?.code === "ETIMEDOUT") {
    return build({ ...base, type: ErrorType.TIMEOUT }, error);
  }

  const response = error?.response;
  if (response) {
    const status = response.status;
    const type = typeForStatus(status);
    const body = readBody(response.data);
    const requestId = header(response.headers, "x-request-id") ?? body.requestId;

    // The API answers in JSON. Any other "too many requests" comes from its host: a free
    // server sleeps after a while without visitors and needs up to a minute to start.
    if (status === 429 && typeof response.data !== "object") {
      return build({ ...base, type: ErrorType.SERVER, status, code: SERVER_STARTING,
        userMessage: "The shop is just starting up. Please try again in a minute." }, error);
    }

    if (type === ErrorType.RATE_LIMITED) {
      const retryAfter = parseRetryAfter(header(response.headers, "retry-after")) ?? parseRetryAfter(body.retryAfter);
      return build({ ...base, type, status, code: body.code, requestId, retryAfter,
        userMessage: rateLimitMessage(retryAfter) }, error);
    }

    // The same Idempotency-Key is still being processed server-side (e.g. the
    // first Pay click is mid-flight). Not the user's mistake and not final:
    // treat it as a transient server state that is safe to retry.
    if (body.code === "IDEMPOTENCY_IN_PROGRESS") {
      return build({ ...base, type: ErrorType.SERVER, status, code: body.code, requestId,
        retryAfter: parseRetryAfter(header(response.headers, "retry-after")) ?? 2,
        userMessage: "Your previous attempt is still being processed. Please wait a moment." }, error);
    }

    let userMessage;
    if (status < 500 && type !== ErrorType.UNAUTHORIZED) {
      userMessage = safeServerMessage(body.message) ?? undefined;
    }

    return build({
      ...base,
      type,
      status,
      code: body.code,
      requestId,
      userMessage,
      fieldErrors: type === ErrorType.VALIDATION ? body.details : null,
      devMessage: body.message ?? base.devMessage,
    }, error);
  }

  // Sent, but nothing came back: DNS, CORS, server down, or the connection
  // dropped. If the browser also reports offline, say that instead.
  const configProblem = ["ERR_BAD_OPTION", "ERR_BAD_OPTION_VALUE", "ERR_INVALID_URL", "ERR_NOT_SUPPORT"];
  if (
    error?.request ||
    error?.code === "ERR_NETWORK" ||
    (axios.isAxiosError(error) && !configProblem.includes(error.code))
  ) {
    const offline = typeof navigator !== "undefined" && navigator.onLine === false;
    return build({ ...base, type: offline ? ErrorType.OFFLINE : ErrorType.NETWORK }, error);
  }

  return build({ ...base, type: ErrorType.UNKNOWN }, error);
}

/** 422 details → { fieldName: "message" } for a form's inline errors. */
export function fieldErrorMap(error) {
  const list = isApiError(error) ? error.fieldErrors : normalizeError(error).fieldErrors;
  if (!Array.isArray(list)) return {};
  return list.reduce((acc, item) => {
    const field = item?.field ?? item?.path;
    if (field && !acc[field]) acc[field] = item.message ?? "Invalid value";
    return acc;
  }, {});
}

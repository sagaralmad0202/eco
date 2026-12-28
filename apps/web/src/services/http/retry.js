// Automatic retry policy.
//
// Retrying is only safe when sending the same request twice cannot do
// something twice. GET/HEAD/OPTIONS are safe by definition. A POST is safe
// only when it carries an Idempotency-Key, because the backend's idempotency
// middleware then replays the first result instead of creating a second order.
//
// And it is only useful for failures that are likely to go away on their own:
// a dropped connection, a timeout, a gateway that is restarting (502/503/504),
// or a rate limit whose window will reopen. 4xx answers are deterministic —
// sending the same bad payload again gets the same 422 — so they never retry.

import { ErrorType, SERVER_STARTING } from "./errors";

export const RETRY_DEFAULTS = Object.freeze({
  retries: 3, // after the first attempt: 500ms, 1s, 2s
  baseDelayMs: 500,
  maxDelayMs: 8000,
  // A Retry-After longer than this is surfaced to the user rather than
  // silently held: a spinner that sits for a minute looks like a hang.
  maxRetryAfterMs: 10_000,
  // No answer in time is asked for again for this long, however often: a server that was
  // asleep refuses the first request and lets the next ones wait, up to a minute.
  patienceMs: 60_000,
});

// While its host refuses requests for it (see errors.js), a starting server is asked
// again only now and then.
const STARTING_PAUSES_MS = [5_000, 10_000, 15_000, 20_000, 20_000];
const LONGEST_TIMEOUT_MS = 30_000;

const SAFE_METHODS = new Set(["get", "head", "options"]);
const RETRYABLE_STATUS = new Set([502, 503, 504]);

// 504 is Netlify's word for it, after 26 seconds.
const isUnanswered = (error) => error.type === ErrorType.TIMEOUT || error.status === 504;

function readHeader(headers, name) {
  if (!headers) return undefined;
  if (typeof headers.get === "function") return headers.get(name);
  const key = Object.keys(headers).find((k) => k.toLowerCase() === name.toLowerCase());
  return key ? headers[key] : undefined;
}

export function isSafeToRetry(config) {
  const method = (config?.method || "get").toLowerCase();
  if (SAFE_METHODS.has(method)) return true;
  return Boolean(readHeader(config?.headers, "Idempotency-Key"));
}

export function retryOptions(config) {
  if (config?.retry === false) return null;
  return { ...RETRY_DEFAULTS, ...(typeof config?.retry === "object" ? config.retry : {}) };
}

/**
 * Exponential backoff with ±20% jitter: ~500ms, ~1s, ~2s, capped at maxDelayMs.
 * Jitter stops every client that failed together from retrying together and
 * knocking a recovering server straight back over (the thundering herd).
 */
export function backoffDelay(retryIndex, opts = RETRY_DEFAULTS, random = Math.random) {
  const exp = Math.min(opts.maxDelayMs, opts.baseDelayMs * 2 ** retryIndex);
  return Math.round(exp * (0.8 + random() * 0.4));
}

/** Should this failed attempt be sent again automatically? */
export function shouldAutoRetry(error, config) {
  const opts = retryOptions(config);
  if (!opts) return false;
  // Never reached the API, so whatever it was, sending it again does it only once.
  if (error.code === SERVER_STARTING) return (config._startingCount ?? 0) < STARTING_PAUSES_MS.length;
  if (!isSafeToRetry(config)) return false;
  if (isUnanswered(error)) return Date.now() - config._waitingSince < opts.patienceMs;
  if ((config._retryCount ?? 0) >= opts.retries) return false;

  switch (error.type) {
    case ErrorType.NETWORK:
      return true;
    case ErrorType.RATE_LIMITED:
      return (error.retryAfter ?? 0) * 1000 <= opts.maxRetryAfterMs;
    case ErrorType.SERVER:
      return RETRYABLE_STATUS.has(error.status) || error.code === "IDEMPOTENCY_IN_PROGRESS";
    default:
      // OFFLINE waits for the user (the banner offers Retry once back online).
      // CANCELLED was asked for. 400/401/403/404/422 are deterministic.
      return false;
  }
}

/** How long to wait before the next attempt. 429 honours Retry-After. */
export function retryDelay(error, config, random = Math.random) {
  const opts = retryOptions(config) ?? RETRY_DEFAULTS;
  if (error.code === SERVER_STARTING) return STARTING_PAUSES_MS[config._startingCount ?? 0];
  const honoursRetryAfter =
    error.type === ErrorType.RATE_LIMITED || error.code === "IDEMPOTENCY_IN_PROGRESS";
  if (honoursRetryAfter && error.retryAfter != null) {
    return error.retryAfter * 1000;
  }
  return backoffDelay(config._retryCount ?? 0, opts, random);
}

/** Remembers the attempt, right before the next one. */
export function countRetry(error, config) {
  const refused = error.code === SERVER_STARTING;
  const counter = refused ? "_startingCount" : "_retryCount";
  config[counter] = (config[counter] ?? 0) + 1;
  // The waiting begins with a request that is let in.
  if (refused) delete config._waitingSince;
  // A slow server gets more time instead of more requests.
  if (refused || isUnanswered(error)) {
    config._timeoutMs = Math.max(config._timeoutMs, Math.min(config._timeoutMs * 2, LONGEST_TIMEOUT_MS));
  }
}

/** setTimeout as a promise that rejects at once if `signal` aborts. */
export function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
      return;
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    function onAbort() {
      clearTimeout(timer);
      reject(signal.reason ?? new DOMException("Aborted", "AbortError"));
    }
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

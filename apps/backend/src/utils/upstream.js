// Every call to a third-party service (Razorpay, the file storage, SMTP, the
// sign-in providers, Gemini) goes through here.
//
//   const order = await callUpstream("Razorpay", (signal) =>
//     razorpay.orders.create(payload), { timeoutMs: 8000, signal: req.signal });
//
// - Bounded: gives up after timeoutMs (and when the request's own deadline,
//   req.signal, fires) instead of holding the request open.
// - Left alone when it is down (a circuit breaker): after several failures in a
//   row, calls are refused at once for half a minute. So visitors get an answer
//   instead of waiting for a timeout each, and the service can recover. Then one
//   call tries again; its result decides for the others.
// - Translated: no answer, or an error of the service itself, becomes ApiError
//   503 UPSTREAM_UNAVAILABLE with Retry-After, so the client sees "try again
//   shortly", not a 500 "bug". A refusal (a wrong id, a declined card: status
//   4xx) is thrown as it came. Only the caller knows what it means.
// - Private: the provider's error (which may include keys or request
//   payloads) goes to the log as `cause`, never into the response.
//
// Each call is a step of its own in the trace (src/telemetry.js).
//
// Deliberately NOT retried here: a payment-create that timed out may have
// succeeded on the provider's side. Retries belong where an idempotency key
// makes them safe (the client's Idempotency-Key header + idempotency middleware).

const { SpanKind } = require("@opentelemetry/api");

const ApiError = require("./ApiError");
const { outsideCallDone } = require("../lib/latency");
const logger = require("../lib/logger");
const { outsidePaused } = require("../lib/metrics");
const requestContext = require("../lib/requestContext");
const { step } = require("../lib/tracing");

const FAILURES_IN_A_ROW = 5;
const PAUSE_MS = 30_000;

// Each server decides for itself. It learns within seconds what the others
// know, and needs nothing shared for it.
const circuits = new Map(); // name -> { failures, pausedUntil, trying }

function circuitOf(name) {
  if (!circuits.has(name)) circuits.set(name, { failures: 0, pausedUntil: 0, trying: false });
  return circuits.get(name);
}

/** "closed": in use, "open": left alone, "half-open": the next call tries again. */
function stateOf({ pausedUntil }) {
  if (!pausedUntil) return "closed";
  return Date.now() < pausedUntil ? "open" : "half-open";
}

function succeeded(name, circuit) {
  if (circuit.pausedUntil) logger.info({ service: name }, "A service answers again");
  Object.assign(circuit, { failures: 0, pausedUntil: 0 });
  outsidePaused.set({ service: name }, 0);
}

function failed(name, circuit) {
  circuit.failures += 1;
  if (circuit.failures < FAILURES_IN_A_ROW) return;
  if (!circuit.pausedUntil) {
    logger.error({ service: name, failures: circuit.failures }, "A service does not answer and is left alone for a while");
  }
  circuit.pausedUntil = Date.now() + PAUSE_MS;
  outsidePaused.set({ service: name }, 1);
}

/** Whether the service is well and only refused this request. */
function isRefusal(err) {
  // SMTP: any reply but "service not available" is about this one message.
  if (err?.responseCode) return err.responseCode !== 421;
  const status = err?.statusCode ?? err?.status ?? err?.$metadata?.httpStatusCode;
  return status >= 400 && status < 500 && status !== 408 && status !== 429;
}

function unavailable(name, retryAfter, cause) {
  const err = new ApiError(
    503,
    `${name} is temporarily unavailable. Please try again shortly.`,
    undefined,
    "UPSTREAM_UNAVAILABLE",
  );
  err.retryAfter = retryAfter;
  err.cause = cause;
  return err;
}

/** The result of `fn`, or an error as soon as the signal fires. What `fn` does afterwards is ignored. */
function untilAborted(fn, signal) {
  return Promise.race([
    fn(signal),
    new Promise((_, reject) => {
      signal.addEventListener(
        "abort",
        () => reject(signal.reason ?? new DOMException("Aborted", "AbortError")),
        { once: true },
      );
    }),
  ]);
}

/**
 * @param {string} name - the service, as the visitor reads it in the message
 * @param {(signal: AbortSignal) => Promise<any>} fn
 * @param {object} [options]
 * @param {number} [options.timeoutMs]
 * @param {AbortSignal} [options.signal] - the deadline of the request it is for
 * @param {string} [options.circuit] - when parts of a service fail on their own (one per AI model)
 */
async function callUpstream(name, fn, { timeoutMs = 8000, signal, circuit: circuitName = name } = {}) {
  const circuit = circuitOf(circuitName);
  const state = stateOf(circuit);
  if (state === "open" || (state === "half-open" && circuit.trying)) {
    throw unavailable(name, Math.max(1, Math.ceil((circuit.pausedUntil - Date.now()) / 1000)));
  }

  circuit.trying = true;
  const timeout = AbortSignal.timeout(timeoutMs);
  const asStep = { kind: SpanKind.CLIENT, attributes: { "server.service.name": name } };
  const call = () => step(name, asStep, () => untilAborted(fn, signal ? AbortSignal.any([signal, timeout]) : timeout));
  const started = performance.now();
  let outcome;
  try {
    const result = await requestContext.outside().time(call);
    // fetch() does not throw on an error of the server.
    outcome = result instanceof Response && result.status >= 500 ? "failed" : "ok";
    return result;
  } catch (err) {
    if (err instanceof ApiError) throw err;
    if (isRefusal(err)) {
      outcome = "refused";
      throw err;
    }
    // When the visitor gave up first, that says nothing about the service.
    if (!signal?.aborted) outcome = "failed";
    throw unavailable(name, 5, err);
  } finally {
    circuit.trying = false;
    if (outcome) outsideCallDone({ service: name, outcome, ms: performance.now() - started });
    if (outcome === "failed") failed(circuitName, circuit);
    else if (outcome) succeeded(circuitName, circuit);
  }
}

/** For the health page and the metrics: { Razorpay: "closed", … } */
function circuitStates() {
  return Object.fromEntries([...circuits].map(([name, circuit]) => [name, stateOf(circuit)]));
}

function resetCircuitsForTesting() {
  circuits.clear();
}

module.exports = { callUpstream, circuitStates, resetCircuitsForTesting, FAILURES_IN_A_ROW, PAUSE_MS };

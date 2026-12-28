// How fast this server answers. The last requests are kept in memory, for the
// page "Performance" of the admin website and for a line in the log when an
// address becomes slow. Prometheus gets the same numbers (./metrics.js), from
// all servers and for as long as it likes.
//
// The time is our own: waiting for Razorpay, the file storage or an AI model is
// taken off (see outside() in ./requestContext.js) and shown by itself.
const logger = require("./logger");
const metrics = require("./metrics");

const MINUTE = 60_000;

// What 95 of 100 answers have to manage, in milliseconds. From the product
// requirements, 13.1: "excluding payment/email provider".
const TARGETS = { suggestions: 400, read: 700, change: 800 };

function targetOf(method, route) {
  if (route === "/api/products/suggestions") return TARGETS.suggestions;
  return method === "GET" || method === "HEAD" ? TARGETS.read : TARGETS.change;
}

/** Keeps the last `size` entries. */
function ring(size) {
  let entries = [];
  let next = 0;
  return {
    add(entry) {
      entries[next] = { at: Date.now(), ...entry };
      next = (next + 1) % size;
    },
    since: (time) => entries.filter(({ at }) => at >= time),
    clear() {
      entries = [];
      next = 0;
    },
  };
}

const requests = ring(20_000);
const outsideCalls = ring(2_000);

// The visitor left before the answer was there. Counted, but it says nothing
// about how long the answer would have taken.
const GIVEN_UP = 499;

function requestDone({ method, route, status, ms }) {
  metrics.requests.observe({ method, route, status }, ms / 1000);
  requests.add({ name: `${method} ${route}`, method, route, status, ms });
}

function outsideCallDone({ service, outcome, ms }) {
  metrics.outsideCalls.observe({ service, outcome }, ms / 1000);
  outsideCalls.add({ name: service, outcome, ms });
}

/** The time that `share` of all did not exceed. `sorted` starts with the fastest. */
const percentile = (sorted, share) => Math.round(sorted[Math.ceil(sorted.length * share) - 1]);

function timesOf(entries) {
  const sorted = entries.map(({ ms }) => ms).sort((a, b) => a - b);
  if (!sorted.length) return { p50: null, p95: null, p99: null };
  return { p50: percentile(sorted, 0.5), p95: percentile(sorted, 0.95), p99: percentile(sorted, 0.99) };
}

const summaryOf = (entries) => ({
  requests: entries.length,
  failed: entries.filter(({ status }) => status >= 500).length,
  ...timesOf(entries.filter(({ status }) => status !== GIVEN_UP)),
});

/** The addresses used since `time`, the slowest compared with its target first. */
const routesSince = (time) =>
  Object.values(Object.groupBy(requests.since(time), ({ name }) => name))
    .map((entries) => {
      const [{ method, route }] = entries;
      return { method, route, target: targetOf(method, route), ...summaryOf(entries) };
    })
    .sort((a, b) => b.p95 / b.target - a.p95 / a.target);

/** Everything the page shows, for the last `minutes` in steps of `stepMinutes`. */
function report({ minutes, stepMinutes, now = Date.now() }) {
  const from = now - minutes * MINUTE;
  const recent = requests.since(from);

  const step = stepMinutes * MINUTE;
  const steps = Object.groupBy(recent, ({ at }) => Math.floor(at / step));
  const points = [];
  for (let i = Math.floor(from / step) + 1; i <= Math.floor(now / step); i += 1) {
    points.push({ at: new Date(i * step).toISOString(), ...summaryOf(steps[i] ?? []) });
  }

  const calls = Object.groupBy(outsideCalls.since(from), ({ name }) => name);
  return {
    total: summaryOf(recent),
    points,
    routes: routesSince(from),
    outside: Object.entries(calls).map(([name, entries]) => ({
      name,
      calls: entries.length,
      failed: entries.filter(({ outcome }) => outcome === "failed").length,
      ...timesOf(entries),
    })),
  };
}

// ----------------------------- a word in the log -----------------------------

const LOOK_EVERY = 5 * MINUTE;
const LOOK_BACK = 15 * MINUTE;
const ENOUGH = 20; // with fewer requests, one slow answer would be news

const slow = new Set();

/** Says once that an address has become slow, and once that it is fast again. */
function lookForSlowRoutes(now = Date.now()) {
  for (const { method, route, requests: count, p95, target } of routesSince(now - LOOK_BACK)) {
    const name = `${method} ${route}`;
    const isSlow = count >= ENOUGH && p95 > target;
    const details = { slowRoute: name, p95Ms: p95, targetMs: target, requests: count };
    if (isSlow && !slow.has(name)) {
      slow.add(name);
      logger.warn(details, "An address answers slower than its target");
    } else if (!isSlow && slow.delete(name)) {
      logger.info(details, "An address is as fast as it should be again");
    }
  }
}

/** Returns a function that stops it. */
function startLatencyWatch() {
  const timer = setInterval(lookForSlowRoutes, LOOK_EVERY);
  timer.unref();
  return () => clearInterval(timer);
}

function resetForTesting() {
  requests.clear();
  outsideCalls.clear();
  slow.clear();
}

module.exports = {
  requestDone,
  outsideCallDone,
  report,
  lookForSlowRoutes,
  startLatencyWatch,
  resetForTesting,
  GIVEN_UP,
};

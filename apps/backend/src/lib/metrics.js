// What this process counts for Prometheus. GET /api/metrics hands it out
// (controllers/metrics.controller.js); docs/MONITORING.md says what each number
// is good for.
//
// A label may only have values this code chooses, never something a visitor can
// make up: each new value is one more row that stays in memory.
const { collectDefaultMetrics, Counter, Gauge, Histogram, register } = require("@prometheus-io/client");

const env = require("../config/env");

const requests = new Histogram({
  name: "eco_request_duration_seconds",
  help: "Time to answer a request, without the time spent waiting for outside services",
  labelNames: ["method", "route", "status"],
  // 0.4, 0.7 and 0.8 are the targets in ./latency.js.
  buckets: [0.025, 0.05, 0.1, 0.2, 0.4, 0.7, 0.8, 1.5, 3, 5, 10],
});

const outsideCalls = new Histogram({
  name: "eco_outside_call_duration_seconds",
  help: "Time an outside service (Razorpay, email, file storage, ...) took to answer",
  labelNames: ["service", "outcome"],
  buckets: [0.1, 0.25, 0.5, 1, 2, 5, 10, 30],
});

const outsidePaused = new Gauge({
  name: "eco_outside_service_paused",
  help: "1 while a service that failed several times in a row is left alone",
  labelNames: ["service"],
});

const jobs = new Counter({
  name: "eco_jobs_total",
  help: "Background jobs by how they ended: done, retried or given_up",
  labelNames: ["queue", "outcome"],
});

const cacheReads = new Counter({
  name: "eco_cache_reads_total",
  help: "Reads from the cache: hit or miss",
  labelNames: ["result"],
});

const rateLimitEvents = new Counter({
  name: "eco_rate_limit_events_total",
  help: "What the rate limiter had to do, by policy",
  labelNames: ["policy", "event"],
});

// These three are looked up when Prometheus asks, see services/metrics.service.js.
const databaseUp = new Gauge({ name: "eco_database_up", help: "1 when the database answers" });

const jobsWaiting = new Gauge({
  name: "eco_jobs_waiting",
  help: "Jobs waiting in a queue. Those in a queue named ...-failed were given up",
  labelNames: ["queue"],
});

const openWebhooks = new Gauge({
  name: "eco_payment_webhooks_open",
  help: "Messages from Razorpay that are not settled yet",
  labelNames: ["status"],
});

new Gauge({
  name: "eco_build_info",
  help: "Which version is running",
  labelNames: ["service", "version"],
}).set({ service: env.SERVICE_NAME, version: env.APP_VERSION }, 1);

// Processor time, memory, how long the event loop is held up.
if (env.METRICS_TOKEN) collectDefaultMetrics();

module.exports = {
  requests,
  outsideCalls,
  outsidePaused,
  jobs,
  cacheReads,
  rateLimitEvents,
  databaseUp,
  jobsWaiting,
  openWebhooks,
  register,
};

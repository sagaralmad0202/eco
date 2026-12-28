const { queueSizes } = require("../../lib/jobQueue");
const { report } = require("../../lib/latency");
const { circuitStates } = require("../../utils/upstream");
const { getHealth } = require("../health.service");

// How the chart is divided. Steps of half an hour also fit Indian time.
const STEP_MINUTES = { 60: 5, 360: 30, 1440: 30 };

/** How fast this server has answered lately, and how what it depends on is doing. */
async function getPerformance({ minutes }) {
  const [health, sizes] = await Promise.all([getHealth(), queueSizes()]);
  const { outside, ...measured } = report({ minutes, stepMinutes: STEP_MINUTES[minutes] });
  const states = circuitStates();
  const jobs = Object.entries(sizes ?? {});
  const sum = (entries) => entries.reduce((total, [, size]) => total + size, 0);
  return {
    minutes,
    ...measured,
    outside: outside.map((service) => ({ ...service, paused: states[service.name] === "open" })),
    server: {
      version: health.version,
      startedAt: new Date(Date.now() - process.uptime() * 1000).toISOString(),
      cache: health.cache.store,
      rateLimiter: health.rateLimiter,
      jobQueue: health.jobQueue,
      jobsWaiting: sum(jobs.filter(([queue]) => !queue.endsWith("-failed"))),
      jobsGivenUp: sum(jobs.filter(([queue]) => queue.endsWith("-failed"))),
    },
  };
}

module.exports = { getPerformance };

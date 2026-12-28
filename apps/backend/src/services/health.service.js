const env = require("../config/env");
const { getMetrics } = require("../lib/cache");
const { isQueueRunning } = require("../lib/jobQueue");
const prisma = require("../lib/prisma");
const { isRedisConfigured, isRedisReady } = require("../lib/redis");
const { circuitStates } = require("../utils/upstream");

// Whoever asks (Render, a load balancer) gives up after about five seconds.
const DATABASE_MS = 3000;

/** Throws when the database does not answer in time. */
async function checkDatabase() {
  let timer;
  const tooLate = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`No answer within ${DATABASE_MS / 1000}s`)), DATABASE_MS);
  });
  try {
    // A read of a table, not SELECT 1: only those get over a restart of the database.
    await Promise.race([prisma.category.findFirst({ select: { id: true } }), tooLate]);
  } finally {
    clearTimeout(timer);
  }
}

async function getHealth() {
  await checkDatabase();
  let rateLimiter = "disabled";
  if (env.RATE_LIMIT_ENABLED && !isRedisConfigured()) rateLimiter = "memory";
  else if (env.RATE_LIMIT_ENABLED) rateLimiter = isRedisReady() ? "ready" : "unavailable";

  const outsideServices = circuitStates();
  const jobQueue = isQueueRunning() ? "running" : "stopped";
  const degraded =
    rateLimiter === "unavailable" || jobQueue === "stopped" || Object.values(outsideServices).includes("open");

  return {
    status: degraded ? "degraded" : "healthy",
    version: env.APP_VERSION,
    uptimeSeconds: Math.round(process.uptime()),
    database: "connected",
    rateLimiter,
    jobQueue,
    outsideServices,
    cache: getMetrics(),
    timestamp: new Date().toISOString(),
  };
}

module.exports = { checkDatabase, getHealth };

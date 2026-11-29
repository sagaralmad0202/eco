const env = require("../config/env");
const { getMetrics } = require("../lib/cache");
const prisma = require("../lib/prisma");
const { isRedisReady } = require("../lib/redis");

async function getHealth() {
  await prisma.$queryRaw`SELECT 1`;
  let rateLimiter = "disabled";
  if (env.RATE_LIMIT_ENABLED)
    rateLimiter = isRedisReady() ? "ready" : "unavailable";

  return {
    status: rateLimiter === "unavailable" ? "degraded" : "healthy",
    database: "connected",
    rateLimiter,
    cache: getMetrics(),
    timestamp: new Date().toISOString(),
  };
}

module.exports = { getHealth };

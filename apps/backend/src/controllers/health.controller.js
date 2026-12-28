const env = require("../config/env");
const { isStopping } = require("../lib/lifecycle");
const logger = require("../lib/logger");
const healthService = require("../services/health.service");

// The answer to a caller says only what does not work. Why is in the log: the
// words of the database contain its address.
const databaseAway = (res, err) => {
  logger.error({ err }, "Health check: the database does not answer");
  res.status(503).json({ success: false, status: "unhealthy", database: "disconnected" });
};

/** GET /api/health - everything about this server, for people and for monitoring. */
async function getHealth(req, res) {
  try {
    res.json({ success: true, ...(await healthService.getHealth()) });
  } catch (err) {
    databaseAway(res, err);
  }
}

/**
 * GET /api/health/live - does the process answer at all? "No" means: restart it.
 * Says nothing about the database, because a restart does not bring that back.
 */
const getLiveness = (req, res) => res.json({ success: true, status: "alive", version: env.APP_VERSION });

/** GET /api/health/ready - may a load balancer send requests here? */
async function getReadiness(req, res) {
  if (isStopping()) return res.status(503).json({ success: false, status: "stopping" });
  try {
    await healthService.checkDatabase();
    return res.json({ success: true, status: "ready" });
  } catch (err) {
    return databaseAway(res, err);
  }
}

module.exports = { getHealth, getLiveness, getReadiness };

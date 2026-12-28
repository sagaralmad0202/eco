const { createHash, timingSafeEqual } = require("node:crypto");

const env = require("../config/env");
const { readMetrics } = require("../services/metrics.service");

const digest = (text) => createHash("sha256").update(text).digest();

/** GET /api/metrics - for Prometheus, which sends METRICS_TOKEN. For everybody else there is no such page. */
async function getMetrics(req, res, next) {
  const [, token] = /^Bearer (.+)$/.exec(req.headers.authorization ?? "") ?? [];
  if (!env.METRICS_TOKEN || !token || !timingSafeEqual(digest(token), digest(env.METRICS_TOKEN))) return next();
  const { type, text } = await readMetrics();
  return res.set("Cache-Control", "no-store").type(type).send(text);
}

module.exports = { getMetrics };

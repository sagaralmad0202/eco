const { queueSizes } = require("../lib/jobQueue");
const logger = require("../lib/logger");
const metrics = require("../lib/metrics");
const prisma = require("../lib/prisma");
const { checkDatabase } = require("./health.service");

/** What is not counted along the way, but looked up. */
async function lookUp() {
  metrics.jobsWaiting.reset();
  metrics.openWebhooks.reset();
  try {
    await checkDatabase();
    const [sizes, webhooks] = await Promise.all([
      queueSizes(),
      prisma.paymentWebhookEvent.groupBy({
        by: ["status"],
        where: { status: { in: ["RECEIVED", "FAILED", "NEEDS_REVIEW"] } },
        _count: true,
      }),
    ]);
    for (const [queue, size] of Object.entries(sizes ?? {})) metrics.jobsWaiting.set({ queue }, size);
    for (const { status, _count } of webhooks) metrics.openWebhooks.set({ status }, _count);
    metrics.databaseUp.set(1);
  } catch (err) {
    logger.error({ err }, "Metrics: the database does not answer");
    metrics.databaseUp.set(0);
  }
}

/** Everything as Prometheus reads it. */
async function readMetrics() {
  await lookUp();
  return { type: metrics.register.contentType, text: await metrics.register.metrics() };
}

module.exports = { readMetrics };

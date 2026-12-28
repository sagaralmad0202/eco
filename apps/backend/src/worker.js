// The background work alone, without the API: npm run worker.
//
// Needed only when the API servers run with RUN_JOBS=false, so that a rush of
// emails cannot slow down customers' requests and both can be scaled apart.
process.env.SERVICE_NAME ??= "eco-worker";
require("./telemetry"); // before everything else, see there

const adminReads = require("./lib/adminReads");
const { startBackgroundWork } = require("./lib/backgroundWork");
const { connectDatabase } = require("./lib/connectDatabase");
const { keepQueueRunning, stopQueue } = require("./lib/jobQueue");
const { onShutdown } = require("./lib/lifecycle");
const logger = require("./lib/logger");
const prisma = require("./lib/prisma");
const { closeRedis, initializeRedis } = require("./lib/redis");
const { settled } = require("./services/notifications/events");

async function start() {
  await connectDatabase();
  // To tell the API servers what changed: the stock, and news for open tabs.
  await initializeRedis();
  const stopBackgroundWork = await startBackgroundWork();
  keepQueueRunning();
  logger.info("Worker started");

  onShutdown(
    async () => {
      stopBackgroundWork();
      await settled();
      await stopQueue();
      await Promise.allSettled([prisma.$disconnect(), adminReads.$disconnect(), closeRedis()]);
    },
    { timeoutMs: 25_000 },
  );
}

start();

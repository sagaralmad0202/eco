require("./telemetry"); // first, see there
const app = require("./app");
const env = require("./config/env");
const prisma = require("./lib/prisma");
const adminReads = require("./lib/adminReads");
const logger = require("./lib/logger");
const { startBackgroundWork } = require("./lib/backgroundWork");
const { startLatencyWatch } = require("./lib/latency");
const { connectDatabase } = require("./lib/connectDatabase");
const { closeRedis, initializeRedis } = require("./lib/redis");
const { keepQueueRunning, stopQueue } = require("./lib/jobQueue");
const { onShutdown } = require("./lib/lifecycle");
const live = require("./lib/live");
const { settled } = require("./services/notifications/events");
const { startDevTunnel } = require("./lib/devTunnel");

async function start() {
  await connectDatabase();

  // A bounded startup attempt avoids the first customer's request opening Redis.
  // The server can serve reads during an outage; sensitive routes return 503.
  await initializeRedis();
  const server = app.listen(env.PORT, () => {
    logger.info(
      {
        port: env.PORT,
        env: env.NODE_ENV,
        docs: `http://localhost:${env.PORT}/docs`,
        health: `http://localhost:${env.PORT}/api/health`,
      },
      `Server listening on http://localhost:${env.PORT}`,
    );
  });

  // A load balancer keeps its connections open for about a minute. This server
  // must not close one first: a request that is just arriving on it would fail
  // with a 502. Headers and body have a limit of their own, so a client that
  // sends them drop by drop cannot hold a connection for ever.
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
  server.requestTimeout = 60_000;

  for (const warning of env.SINGLE_SERVER_ONLY) logger.warn(warning);

  live.start(server);
  startLatencyWatch();

  // Dev only (NGROK_* set): public HTTPS address for phone Google sign-in.
  // Not awaited — the API is already serving while the tunnel connects.
  const devTunnel = startDevTunnel();

  // Load the search-suggestion snapshot now, so the first shopper to type in
  // the search box does not wait for the catalogue. Not awaited.
  require("./services/product.service").warmCatalogue();

  const stopBackgroundWork = env.RUN_JOBS ? await startBackgroundWork() : () => {};
  // Also without background work of its own: this server puts jobs in. Not
  // awaited, because the API works without it.
  keepQueueRunning();

  // Graceful shutdown: stop taking new requests, let in-flight ones finish,
  // then close the database pool. Killing the process outright can leave a
  // half-written order behind.
  onShutdown(
    async () => {
      // From now on /api/health/ready says no. The load balancer needs a moment
      // to see it; until then its requests are still answered.
      await new Promise((resolve) => setTimeout(resolve, env.SHUTDOWN_DELAY_SECONDS * 1000));
      stopBackgroundWork();
      // A live connection never ends by itself, and server.close waits for it.
      live.stop();
      // Nor would a connection that was busy a moment ago and is kept for the next request.
      setInterval(() => server.closeIdleConnections(), 250);
      await new Promise((resolve) => server.close(resolve));
      // Notifications of the last requests are still being written.
      await settled();
      await Promise.allSettled([
        stopQueue(),
        prisma.$disconnect(),
        adminReads.$disconnect(),
        closeRedis(),
        devTunnel.then((close) => close()),
      ]);
    },
    // Render ends a process by force after 30 seconds.
    { timeoutMs: (env.SHUTDOWN_DELAY_SECONDS + 25) * 1000 },
  );
}

start();

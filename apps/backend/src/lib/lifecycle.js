// How a process of this backend ends: the API server and the worker.
const logger = require("./logger");
const { stopTracing } = require("../telemetry");

let stopping = false;

/**
 * Calls `stop` once, when the process is asked to end or can no longer be
 * trusted, and leaves after it. Never waits longer than `timeoutMs`.
 */
function onShutdown(stop, { timeoutMs }) {
  async function shutdown(signal, code = 0) {
    // A second signal must not start a second teardown and take the database
    // away from requests that are still being answered.
    if (stopping) return;
    stopping = true;
    logger.info({ signal }, "Shutting down");

    const forceExit = setTimeout(() => {
      logger.error(`Forced shutdown after ${timeoutMs / 1000}s`);
      process.exit(1);
    }, timeoutMs);
    forceExit.unref();

    try {
      await stop();
      await stopTracing();
      logger.info("Closed cleanly");
    } catch (err) {
      logger.error({ err }, "Error while closing");
      code = 1;
    }
    process.exit(code);
  }

  process.on("SIGTERM", () => shutdown("SIGTERM"));
  process.on("SIGINT", () => shutdown("SIGINT"));

  // A promise rejection nobody caught means the app is in an unknown state.
  // Log it and exit rather than continuing on corrupt assumptions.
  process.on("unhandledRejection", (reason) => {
    logger.error({ err: reason }, "Unhandled promise rejection");
    shutdown("unhandledRejection", 1);
  });

  // Same reasoning, but stricter: after an uncaught exception the process may
  // hold half-mutated module state, so finish in-flight work and leave. The
  // process manager restarts us clean.
  process.on("uncaughtException", (err) => {
    logger.fatal({ err }, "Uncaught exception");
    shutdown("uncaughtException", 1);
  });
}

module.exports = { onShutdown, isStopping: () => stopping };

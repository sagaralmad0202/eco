// Background job queue powered by pg-boss.
//
// pg-boss stores jobs in PostgreSQL tables it manages itself, so there is no
// separate broker to run or pay for. The tables are created automatically on
// the first call to `boss.start()`.
//
// Usage:
//   const { enqueue } = require("./jobQueue");
//   await enqueue("send-email", { to: "user@example.com", ... });
//
// Workers register handlers at boot via `registerWorker()`. Each handler
// receives a job and may throw to trigger automatic retry (3 attempts,
// exponential backoff). After all retries are exhausted the job moves to a
// dead-letter state and is logged.

const { randomUUID } = require("crypto");
const PgBoss = require("pg-boss");
const env = require("../config/env");
const logger = require("./logger");

let boss = null;
let started = false;

// pg-boss 10 drops a job without any error when its queue was never created,
// so every queue is created once before it is used. Creating one that is
// already there does nothing.
const queues = new Map();
function ensureQueue(name) {
  if (!queues.has(name)) {
    const creating = boss.createQueue(name).catch((err) => {
      queues.delete(name); // try again with the next job
      throw err;
    });
    queues.set(name, creating);
  }
  return queues.get(name);
}

// Jobs this server does itself instead of putting them in the shared queue.
const local = new Map();

/**
 * Returns the singleton pg-boss instance. Created lazily so modules can
 * import `enqueue` at require-time without pg-boss connecting before the
 * server is ready.
 */
function getInstance() {
  if (!boss) {
    boss = new PgBoss({
      connectionString: env.DATABASE_URL,

      // Automatically archive completed/failed jobs after 7 days.
      archiveCompletedAfterSeconds: 7 * 24 * 60 * 60,
      archiveFailedAfterSeconds: 14 * 24 * 60 * 60,

      // Keep maintenance queries light on Neon free tier.
      maintenanceIntervalMinutes: 5,
    });

    boss.on("error", (err) => {
      logger.error({ err }, "[job-queue] pg-boss error");
    });
  }

  return boss;
}

/**
 * Start the job queue. Call once after the database is connected.
 * pg-boss creates its schema tables on the first run automatically.
 */
async function startQueue() {
  const instance = getInstance();

  if (started) return instance;

  await instance.start();
  started = true;

  logger.info("[job-queue] pg-boss started");
  return instance;
}

/**
 * Stop the job queue gracefully. Lets in-flight jobs finish before closing.
 * Call during server shutdown.
 */
async function stopQueue() {
  if (!boss || !started) return;

  try {
    await boss.stop({ graceful: true, timeout: 8000 });
    started = false;
    queues.clear();
    logger.info("[job-queue] pg-boss stopped");
  } catch (err) {
    logger.error({ err }, "[job-queue] Error stopping pg-boss");
  }
}

/**
 * Enqueue a job for background processing.
 *
 * @param {string} name - The queue name (e.g. "send-email").
 * @param {object} data - Serializable payload passed to the worker.
 * @param {object} [options] - pg-boss send options (retryLimit, retryDelay, etc.).
 * @returns {Promise<string|null>} The job ID, or null if the queue hasn't started.
 */
async function enqueue(name, data, options = {}) {
  if (local.has(name)) {
    const id = randomUUID();
    setImmediate(() =>
      Promise.resolve(local.get(name)({ id, data })).catch((err) =>
        logger.error({ err, jobName: name }, "[job-queue] Local job failed"),
      ),
    );
    return id;
  }

  if (!started) {
    // Queue not started yet (e.g. during tests or early boot).
    // Fall back to logging so the call site doesn't need to know.
    logger.warn(
      { jobName: name },
      "[job-queue] Queue not started — job not enqueued",
    );
    return null;
  }

  const defaults = {
    retryLimit: 3,
    retryDelay: 30,       // seconds between first retry
    retryBackoff: true,   // exponential: 30s, 60s, 120s
    expireInMinutes: 15,  // kill the job if it runs longer than 15 min
  };

  await ensureQueue(name);
  const jobId = await boss.send(name, data, { ...defaults, ...options });
  logger.debug({ jobName: name, jobId }, "[job-queue] Job enqueued");
  return jobId;
}

/**
 * Register a worker handler for a named queue. Called at boot after startQueue().
 *
 * @param {string} name - Queue name to listen on.
 * @param {function} handler - async (job) => void, one job at a time. Throw to trigger retry.
 * @param {object} [options] - pg-boss work options.
 */
async function registerWorker(name, handler, options = {}) {
  if (!boss || !started) {
    throw new Error(
      `Cannot register worker "${name}" — call startQueue() first`,
    );
  }

  await ensureQueue(name);
  // pg-boss 10 hands over a list of jobs.
  await boss.work(name, { batchSize: 1, ...options }, async (jobs) => {
    for (const job of jobs) await handler(job);
  });
  logger.info({ queue: name }, "[job-queue] Worker registered");
}

/**
 * Do the jobs of a queue in this process and keep them out of the shared
 * queue. For a server that cannot do them for others: one without a mail
 * account must not take emails another server is able to send.
 */
function runLocally(name, handler) {
  local.set(name, handler);
}

module.exports = {
  startQueue,
  stopQueue,
  enqueue,
  registerWorker,
  runLocally,
  // Exposed for testing only.
  _getInstance: getInstance,
};

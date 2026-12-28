// Background job queue powered by pg-boss.
//
// pg-boss stores jobs in PostgreSQL tables it manages itself, so there is no
// separate broker to run or pay for. The tables are created automatically on
// the first start.
//
// Usage:
//   const { enqueue } = require("./jobQueue");
//   await enqueue("send-email", { to: "user@example.com", ... });
//
// Workers register handlers at boot via `registerWorker()`. Each handler
// receives a job and may throw to have it tried again (3 times by default, with
// longer and longer pauses). A job that failed every time is kept in a second
// queue, "send-email-failed", see scripts/failedJobs.js.

const { randomUUID } = require("crypto");
const { SpanKind } = require("@opentelemetry/api");
const PgBoss = require("pg-boss");
const env = require("../config/env");
const logger = require("./logger");
const metrics = require("./metrics");
const requestContext = require("./requestContext");
const { carry, continueTrace, step } = require("./tracing");

const START_AGAIN_MS = 30_000;

let boss = null;
let started = false;
let startAgain = null;

// What this process does: jobs of the shared queue, and jobs it keeps to itself.
const workers = new Map();
const local = new Map();

const failedQueue = (name) => `${name}-failed`;

/** With a second queue for the jobs that failed every time, so none is lost silently. */
async function createQueue(name) {
  const deadLetter = failedQueue(name);
  await boss.createQueue(deadLetter);
  await boss.createQueue(name, { deadLetter });
  // createQueue leaves a queue alone that is there already, perhaps from before
  // there was a second one.
  await boss.updateQueue(name, { deadLetter });
}

// pg-boss 10 drops a job without any error when its queue was never created,
// so every queue is created once before it is used.
const queues = new Map();
function ensureQueue(name) {
  if (!queues.has(name)) {
    const creating = createQueue(name).catch((err) => {
      queues.delete(name); // try again with the next job
      throw err;
    });
    queues.set(name, creating);
  }
  return queues.get(name);
}

// The log lines of a job can be found by its id, and by that of the request it
// comes from. In a trace it is a step of that request.
const inContext = (name, handler) => (job) =>
  requestContext.run({ jobId: job.id, requestId: job.data?.requestId }, () =>
    continueTrace(job.data, () =>
      step(`job ${name}`, { kind: SpanKind.CONSUMER, attributes: { "messaging.destination.name": name } }, () =>
        handler(job),
      ),
    ),
  );

/** Counts how a job ended, and says in the log whether a failed one gets another chance. */
const watched = (name, handler) => async (job) => {
  try {
    await handler(job);
    metrics.jobs.inc({ queue: name, outcome: "done" });
  } catch (err) {
    const triesAgain = job.retryCount < job.retryLimit;
    const details = { err, queue: name, tries: job.retryCount + 1 };
    if (triesAgain) logger.warn(details, "[job-queue] Job failed, it will be tried again");
    else logger.error(details, `[job-queue] Job given up, it is kept in ${failedQueue(name)}`);
    metrics.jobs.inc({ queue: name, outcome: triesAgain ? "retried" : "given_up" });
    throw err;
  }
};

/**
 * Returns the singleton pg-boss instance. Created lazily so modules can
 * import `enqueue` at require-time without pg-boss connecting before the
 * server is ready.
 */
function getInstance() {
  if (!boss) {
    boss = new PgBoss({
      connectionString: env.DATABASE_URL,
      connectionTimeoutMillis: 15_000,
      query_timeout: 30_000,

      // Automatically archive completed/failed jobs after 7 days.
      archiveCompletedAfterSeconds: 7 * 24 * 60 * 60,
      archiveFailedAfterSeconds: 14 * 24 * 60 * 60,

      // Keep maintenance queries light on Neon free tier.
      maintenanceIntervalMinutes: 5,
      // No job here runs by the clock, and looking for some costs 14 queries a minute.
      schedule: false,
    });

    boss.on("error", (err) => {
      logger.error({ err }, "[job-queue] pg-boss error");
    });
  }

  return boss;
}

async function work(name) {
  const { handler, options } = workers.get(name);
  await ensureQueue(name);
  // pg-boss 10 hands over a list of jobs.
  await boss.work(name, { batchSize: 1, ...options, includeMetadata: true }, async (jobs) => {
    for (const job of jobs) await inContext(name, watched(name, handler))(job);
  });
  logger.info({ queue: name }, "[job-queue] Worker registered");
}

/**
 * Start the job queue. Call once after the database is connected.
 * pg-boss creates its schema tables on the first run automatically.
 */
async function startQueue() {
  const instance = getInstance();

  if (started) return instance;

  try {
    await instance.start();
  } catch (err) {
    // One that did not start cannot be started again.
    boss = null;
    throw err;
  }
  started = true;
  logger.info("[job-queue] pg-boss started");
  for (const name of workers.keys()) await work(name);
  return instance;
}

/** Starts the queue, now or as soon as the database lets it. Never throws. */
async function keepQueueRunning() {
  try {
    await startQueue();
  } catch (err) {
    logger.error({ err }, `[job-queue] Could not start, trying again in ${START_AGAIN_MS / 1000}s`);
    startAgain = setTimeout(keepQueueRunning, START_AGAIN_MS);
    startAgain.unref();
  }
}

/**
 * Stop the job queue gracefully. Lets in-flight jobs finish before closing.
 * Call during server shutdown.
 */
async function stopQueue() {
  clearTimeout(startAgain);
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

/** Does a job in this process, once, without the shared queue. */
function doHere(name, handler, data) {
  const job = { id: randomUUID(), data };
  setImmediate(() =>
    inContext(name, handler)(job).catch((err) =>
      logger.error({ err, jobName: name }, "[job-queue] Local job failed"),
    ),
  );
  return job.id;
}

/**
 * Enqueue a job for background processing.
 *
 * @param {string} name - The queue name (e.g. "send-email").
 * @param {object} data - Serializable payload passed to the worker.
 * @param {object} [options] - pg-boss send options (retryLimit, retryDelay, etc.).
 * @returns {Promise<string|null>} The job ID, or null if nobody can do it now.
 */
async function enqueue(name, data, options = {}) {
  const { requestId } = requestContext.current() ?? {};
  data = { ...data, ...(requestId && { requestId }), ...carry() };

  if (local.has(name)) return doHere(name, local.get(name), data);

  if (!started) {
    // The database was away when the queue was to start. One try is better than none.
    if (workers.has(name)) return doHere(name, workers.get(name).handler, data);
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

/** How many jobs wait in each queue. Null while the queue is not running. */
async function queueSizes() {
  if (!started) return null;
  const { rows } = await boss.getDb().executeSql(`
    SELECT q.name, count(j.id)::int AS size
    FROM pgboss.queue q LEFT JOIN pgboss.job j ON j.name = q.name AND j.state < 'active'
    GROUP BY q.name`);
  return Object.fromEntries(rows.map(({ name, size }) => [name, size]));
}

/**
 * Take the jobs of a queue, from now on or as soon as the queue has started.
 *
 * @param {string} name - Queue name to listen on.
 * @param {function} handler - async (job) => void, one job at a time. Throw to trigger retry.
 * @param {object} [options] - pg-boss work options.
 */
async function registerWorker(name, handler, options = {}) {
  workers.set(name, { handler, options });
  if (started) await work(name);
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
  keepQueueRunning,
  stopQueue,
  isQueueRunning: () => started,
  enqueue,
  registerWorker,
  runLocally,
  failedQueue,
  queueSizes,
  // Exposed for testing only.
  _getInstance: getInstance,
};

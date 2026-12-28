// What has to be done without anybody waiting for it: sending emails, giving
// back the stock of orders nobody paid for, deleting what has expired.
//
// An API server does it on the side. With RUN_JOBS=false it does not, and a
// worker (src/worker.js) has to run next to it. Several at once do not disturb
// each other: a job is given to one of them, an order is released only once, and
// deleting what is already gone does nothing.
const { registerWorker, runLocally } = require("./jobQueue");
const { startIdempotencyCleanup } = require("./idempotencyCleanup");
const { startReservationSweeper } = require("./reservationSweep");
const { startTokenCleanup } = require("./tokenCleanup");
const { registerEmailWorker } = require("../workers/emailWorker");

/** Returns a function that stops the clocks. Jobs being done end with the queue. */
async function startBackgroundWork() {
  await registerEmailWorker({ registerWorker, runLocally });
  const stops = [startTokenCleanup(), startReservationSweeper(), startIdempotencyCleanup()];
  return () => stops.forEach((stop) => stop());
}

module.exports = { startBackgroundWork };

const adminReads = require("./adminReads");
const logger = require("./logger");
const prisma = require("./prisma");

const MAX_ATTEMPTS = 5;
const RETRY_DELAY_MS = 3000;

/**
 * Connects before anything else starts, so a bad DATABASE_URL fails loudly here
 * instead of on a customer's first request. Ends the process when it cannot.
 */
async function connectDatabase() {
  // Neon Serverless compute may take several seconds to resume from idle, so we retry.
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      if (attempt > 1) {
        logger.info(`Connecting to database (attempt ${attempt}/${MAX_ATTEMPTS} - resuming compute)...`);
      }
      await prisma.$connect();
      logger.info("Database connected");
      // Not awaited: it only saves the first admin page the wait for a connection.
      adminReads.$connect().catch(() => {});
      return;
    } catch (err) {
      if (attempt === MAX_ATTEMPTS) {
        logger.fatal(
          { err },
          "Could not connect to the database. Check DATABASE_URL in your .env file.",
        );
        process.exit(1);
      }
      logger.warn(
        `Database connection attempt ${attempt}/${MAX_ATTEMPTS} failed (${err.message ? err.message.split("\n")[0] : "connection error"}). Retrying in ${RETRY_DELAY_MS / 1000}s...`,
      );
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
    }
  }
}

module.exports = { connectDatabase };

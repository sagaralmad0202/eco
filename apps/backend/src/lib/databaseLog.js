// What the database clients (./prisma and ./adminReads) have to say goes into
// our log. By themselves they print it as plain text between the JSON lines.
const env = require("../config/env");
const logger = require("./logger");

const LEVELS = ["warn", "error"];

const options = {
  log: LEVELS.map((level) => ({ emit: "event", level })),
  // Otherwise an error also shows the lines of code around the query.
  errorFormat: env.LOCAL_DEV ? "colorless" : "minimal",
};

function logProblems(client) {
  for (const level of LEVELS) {
    client.$on(level, ({ target, message }) => {
      // "quaint::connector::postgres" is about the connection itself. "user.create"
      // is an error that was thrown as well: whoever made the query deals with it.
      if (target.includes("::")) logger.warn({ target, problem: message }, "Database connection");
    });
  }
  return client;
}

module.exports = { options, logProblems };

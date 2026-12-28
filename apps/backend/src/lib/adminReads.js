const { PrismaClient } = require("../../node_modules/.prisma/admin-reads");
const env = require("../config/env");
const { logProblems, options } = require("./databaseLog");
const { withReconnect } = require("./reconnect");

// Reads for the admin screens. This client loads a record and everything that
// belongs to it in one joined query; the shop's client (./prisma) asks once per
// relation. The database is far away, so a page of orders took 4.7 s that way
// and takes about 0.4 s this way.
//
// The setting (relationJoins) is a preview feature of Prisma and would apply to
// every query of a client. That is why checkout and payments keep their own.
// Never write with this client.
const adminReads =
  globalThis.__adminReads ??
  withReconnect(logProblems(new PrismaClient(options)), { onlyReads: true });

if (env.NODE_ENV !== "production") globalThis.__adminReads = adminReads;

module.exports = adminReads;

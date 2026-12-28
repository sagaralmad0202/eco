// What happens when the database restarts, as Neon does from time to time.
//
// All connections in the pool are dead then, and Prisma does not get rid of
// them: a read that meets one fails with P1017 and puts it back, so the next
// read meets it again, for ever. The shop stayed down until the server itself
// was restarted. Only the start of a transaction takes a dead connection out.

const CLOSED = "P1017";
// More than a pool can hold.
const MAX_CONNECTIONS = 100;

const READS = new Set([
  "findUnique",
  "findUniqueOrThrow",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "count",
  "aggregate",
  "groupBy",
]);

/** Begins empty transactions until one works. Each that fails takes one dead connection with it. */
async function dropDeadConnections(client) {
  for (let i = 0; i < MAX_CONNECTIONS; i += 1) {
    try {
      return await client.$transaction(async () => {});
    } catch (err) {
      if (err?.code !== CLOSED) throw err;
    }
  }
}

/**
 * The same client, but its reads survive a restart of the database. A write is
 * not repeated: it could have been done before the line went dead. Hardly any
 * request begins with one, and after its first read the pool is clean.
 *
 * @param {boolean} [options.onlyReads] - this client never writes, so raw queries are repeated too
 */
function withReconnect(client, { onlyReads = false } = {}) {
  return client.$extends({
    name: "reconnect",
    query: {
      async $allOperations({ operation, args, query }) {
        for (let attempt = 1; ; attempt += 1) {
          try {
            return await query(args);
          } catch (err) {
            if (err?.code !== CLOSED || attempt === 3 || !(onlyReads || READS.has(operation))) throw err;
            await dropDeadConnections(client);
          }
        }
      },
    },
  });
}

module.exports = { withReconnect, dropDeadConnections };

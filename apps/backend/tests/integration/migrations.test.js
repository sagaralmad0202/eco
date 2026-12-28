const { execFileSync } = require("node:child_process");
const path = require("node:path");
const { testDatabaseUrl } = require("./database");

// globalSetup has built this database from the migrations alone, as a new server
// or a restored one would be. The code is generated from schema.prisma. When the
// two differ, somebody changed the schema and forgot the migration.
test("the migrations build the schema that the code expects", () => {
  const sql = execFileSync(
    process.execPath,
    [
      require.resolve("prisma/build/index.js"),
      "migrate",
      "diff",
      "--from-url",
      testDatabaseUrl(),
      "--to-schema-datamodel",
      path.join(__dirname, "../../prisma/schema.prisma"),
      "--script",
    ],
    { encoding: "utf8", env: { ...process.env, PRISMA_HIDE_UPDATE_MESSAGE: "1" }, stdio: ["ignore", "pipe", "inherit"] },
  );
  const statements = sql.split("\n").filter((line) => line && !line.startsWith("--"));
  // Known and harmless: the database could make these ids itself, the code always sends them.
  expect(statements).toEqual([
    'ALTER TABLE "idempotency_keys" ALTER COLUMN "id" DROP DEFAULT;',
    'ALTER TABLE "payment_webhook_events" ALTER COLUMN "id" DROP DEFAULT;',
  ]);
});

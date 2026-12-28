const { execFileSync } = require("child_process");
const { PrismaClient } = require("@prisma/client");
const { testDatabaseUrl, testRedisUrl } = require("./database");

// Builds the database from the migrations, as a new server or a new developer
// would. So every run also proves that this still works.
module.exports = async function globalSetup() {
  testRedisUrl();
  const url = testDatabaseUrl();
  const prisma = new PrismaClient({ datasourceUrl: url, log: [] });
  try {
    await prisma.$executeRaw`DROP SCHEMA IF EXISTS public CASCADE`;
    await prisma.$executeRaw`DROP SCHEMA IF EXISTS pgboss CASCADE`;
    await prisma.$executeRaw`CREATE SCHEMA public`;
  } catch (err) {
    throw new Error(`The test database does not answer (${err.message.trim().split("\n").pop()}). See docs/TESTING.md.`);
  } finally {
    await prisma.$disconnect();
  }
  execFileSync(process.execPath, [require.resolve("prisma/build/index.js"), "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url, PRISMA_HIDE_UPDATE_MESSAGE: "1" },
    stdio: ["ignore", "ignore", "inherit"],
  });
};

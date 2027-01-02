// Tests against a real PostgreSQL (and a real Redis when TEST_REDIS_URL is set):
// npm run test:integration. The database is emptied first: see tests/integration/database.js.
module.exports = {
  testEnvironment: "node",
  moduleNameMapper: { "^supertest$": "<rootDir>/tests/helpers/supertest.js" },
  testMatch: ["**/tests/integration/**/*.test.js"],
  globalSetup: "<rootDir>/tests/integration/globalSetup.js",
  setupFilesAfterEnv: ["<rootDir>/tests/setup.js", "<rootDir>/tests/integration/setup.js"],
  testTimeout: 20_000,
};

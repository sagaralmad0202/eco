// The integration tests delete everything in their database. So it must be one
// that was made for them: on this computer, with "test" in its name. A real
// address, such as the one in .env, is refused.
const DEFAULT = "postgresql://postgres:postgres@127.0.0.1:5432/eco_test";
const THIS_COMPUTER = ["127.0.0.1", "localhost", "[::1]"];

function testDatabaseUrl(address = process.env.TEST_DATABASE_URL || DEFAULT) {
  const url = new URL(address);
  if (!THIS_COMPUTER.includes(url.hostname) || !/^\/[a-z0-9_]*test[a-z0-9_]*$/i.test(url.pathname)) {
    throw new Error(
      'TEST_DATABASE_URL must be a database on this computer with "test" in its name: the tests delete everything in it.',
    );
  }
  url.search = ""; // such as ?schema=public; some tests add settings of their own
  return url.href;
}

/** The test Redis is emptied as well. Without TEST_REDIS_URL the tests use a stand-in for it. */
function testRedisUrl(address = process.env.TEST_REDIS_URL) {
  if (!address) return null;
  if (!THIS_COMPUTER.includes(new URL(address).hostname)) {
    throw new Error("TEST_REDIS_URL must be a Redis on this computer: the tests delete everything in it.");
  }
  return address;
}

module.exports = { testDatabaseUrl, testRedisUrl };

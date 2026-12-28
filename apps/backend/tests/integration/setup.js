// Runs after tests/setup.js, before the code of the app is loaded.
const Redis = require("ioredis");
const { testDatabaseUrl, testRedisUrl } = require("./database");

process.env.DATABASE_URL = testDatabaseUrl();
process.env.DIRECT_URL = process.env.DATABASE_URL;
// The tests send more requests in a second than a person may. The limits have
// tests of their own.
process.env.RATE_LIMIT_ENABLED = "false";
const redis = testRedisUrl();
if (redis) {
  process.env.USE_REDIS_MOCK = "false";
  process.env.REDIS_URL = redis;
  // Every file starts with an empty one, as it does with the stand-in.
  beforeAll(async () => {
    const client = new Redis(redis);
    await client.flushdb();
    client.disconnect();
  });
  // Clearing the cache before each test (tests/setup.js) opens a connection in every file.
  afterAll(() => require("../../src/lib/redis").closeRedis());
}

// The settings are read once, when the server starts. Each case starts a small
// process with exactly the variables it names.
const { spawnSync } = require("child_process");
const path = require("path");

const BASE = {
  PATH: process.env.PATH,
  // Any other value would read the developer's .env file.
  NODE_ENV: "test",
  DATABASE_URL: "postgresql://u:p@db.example.test/shop",
  DIRECT_URL: "postgresql://u:p@db.example.test/shop",
  JWT_ACCESS_SECRET: "a".repeat(40),
  JWT_REFRESH_SECRET: "b".repeat(40),
};
const ENV_FILE = path.resolve(__dirname, "../src/config/env.js");

function load(variables) {
  const result = spawnSync(
    process.execPath,
    [
      "-e",
      // Keeps the .env file of the machine out, also for development and production.
      `require("dotenv").config = () => ({});
       const env = require(${JSON.stringify(ENV_FILE)});
       console.log(JSON.stringify(env));`,
    ],
    { env: { ...BASE, ...variables }, cwd: path.resolve(__dirname, ".."), encoding: "utf8" },
  );
  return result.status === 0 ? JSON.parse(result.stdout) : { failed: result.stderr };
}

// What production refuses to start without.
const PRODUCTION = {
  NODE_ENV: "production",
  CLIENT_ORIGIN: "https://shop.example",
  SMTP_HOST: "smtp.example.test",
  SMTP_USER: "u",
  SMTP_PASS: "p",
  RAZORPAY_KEY_ID: "rzp_test_example",
  RAZORPAY_KEY_SECRET: "s",
  RAZORPAY_WEBHOOK_SECRET: "w",
};

test("a developer's machine: no limits, no https, stack traces, and no Argon2 hashes in a shared database", () => {
  expect(load({ NODE_ENV: "development" })).toMatchObject({
    LOCAL_DEV: true,
    PUBLIC_SERVER: false,
    RATE_LIMIT_ENABLED: false,
    COOKIE_SECURE: false,
    TRUST_PROXY: "false",
    CACHE_ENABLED: true,
    PASSWORD_HASHING: "bcrypt",
    SINGLE_SERVER_ONLY: [],
  });
  expect(load({ NODE_ENV: "development", DATABASE_URL: "postgresql://u@localhost:5432/shop" }).PASSWORD_HASHING).toBe("argon2id");
  expect(load({ NODE_ENV: "development", PASSWORD_HASHING: "argon2id" }).PASSWORD_HASHING).toBe("argon2id");
});

test("Render counts as public, even with NODE_ENV=development", () => {
  const env = load({ NODE_ENV: "development", RENDER: "true" });
  expect(env).toMatchObject({
    LOCAL_DEV: false,
    PUBLIC_SERVER: true,
    RATE_LIMIT_ENABLED: true,
    COOKIE_SECURE: true,
    TRUST_PROXY: "cloudflare",
    PASSWORD_HASHING: "argon2id",
  });
  expect(env.SINGLE_SERVER_ONLY).toHaveLength(2);
});

test("a server without Redis starts and says what then works per server", () => {
  const env = load(PRODUCTION);
  expect(env).toMatchObject({ RATE_LIMIT_ENABLED: true, COOKIE_SECURE: true });
  expect(env.SINGLE_SERVER_ONLY[0]).toContain("REDIS_URL");
  expect(
    load({ ...PRODUCTION, REDIS_URL: "redis://r:6379", STORAGE_ACCESS_KEY: "k", STORAGE_SECRET_KEY: "s" }).SINGLE_SERVER_ONLY,
  ).toEqual([]);
});

test("a cookie without https is refused in production", () => {
  expect(load({ ...PRODUCTION, COOKIE_SECURE: "false" }).failed).toContain("COOKIE_SECURE");
});

test("what is set explicitly wins", () => {
  expect(
    load({ RENDER: "true", NODE_ENV: "development", RATE_LIMIT_ENABLED: "false", TRUST_PROXY: "10.0.0.0/8", CACHE_ENABLED: "false" }),
  ).toMatchObject({ RATE_LIMIT_ENABLED: false, TRUST_PROXY: "10.0.0.0/8", CACHE_ENABLED: false });
  expect(load({ TRUST_PROXY: "true" }).failed).toContain("TRUST_PROXY");
  expect(load({ PASSWORD_HASHING: "md5" }).failed).toContain("PASSWORD_HASHING");
});

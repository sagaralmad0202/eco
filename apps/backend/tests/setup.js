// The .env file is not read here (src/config/env.js), so these are all the
// settings a test sees, on every machine.
process.env.NODE_ENV = "test";
// LOG_LEVEL=debug npm test shows the log.
process.env.LOG_LEVEL ??= "silent";
process.env.CLIENT_ORIGIN = "http://localhost:5173";
process.env.PUBLIC_API_ORIGIN = "http://localhost:5000";
process.env.DATABASE_URL = "postgresql://test:test@localhost:5432/test";
process.env.DIRECT_URL = "postgresql://test:test@localhost:5432/test";
process.env.JWT_ACCESS_SECRET = "test-access-secret-at-least-32-characters";
process.env.JWT_REFRESH_SECRET = "test-refresh-secret-at-least-32-characters";
process.env.SHIPPING_FLAT_FEE = "5.00";
process.env.TAX_PERCENT = "18";
process.env.RAZORPAY_KEY_ID = "rzp_test_unit_tests_only";
process.env.RAZORPAY_KEY_SECRET = "unit-test-razorpay-key-secret";
process.env.RAZORPAY_WEBHOOK_SECRET = "unit-test-razorpay-webhook-secret";
process.env.USE_REDIS_MOCK = "true";
process.env.REDIS_URL = "redis://127.0.0.1:6379";
process.env.RATE_LIMIT_NAMESPACE = "ecommerce-test";
process.env.TRUST_PROXY = "false";

// Without Jest there is none: redis.integration.test.js also loads these
// settings in a process of its own.
globalThis.beforeEach?.(async () => {
  try {
    const { clearCacheForTesting } = require("../src/lib/cache");
    await clearCacheForTesting();
    require("../src/utils/upstream").resetCircuitsForTesting();
  } catch {
    // Non-fatal if a module is not initialized
  }
});

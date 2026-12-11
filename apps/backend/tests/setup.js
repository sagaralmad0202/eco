process.env.NODE_ENV = "test";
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

beforeEach(async () => {
  try {
    const { clearCacheForTesting } = require("../src/lib/cache");
    await clearCacheForTesting();
  } catch {
    // Non-fatal if cache module is not initialized
  }
});

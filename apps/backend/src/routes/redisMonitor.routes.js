const { createRateLimitedRouter } = require("../lib/rateLimiter/router");
const { authenticate, requireRole } = require("../middleware/authenticate");
const validate = require("../middleware/validate");
const schemas = require("../middleware/validators/redisMonitor.validators");
const controller = require("../controllers/redisMonitor.controller");

// It can read and delete everything in the cache, so administrators only, on
// every server and in every environment.
const router = createRateLimitedRouter("/api/admin/redis", {
  middleware: [authenticate, requireRole("ADMIN")],
});

const query = (schema) => validate(schema, "query");
const key = validate(schemas.keyParam, "params");

// Real-time overview & SSE live stream
router.get("/overview", controller.getOverview);
router.get("/events", controller.streamEvents);
router.get("/events/recent", query(schemas.recentEvents), controller.getRecentEvents);

// Key Explorer and Deep Inspector
router.get("/keys", query(schemas.listKeys), controller.getKeys);
router.get("/keys/:key", key, controller.inspectKey);
router.get("/lifecycle/:key", key, controller.getKeyLifecycle);

// Historical Performance Analytics
router.get("/analytics", query(schemas.analytics), controller.getAnalytics);

// Safe Administrative Actions
router.post("/keys/delete", validate(schemas.deleteKey), controller.deleteKey);
router.post("/keys/invalidate", validate(schemas.invalidatePattern), controller.invalidatePattern);

module.exports = router;

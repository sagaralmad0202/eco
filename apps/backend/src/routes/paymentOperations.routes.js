const { createRateLimitedRouter } = require("../lib/rateLimiter/router");
const { authenticate, requireRole } = require("../middleware/authenticate");
const controller = require("../controllers/paymentOperations.controller");

const router = createRateLimitedRouter("/api/admin/payments", {
  middleware: [authenticate, requireRole("ADMIN")],
});

router.get("/webhook-review", controller.listWebhookReviewEvents);

module.exports = router;

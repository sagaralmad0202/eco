const { createRateLimitedRouter } = require("../lib/rateLimiter/router");
const controller = require("../controllers/payment.webhook.controller");

const router = createRateLimitedRouter("/api/payments");
router.post("/webhook", controller.razorpayWebhook);

module.exports = router;

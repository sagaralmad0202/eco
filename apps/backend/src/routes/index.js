const express = require("express");
const healthController = require("../controllers/health.controller");
const metricsController = require("../controllers/metrics.controller");

const authRoutes = require("./auth.routes");
const userRoutes = require("./user.routes");
const productRoutes = require("./product.routes");
const offerRoutes = require("./offer.routes");
const cartRoutes = require("./cart.routes");
const wishlistRoutes = require("./wishlist.routes");
const orderRoutes = require("./order.routes");
const addressRoutes = require("./address.routes");
const paymentRoutes = require("./payment.routes");
const paymentWebhookRoutes = require("./payment.webhook.routes");
const { productReviewRouter, reviewRouter } = require("./review.routes");

const uploadRoutes = require("./upload.routes");
const contactRoutes = require("./contact.routes");
const redisMonitorRoutes = require("./redisMonitor.routes");
const paymentOperationsRoutes = require("./paymentOperations.routes");
const adminRoutes = require("./admin.routes");
const notificationRoutes = require("./notification.routes");

const router = express.Router();

router.get("/health", healthController.getHealth);
router.get("/health/live", healthController.getLiveness);
router.get("/health/ready", healthController.getReadiness);
router.get("/metrics", metricsController.getMetrics);
router.use("/auth", authRoutes);
router.use("/users", userRoutes);
router.use("/account", userRoutes); // /api/account alias for REST convention
router.use("/upload", uploadRoutes); // /api/upload dedicated file upload API
router.use("/products", productRoutes);
router.use("/products/:productId/reviews", productReviewRouter);
router.use("/offers", offerRoutes);
router.use("/cart", cartRoutes);
router.use("/wishlist", wishlistRoutes);
router.use("/orders", orderRoutes);
router.use("/addresses", addressRoutes);
// Provider-to-server callbacks use their own HMAC verification, not shopper
// authentication. Mount before the authenticated payment router.
router.use("/payments", paymentWebhookRoutes);
router.use("/payments", paymentRoutes);
router.use("/reviews", reviewRouter);
router.use("/contact", contactRoutes);
router.use("/notifications", notificationRoutes);

router.use("/admin/redis", redisMonitorRoutes);
router.use("/admin/payments", paymentOperationsRoutes);
router.use("/admin", adminRoutes);

module.exports = router;

const { createRateLimitedRouter } = require("../lib/rateLimiter/router");
const controller = require("../controllers/notification.controller");
const { authenticate } = require("../middleware/authenticate");
const validate = require("../middleware/validate");
const {
  listQuerySchema,
  idParamSchema,
  updatePreferencesSchema,
} = require("../middleware/validators/notification.validators");

// Everything here is about the signed-in person's own notifications.
const router = createRateLimitedRouter("/api/notifications", { middleware: [authenticate] });

router.route("/").get(validate(listQuerySchema, "query"), controller.list).delete(controller.clear);

// Named paths first: "/:id" would take them.
router.route("/unread-count").get(controller.unreadCount);
router.route("/read-all").patch(controller.markAllRead);
router
  .route("/preferences")
  .get(controller.getPreferences)
  .patch(validate(updatePreferencesSchema), controller.updatePreferences);
router.route("/live-ticket").post(controller.liveTicket);

const id = validate(idParamSchema, "params");
router.route("/:id").get(id, controller.get).delete(id, controller.remove);
router.route("/:id/read").patch(id, controller.markRead);
router.route("/:id/unread").patch(id, controller.markUnread);

module.exports = router;

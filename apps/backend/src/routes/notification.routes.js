const { createRateLimitedRouter } = require("../lib/rateLimiter/router");
const controller = require("../controllers/notification.controller");
const { authenticate } = require("../middleware/authenticate");
const validate = require("../middleware/validate");
const {
  appQuerySchema,
  listQuerySchema,
  idParamSchema,
  updatePreferencesSchema,
} = require("../middleware/validators/notification.validators");

// Everything here is about the signed-in person's own notifications.
const router = createRateLimitedRouter("/api/notifications", { middleware: [authenticate] });

const app = validate(appQuerySchema, "query");
router.route("/").get(validate(listQuerySchema, "query"), controller.list).delete(app, controller.clear);

// Named paths first: "/:id" would take them.
router.route("/unread-count").get(app, controller.unreadCount);
router.route("/read-all").patch(app, controller.markAllRead);
router
  .route("/preferences")
  .get(app, controller.getPreferences)
  .patch(app, validate(updatePreferencesSchema), controller.updatePreferences);
router.route("/live-ticket").post(controller.liveTicket);

const id = validate(idParamSchema, "params");
router.route("/:id").get(id, controller.get).delete(id, app, controller.remove);
router.route("/:id/read").patch(id, app, controller.markRead);
router.route("/:id/unread").patch(id, app, controller.markUnread);

module.exports = router;

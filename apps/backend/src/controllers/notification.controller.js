const asyncHandler = require("../utils/asyncHandler");
const notifications = require("../services/notifications/notification.service");
const live = require("../lib/live");

// Whose notifications these are always comes from req.user (set by
// authenticate). No handler reads a user id from the request.

const handler = (work, message) =>
  asyncHandler(async (req, res) => {
    const data = await work(req);
    res.setHeader("Cache-Control", "no-store");
    res.json({ success: true, ...(message && { message }), data });
  });

module.exports = {
  list: handler((req) => notifications.list(req.user.id, req.query)),
  unreadCount: handler(async (req) => ({ unread: await notifications.unreadCount(req.user.id, req.query.app) })),
  get: handler((req) => notifications.get(req.user.id, req.params.id)),
  markRead: handler((req) => notifications.setRead(req.user.id, req.params.id, true, req.query.app)),
  markUnread: handler((req) => notifications.setRead(req.user.id, req.params.id, false, req.query.app)),
  markAllRead: handler((req) => notifications.markAllRead(req.user.id, req.query.app)),
  remove: handler((req) => notifications.remove(req.user.id, req.params.id, req.query.app), "Notification deleted"),
  clear: handler((req) => notifications.clear(req.user.id, req.query.app), "Notifications cleared"),
  getPreferences: handler((req) => notifications.getPreferences(req.user, req.query.app)),
  updatePreferences: handler((req) => notifications.updatePreferences(req.user, req.body, req.query.app), "Preferences saved"),
  liveTicket: handler((req) => live.issueTicket(req.user.id)),
};

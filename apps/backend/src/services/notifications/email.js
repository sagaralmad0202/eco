const env = require("../../config/env");
const { CATEGORIES } = require("./catalogue");

const firstOrigin = (list) => (list || "").split(",")[0].trim().replace(/\/$/, "");
// An email needs full addresses. Without ADMIN_ORIGIN an admin's email simply
// has no button.
const ORIGINS = { shop: () => firstOrigin(env.CLIENT_ORIGIN), admin: () => firstOrigin(env.ADMIN_ORIGIN) };

/** What the email for a notification says, ready for lib/emailTemplate.js. */
function emailFor(notification, role, { subject, heading, paragraphs, buttonLabel = "Open eco", contact, ...more } = {}) {
  const category = CATEGORIES[notification.category];
  const path = notification.actionUrl;
  const origin = ORIGINS[category.app ?? (role === "ADMIN" ? "admin" : "shop")]();
  return {
    ...more, // preview, delivery, steps, items, rows, details, orderId
    subject: subject ?? notification.title,
    heading: heading ?? notification.title,
    paragraphs: paragraphs ?? [notification.message],
    button: path && origin ? { label: buttonLabel, url: `${origin}${path}` } : undefined,
    help: contact && origin ? { question: contact, label: "Contact us", url: `${origin}/contact` } : undefined,
    notes: category.locked
      ? []
      : ["You can choose which emails you get on your account page, under Notifications."],
  };
}

module.exports = { emailFor };

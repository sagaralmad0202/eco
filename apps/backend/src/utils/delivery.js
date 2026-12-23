const { storeDate, addDays } = require("./storeTime");

// How long a delivery usually takes, counted from the day of the order. The
// admin can set other dates on a single order (table order_deliveries).
const DELIVERY_DAYS = { from: 4, to: 7 };
// Paid and not at the customer's door yet.
const ON_THE_WAY = ["CONFIRMED", "PACKED", "SHIPPED"];

/** The usual dates for an order placed at this moment: { from, to } as "YYYY-MM-DD". */
function usualDelivery(placedAt = new Date()) {
  const day = storeDate(new Date(placedAt));
  return { from: addDays(day, DELIVERY_DAYS.from), to: addDays(day, DELIVERY_DAYS.to) };
}

/**
 * When an order is expected: { from, to, changed, late }, or null when nothing
 * is on its way. `late` means the last day has passed, so nobody should be
 * shown those dates as a promise any more.
 */
function expectedDelivery(order, now = new Date()) {
  if (!ON_THE_WAY.includes(order.status)) return null;
  const set = order.delivery;
  const dates = set
    ? { from: set.expectedFrom.toISOString().slice(0, 10), to: set.expectedTo.toISOString().slice(0, 10) }
    : usualDelivery(order.placedAt);
  return { ...dates, changed: Boolean(set), late: dates.to < storeDate(now) };
}

module.exports = { ON_THE_WAY, usualDelivery, expectedDelivery };

// The shop runs on Indian time. Timestamps are stored in UTC, so "today",
// "this month" and report ranges are cut at midnight in India, not in UTC.
const STORE_TIME_ZONE = "Asia/Kolkata";
const OFFSET_MS = 5.5 * 60 * 60 * 1000; // India has no daylight saving time
const DAY_MS = 24 * 60 * 60 * 1000;

/** "2026-12-23" → the moment that day starts in India. */
function startOfStoreDay(date) {
  return new Date(`${date}T00:00:00.000+05:30`);
}

/** The calendar day in India for a moment, as "YYYY-MM-DD". */
function storeDate(moment = new Date()) {
  return new Date(moment.getTime() + OFFSET_MS).toISOString().slice(0, 10);
}

/** "2026-12-23" plus n days, as "YYYY-MM-DD". */
function addDays(date, days) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

module.exports = { STORE_TIME_ZONE, startOfStoreDay, storeDate, addDays };

const TIME_ZONE = "Asia/Kolkata";
const dayOf = (moment) => new Date(moment).toLocaleDateString("en-CA", { timeZone: TIME_ZONE });
const show = (options) => {
  const format = new Intl.DateTimeFormat("en-IN", { timeZone: TIME_ZONE, ...options });
  return (value) => format.format(new Date(value));
};
const clock = show({ hour: "numeric", minute: "2-digit" });

export const dateTime = show({
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
});

export const isToday = (value, now = Date.now()) => dayOf(value) === dayOf(now);

/** "Just now", "5 min ago", "3 h ago", "Yesterday, 4:10 pm", then the date. */
export function timeAgo(value, now = Date.now()) {
  const minutes = Math.floor((now - Date.parse(value)) / 60_000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes} min ago`;
  if (dayOf(value) === dayOf(now)) return `${Math.floor(minutes / 60)} h ago`;
  if (dayOf(value) === dayOf(now - 86_400_000)) return `Yesterday, ${clock(value)}`;
  return dateTime(value);
}

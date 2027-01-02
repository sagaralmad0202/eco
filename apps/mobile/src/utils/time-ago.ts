const TIME_ZONE = 'Asia/Kolkata';
const dayOf = (moment: number) => new Date(moment).toLocaleDateString('en-CA', { timeZone: TIME_ZONE });
const clock = new Intl.DateTimeFormat('en-IN', { timeZone: TIME_ZONE, hour: 'numeric', minute: '2-digit' });
const dateTime = new Intl.DateTimeFormat('en-IN', { timeZone: TIME_ZONE, day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

/** "Just now", "5 min ago", "3 h ago", "Yesterday, 4:10 pm", then the date: the same words as the web shop. */
export function timeAgo(value: string, now = Date.now()) {
  const then = Date.parse(value);
  const minutes = Math.floor((now - then) / 60_000);
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (dayOf(then) === dayOf(now)) return `${Math.floor(minutes / 60)} h ago`;
  if (dayOf(then) === dayOf(now - 86_400_000)) return `Yesterday, ${clock.format(then)}`;
  return dateTime.format(then);
}

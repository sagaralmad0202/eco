/** The number on the bell. Nothing unread: nothing there. */
export function NotificationBadge({ count }) {
  if (!count) return null
  return (
    <span
      key={count}
      aria-hidden
      className="absolute -top-0.5 -right-0.5 min-w-5 animate-pop rounded-full border-2 border-surface bg-danger px-1 text-center text-[11px]/4 font-bold text-white tabular-nums dark:text-on-action"
    >
      {count > 99 ? '99+' : count}
    </span>
  )
}

import NotificationItem from "./NotificationItem";

/** A page of notifications, or what to say while there is nothing to show. */
export default function NotificationList({ view, compact, empty, onRetry, onOpen }) {
  if (view.status === "failed" && !view.items) {
    return (
      <div role="alert" className="px-5 py-10 text-center">
        <p className="text-sm/5 text-fg-secondary">Couldn’t load your notifications.</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 h-11 cursor-pointer rounded-full border border-line-control px-5 text-sm font-medium text-fg hover:bg-surface-muted"
        >
          Try again
        </button>
      </div>
    );
  }
  if (!view.items) {
    return (
      <div role="status" className="px-3 py-2">
        <span className="sr-only">Loading</span>
        {[0, 1, 2].map((n) => (
          <div key={n} className="flex animate-pulse gap-3 py-3">
            <div className="size-10 rounded-full bg-surface-muted" />
            <div className="flex-1 space-y-2 py-1">
              <div className="h-4 w-1/2 rounded bg-surface-muted" />
              <div className="h-3 w-4/5 rounded bg-surface-muted" />
            </div>
          </div>
        ))}
      </div>
    );
  }
  if (!view.items.length) return empty;
  return (
    <ul
      aria-label="Notifications"
      aria-busy={view.status === "loading"}
      className={compact ? "p-2" : "divide-y divide-line border-y border-line"}
    >
      {view.items.map((item) => (
        <NotificationItem key={item.id} item={item} compact={compact} onOpen={onOpen} />
      ))}
    </ul>
  );
}

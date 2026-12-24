/** The number on the bell. Nothing unread: nothing there. */
export default function NotificationBadge({ count }) {
  if (!count) return null;
  return (
    <span
      key={count}
      aria-hidden="true"
      className="eco-pop absolute top-1.5 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] leading-none font-semibold text-white"
    >
      {count > 99 ? "99+" : count}
    </span>
  );
}

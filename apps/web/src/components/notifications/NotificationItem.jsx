import { CheckIcon, EnvelopeIcon, TrashIcon } from "@heroicons/react/24/outline";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import { useAppDispatch } from "../../redux/hooks";
import { removeNotification, setRead } from "../../redux/slices/notificationsSlice";
import { dateTime, timeAgo } from "../../utils/timeAgo";
import { linkOf, typeOf } from "./types";

const iconButton =
  "grid size-11 cursor-pointer place-items-center rounded-full text-fg-secondary transition-colors hover:bg-white hover:text-fg dark:hover:bg-neutral-700";

/** One notification. Opening it marks it as read and goes to what it is about. */
export default function NotificationItem({ item, compact, onOpen }) {
  const dispatch = useAppDispatch();
  const [Icon, colours] = typeOf(item.type);
  const to = linkOf(item);

  const mark = async (isRead) => {
    if (item.isRead === isRead) return;
    const { error } = await dispatch(setRead({ item, isRead }));
    if (error) toast.error("Couldn’t change the notification. Try again.", { id: "notification" });
  };
  const remove = async () => {
    const { error } = await dispatch(removeNotification(item));
    if (error) toast.error("Couldn’t delete the notification. Try again.", { id: "notification" });
  };
  const open = () => {
    mark(true);
    onOpen?.();
  };

  const name = (
    <>
      {!item.isRead && <span className="sr-only">Unread: </span>}
      {item.title}
      {/* The whole row can be pressed, except its buttons. */}
      <span className="absolute inset-0" aria-hidden="true" />
    </>
  );
  const main = "cursor-pointer text-left break-words outline-none hover:underline";
  const flip = item.isRead ? "Mark as unread" : "Mark as read";
  const FlipIcon = item.isRead ? EnvelopeIcon : CheckIcon;

  return (
    <li
      className={`relative flex gap-3 text-left transition-colors focus-within:bg-surface-muted hover:bg-surface-muted ${
        compact ? "rounded-2xl px-3 py-3" : "px-1 py-4 sm:px-3"
      }`}
    >
      <span className={`mt-0.5 grid size-10 shrink-0 place-items-center rounded-full ${colours}`}>
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className={`text-sm/5 ${item.isRead ? "text-fg-secondary" : "font-semibold text-fg"}`}>
          {to ? (
            <Link to={to} data-row onClick={open} className={main}>
              {name}
            </Link>
          ) : (
            <button type="button" data-row onClick={open} className={main}>
              {name}
            </button>
          )}
        </p>
        <p className={`mt-0.5 text-[13px]/5 break-words text-fg-secondary ${compact ? "line-clamp-2" : ""}`}>
          {item.message}
        </p>
        <p className="mt-1 text-xs/[17px] text-fg-tertiary">
          <time dateTime={item.createdAt} title={dateTime(item.createdAt)}>
            {timeAgo(item.createdAt)}
          </time>
          {item.actor ? ` · ${item.actor.name}` : null}
        </p>
      </div>
      <div className="relative -my-1 flex shrink-0 items-start">
        <button
          type="button"
          title={flip}
          aria-label={`${flip}: ${item.title}`}
          onClick={() => mark(!item.isRead)}
          className={iconButton}
        >
          <FlipIcon className="size-5" aria-hidden="true" />
        </button>
        {!compact && (
          <button
            type="button"
            title="Delete"
            aria-label={`Delete: ${item.title}`}
            onClick={remove}
            className={`${iconButton} hover:text-danger`}
          >
            <TrashIcon className="size-5" aria-hidden="true" />
          </button>
        )}
        <span
          aria-hidden="true"
          className={`mt-[18px] size-2 rounded-full bg-red-600 transition-opacity ${item.isRead ? "opacity-0" : ""}`}
        />
      </div>
    </li>
  );
}

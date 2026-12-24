import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import { useAppDispatch } from "../../redux/hooks";
import { removeNotification, setRead } from "../../redux/slices/notificationsSlice";
import { dateTime, timeAgo } from "../../utils/timeAgo";
import NotificationMenu from "./NotificationMenu";
import { linkOf, typeOf } from "./types";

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
      {/* The whole row can be pressed, except its menu. */}
      <span className="absolute inset-0" aria-hidden="true" />
    </>
  );
  const main = "cursor-pointer text-left break-words outline-none hover:underline";

  return (
    <li
      className={`relative flex gap-3 rounded-2xl text-left transition-colors ${compact ? "p-3" : "px-3 py-4 sm:px-4"} ${
        item.isRead
          ? "focus-within:bg-surface-muted hover:bg-surface-muted"
          : "bg-[#eef6ff] focus-within:bg-[#e0eefe] hover:bg-[#e0eefe] dark:bg-sky-400/10 dark:focus-within:bg-sky-400/15 dark:hover:bg-sky-400/15"
      }`}
    >
      <span className={`mt-0.5 grid size-10 shrink-0 place-items-center rounded-full ${colours}`}>
        <Icon className="size-5" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className={`flex items-center gap-2 text-sm/5 text-fg ${item.isRead ? "" : "font-semibold"}`}>
          {to ? (
            <Link to={to} data-row onClick={open} className={main}>
              {name}
            </Link>
          ) : (
            <button type="button" data-row onClick={open} className={main}>
              {name}
            </button>
          )}
          {!item.isRead && <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-sky-600 dark:bg-sky-400" />}
        </p>
        <p className={`mt-0.5 text-[13px]/5 break-words text-fg-secondary ${compact ? "line-clamp-2" : ""}`}>
          {item.message}
        </p>
        <p className="mt-1 text-xs/[17px] text-fg-tertiary">
          <time dateTime={item.createdAt} title={dateTime(item.createdAt)}>
            {timeAgo(item.createdAt)}
          </time>
        </p>
      </div>
      <div className="relative -my-1 -mr-1.5 shrink-0">
        <NotificationMenu item={item} onMark={() => mark(!item.isRead)} onDelete={remove} />
      </div>
    </li>
  );
}

import { useEffect } from "react";
import { Cog6ToothIcon } from "@heroicons/react/24/outline";
import toast from "react-hot-toast";
import { Link } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../../redux/hooks";
import {
  fetchNotifications,
  LATEST,
  markAllRead,
  selectLatest,
  selectUnread,
} from "../../redux/slices/notificationsSlice";
import NotificationList from "./NotificationList";

/** What opens under the bell: the latest few. */
export default function NotificationDropdown({ onClose }) {
  const dispatch = useAppDispatch();
  const latest = useAppSelector(selectLatest);
  const unread = useAppSelector(selectUnread);
  const load = () => dispatch(fetchNotifications({ view: "latest", query: LATEST }));

  useEffect(() => {
    dispatch(fetchNotifications({ view: "latest", query: LATEST }));
  }, [dispatch]);

  const readAll = async () => {
    const { error } = await dispatch(markAllRead());
    if (error) toast.error("Couldn’t mark them as read. Try again.", { id: "notification" });
  };

  return (
    <>
      <div className="flex shrink-0 items-center gap-1 border-b border-line py-2 pr-2 pl-5">
        <p className="mr-auto text-base font-semibold text-fg">Notifications</p>
        {unread > 0 && (
          <button
            type="button"
            onClick={readAll}
            className="h-11 cursor-pointer rounded-full px-3 text-[13px] font-medium text-fg hover:bg-surface-muted"
          >
            Mark all as read
          </button>
        )}
        <Link
          to="/account-notifications#settings"
          onClick={onClose}
          aria-label="Notification settings"
          title="Notification settings"
          className="grid size-11 place-items-center rounded-full text-fg-secondary hover:bg-surface-muted hover:text-fg"
        >
          <Cog6ToothIcon className="size-5" aria-hidden="true" />
        </Link>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <NotificationList
          view={latest}
          compact
          onRetry={load}
          onOpen={onClose}
          empty={
            <p className="px-5 py-10 text-center text-sm/5 text-fg-secondary">
              You’re up to date. News about your orders will be here.
            </p>
          }
        />
      </div>
      <Link
        to="/account-notifications"
        data-row
        onClick={onClose}
        className="flex h-12 shrink-0 items-center justify-center border-t border-line text-sm font-medium text-fg hover:bg-surface-muted"
      >
        See all notifications
      </Link>
    </>
  );
}

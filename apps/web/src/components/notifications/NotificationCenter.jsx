import { useEffect, useState } from "react";
import { Dialog, DialogBackdrop, DialogPanel, DialogTitle } from "@headlessui/react";
import toast from "react-hot-toast";
import { Link, useSearchParams } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../../redux/hooks";
import {
  clearNotifications,
  fetchNotifications,
  markAllRead,
  selectNotificationPage,
  selectUnread,
} from "../../redux/slices/notificationsSlice";
import NotificationList from "./NotificationList";

const FILTERS = [
  ["", "All"],
  ["unread", "Unread"],
  ["read", "Read"],
];
const plain =
  "h-11 cursor-pointer rounded-full border border-line-control px-5 text-sm font-medium text-fg transition-colors hover:bg-surface-muted disabled:cursor-default disabled:opacity-50 disabled:hover:bg-transparent";

function ClearDialog({ open, unread, onClose, onConfirm, busy }) {
  return (
    <Dialog open={open} onClose={onClose} className="relative z-[9999]">
      <DialogBackdrop className="fixed inset-0 bg-black/40" />
      <div className="fixed inset-0 flex items-end justify-center sm:items-center sm:p-4">
        <DialogPanel className="w-full rounded-t-3xl bg-white p-6 text-left shadow-2xl sm:max-w-md sm:rounded-3xl dark:bg-neutral-900">
          <DialogTitle className="text-lg/7 font-semibold text-fg">Clear all notifications?</DialogTitle>
          <p className="mt-2 text-sm/6 text-fg-secondary">
            They are deleted{unread ? `, including ${unread} you haven’t read` : ""}. This can’t be undone. Your
            orders stay as they are.
          </p>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <button type="button" onClick={onClose} className={plain}>
              Keep them
            </button>
            <button
              type="button"
              onClick={onConfirm}
              disabled={busy}
              className="h-11 cursor-pointer rounded-full bg-red-700 px-5 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
            >
              {busy ? "Clearing…" : "Clear all"}
            </button>
          </div>
        </DialogPanel>
      </div>
    </Dialog>
  );
}

/** Every notification of the shopper, a page at a time. */
export default function NotificationCenter() {
  const dispatch = useAppDispatch();
  const view = useAppSelector(selectNotificationPage);
  const unread = useAppSelector(selectUnread);
  const [search, setSearch] = useSearchParams();
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  // Kept in the address, so Back and a reload keep them.
  const status = search.get("status") ?? "";
  const sort = search.get("sort") ?? "";
  const page = search.get("page") ?? "";
  const set = (changes) =>
    setSearch(
      (current) => {
        const next = new URLSearchParams(current);
        if (!("page" in changes)) next.delete("page");
        for (const [name, value] of Object.entries(changes)) {
          if (value) next.set(name, value);
          else next.delete(name);
        }
        return next;
      },
      { replace: !("page" in changes) },
    );

  const load = () =>
    dispatch(
      fetchNotifications({
        view: "page",
        query: { ...(status && { status }), ...(sort && { sort }), ...(page && { page }) },
      }),
    );
  useEffect(() => {
    dispatch(
      fetchNotifications({
        view: "page",
        query: { ...(status && { status }), ...(sort && { sort }), ...(page && { page }) },
      }),
    );
  }, [dispatch, status, sort, page]);

  const readAll = async () => {
    const { error } = await dispatch(markAllRead());
    if (error) toast.error("Couldn’t mark them as read. Try again.", { id: "notification" });
  };
  const clear = async () => {
    setBusy(true);
    const { error } = await dispatch(clearNotifications());
    if (error) toast.error("Couldn’t clear your notifications. Try again.", { id: "notification" });
    setBusy(false);
    setAsking(false);
  };

  const { pagination } = view;
  return (
    <section aria-label="Notifications" className="text-left">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="mr-auto mb-0! text-xl/7 font-semibold tracking-[-0.25px] text-fg">Notifications</h2>
        <button type="button" onClick={readAll} disabled={!unread} className={plain}>
          Mark all as read
        </button>
        <button
          type="button"
          onClick={() => setAsking(true)}
          disabled={!pagination || (!pagination.total && !status)}
          className={`${plain} text-danger`}
        >
          Clear all
        </button>
      </div>

      <div className="mt-6 mb-4 flex flex-wrap items-center gap-2">
        <div role="group" aria-label="Read or unread" className="flex gap-2">
          {FILTERS.map(([id, label]) => (
            <button
              key={label}
              type="button"
              aria-pressed={status === id}
              onClick={() => set({ status: id })}
              className={`h-11 cursor-pointer rounded-full px-5 text-sm font-medium transition-colors ${
                status === id ? "bg-action text-on-action" : "bg-surface-muted text-fg hover:bg-line"
              }`}
            >
              {label}
              {id === "unread" && unread > 0 ? ` (${unread})` : ""}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => set({ sort: sort ? "" : "oldest" })} className={`${plain} sm:ml-auto`}>
          {sort === "oldest" ? "Oldest first" : "Newest first"}
        </button>
      </div>

      <NotificationList
        view={view}
        onRetry={load}
        empty={
          <div className="rounded-2xl border border-line px-6 py-12 text-center">
            <p className="text-base font-medium text-fg">{status ? "Nothing here" : "No notifications yet"}</p>
            <p className="mt-1 text-sm/5 text-fg-secondary">
              {status ? "There are none of this kind." : "News about your orders and your account will be here."}
            </p>
            {status ? (
              <button type="button" onClick={() => set({ status: "" })} className={`${plain} mt-5`}>
                Show all
              </button>
            ) : (
              <Link to="/shop" className={`${plain} mt-5 inline-flex items-center`}>
                Go to the shop
              </Link>
            )}
          </div>
        }
      />

      {pagination?.totalPages > 1 && (
        <nav aria-label="Pages" className="mt-5 flex items-center justify-between gap-3">
          <button
            type="button"
            disabled={!pagination.hasPrev}
            onClick={() => set({ page: String(pagination.page - 1) })}
            className={plain}
          >
            Previous
          </button>
          <span className="text-sm text-fg-secondary">
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <button
            type="button"
            disabled={!pagination.hasNext}
            onClick={() => set({ page: String(pagination.page + 1) })}
            className={plain}
          >
            Next
          </button>
        </nav>
      )}

      <ClearDialog
        open={asking}
        unread={unread}
        busy={busy}
        onClose={() => setAsking(false)}
        onConfirm={clear}
      />
    </section>
  );
}

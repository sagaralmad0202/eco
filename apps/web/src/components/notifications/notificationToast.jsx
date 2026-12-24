import toast from "react-hot-toast";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { Link } from "react-router-dom";
import { linkOf, typeOf } from "./types";

/** One at a time: a newer one takes the place of the last. */
export function showNotificationToast(item) {
  const [Icon, colours] = typeOf(item.type);
  const to = linkOf(item);
  toast.custom(
    (t) => (
      // Below the header, so that the bell, the account and the bag can still be pressed.
      <div className="pointer-events-none! w-full max-w-sm pt-14 lg:pt-20">
        <div
          className={`${
            t.visible
              ? "animate-[slideInRight_0.3s_ease-out_forwards]"
              : "animate-[slideOutRight_0.3s_ease-in_forwards]"
          } pointer-events-auto flex items-start gap-3 rounded-2xl bg-white p-4 text-left text-fg shadow-lg ring-1 ring-black/5 dark:bg-neutral-800 dark:ring-white/10`}
        >
          <span className={`grid size-9 shrink-0 place-items-center rounded-full ${colours}`}>
            <Icon className="size-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm/5 font-semibold break-words">{item.title}</p>
            <p className="mt-0.5 text-[13px]/5 break-words text-fg-secondary">{item.message}</p>
            {to && (
              <Link
                to={to}
                onClick={() => toast.dismiss(t.id)}
                className="mt-2 inline-block text-sm/5 font-medium underline underline-offset-4"
              >
                See details
              </Link>
            )}
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={() => toast.dismiss(t.id)}
            className="-mt-2 -mr-2 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-fg-secondary hover:bg-surface-muted"
          >
            <XMarkIcon className="size-5" aria-hidden="true" />
          </button>
        </div>
      </div>
    ),
    { id: "notification", duration: 7000, position: "top-right" },
  );
}

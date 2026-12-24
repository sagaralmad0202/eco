import { Popover, PopoverButton, PopoverPanel } from "@headlessui/react";
import { BellIcon } from "@heroicons/react/24/outline";
import toast from "react-hot-toast";
import { useAppSelector } from "../../redux/hooks";
import { selectUnread } from "../../redux/slices/notificationsSlice";
import NotificationBadge from "./NotificationBadge";
import NotificationDropdown from "./NotificationDropdown";
import { PANEL_ID } from "./types";

const MOVES = {
  ArrowDown: (i, n) => (i + 1) % n,
  ArrowUp: (i, n) => (i <= 0 ? n - 1 : i - 1),
  Home: () => 0,
  End: (_, n) => n - 1,
};

function moveFocus(event) {
  const rows = [...event.currentTarget.querySelectorAll("[data-row]")];
  const move = MOVES[event.key];
  if (!move || !rows.length) return;
  event.preventDefault();
  rows[move(rows.indexOf(document.activeElement), rows.length)].focus();
}

/** The bell in the header, for signed-in shoppers. `onOpen` closes the header's other menus. */
export default function NotificationBell({ onOpen }) {
  const unread = useAppSelector(selectUnread);
  return (
    <Popover className="relative flex items-center" onKeyDown={moveFocus}>
      <PopoverButton
        onClick={() => {
          toast.dismiss("notification"); // it would cover the list, which has it too
          onOpen?.();
        }}
        aria-label={unread ? `Notifications: ${unread} unread` : "Notifications: nothing unread"}
        className="relative flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center rounded-full text-[#111111] transition-colors hover:bg-neutral-100 data-open:bg-neutral-100 dark:text-white dark:hover:bg-neutral-800 dark:data-open:bg-neutral-800"
      >
        <BellIcon className="size-6" aria-hidden="true" />
        <NotificationBadge count={unread} />
      </PopoverButton>
      <PopoverPanel
        transition
        role="dialog"
        aria-label="Notifications"
        id={PANEL_ID}
        className="absolute top-full -right-[5.5rem] z-50 mt-2 flex max-h-[min(36rem,calc(100dvh-6rem))] w-[25rem] max-w-[calc(100vw-2rem)] origin-top-right flex-col overflow-hidden rounded-3xl bg-white text-fg shadow-lg ring-1 ring-black/5 transition duration-200 ease-out data-closed:-translate-y-1 data-closed:opacity-0 motion-reduce:transition-none sm:right-0 dark:bg-neutral-800 dark:ring-white/10"
      >
        {({ close }) => <NotificationDropdown onClose={() => close()} />}
      </PopoverPanel>
    </Popover>
  );
}

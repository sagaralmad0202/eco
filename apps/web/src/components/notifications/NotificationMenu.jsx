import { Menu, MenuButton, MenuItem, MenuItems } from "@headlessui/react";
import { EllipsisHorizontalIcon } from "@heroicons/react/24/outline";

const entry =
  "flex h-11 w-full cursor-pointer items-center rounded-xl px-3 text-left text-sm font-medium data-focus:bg-surface-muted";

/** What can be done with one notification, in words. */
export default function NotificationMenu({ item, onMark, onDelete }) {
  return (
    <Menu>
      <MenuButton
        aria-label={`Options: ${item.title}`}
        title="Options"
        className="grid size-11 cursor-pointer place-items-center rounded-full text-fg-secondary transition-colors hover:bg-black/5 hover:text-fg data-open:bg-black/5 dark:hover:bg-white/10 dark:data-open:bg-white/10"
      >
        <EllipsisHorizontalIcon className="size-5" aria-hidden="true" />
      </MenuButton>
      <MenuItems
        anchor="bottom end"
        transition
        className="z-[60] w-44 rounded-2xl bg-white p-1.5 text-fg shadow-lg ring-1 ring-black/10 transition duration-150 ease-out outline-none data-closed:opacity-0 motion-reduce:transition-none dark:bg-neutral-800 dark:ring-white/15"
      >
        <MenuItem>
          <button type="button" onClick={onMark} className={entry}>
            {item.isRead ? "Mark as unread" : "Mark as read"}
          </button>
        </MenuItem>
        <MenuItem>
          <button type="button" onClick={onDelete} className={`${entry} text-danger`}>
            Delete
          </button>
        </MenuItem>
      </MenuItems>
    </Menu>
  );
}

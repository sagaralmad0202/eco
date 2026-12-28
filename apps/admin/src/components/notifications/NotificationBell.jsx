import { BellFilled, BellOutlined } from '@ant-design/icons'
import { useRef, useState } from 'react'
import { plural } from '../../lib/format'
import { LIST, useLiveNotifications, useUnread } from '../../lib/notifications'
import { dismiss } from '../../lib/notify'
import { preload } from '../../lib/query'
import { NotificationBadge } from './NotificationBadge'
import { NotificationDropdown } from './NotificationDropdown'
import { LATEST } from './latest'

const MOVES = {
  ArrowDown: (i, n) => (i + 1) % n,
  ArrowUp: (i, n) => (i <= 0 ? n - 1 : i - 1),
  Home: () => 0,
  End: (_, n) => n - 1,
}

/** The bell in the top bar, on every page. */
export function NotificationBell({ todo }) {
  useLiveNotifications()
  const unread = useUnread()
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  const getReady = () => preload(LIST, LATEST)

  // The browser closes a popover on Escape or a press outside it, and puts the
  // focus back on the bell. The arrow keys are ours.
  const onKeyDown = (event) => {
    const rows = [...box.current.querySelectorAll('[data-row]')]
    const move = MOVES[event.key]
    if (!move || !rows.length) return
    event.preventDefault()
    rows[move(rows.indexOf(document.activeElement), rows.length)].focus()
  }
  const Icon = open ? BellFilled : BellOutlined
  return (
    <>
      <button
        type="button"
        popoverTarget="notification-panel"
        title="Notifications"
        aria-label={unread ? `Notifications: ${plural(unread, 'unread', 'unread')}` : 'Notifications: nothing unread'}
        aria-haspopup="dialog"
        aria-expanded={open}
        onPointerEnter={getReady}
        onFocus={getReady}
        className="relative grid size-10 shrink-0 place-items-center rounded-full text-fg-secondary transition hover:bg-surface-muted hover:text-fg"
      >
        <Icon className="size-5.5" aria-hidden />
        <NotificationBadge count={unread} />
      </button>
      <div
        ref={box}
        id="notification-panel"
        popover="auto"
        role="dialog"
        aria-label="Notifications"
        onKeyDown={onKeyDown}
        data-open={open || undefined}
        onToggle={(event) => {
          setOpen(event.newState === 'open')
          if (event.newState === 'open') dismiss() // it would cover the list, which has it too
        }}
        className="menu-popover fixed inset-auto top-16 right-4 m-0 max-h-[min(40rem,calc(100dvh-6rem))] w-104 max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-lg border border-line bg-surface-raised p-0 text-fg shadow-dialog open:flex xl:top-20"
      >
        {open && <NotificationDropdown unread={unread} todo={todo} onClose={() => box.current.hidePopover?.()} />}
      </div>
    </>
  )
}

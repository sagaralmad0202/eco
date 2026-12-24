import { EllipsisOutlined } from '@ant-design/icons'
import { useEffect, useRef, useState } from 'react'
import { remove, setRead } from '../../lib/notifications'
import { useAnchored } from '../../lib/useAnchored'
import { IconButton } from '../ui'

const MOVES = { ArrowDown: 1, ArrowUp: -1 }

function Actions({ anchor, item, onClose }) {
  const box = useAnchored(anchor, { end: true })
  useEffect(() => box.current.querySelector('button').focus({ preventScroll: true }), [box])

  const onKeyDown = (event) => {
    event.stopPropagation() // the arrows of the bell move between its rows
    if (event.key === 'Tab') onClose()
    if (!MOVES[event.key]) return
    event.preventDefault()
    const entries = [...box.current.children]
    entries[(entries.indexOf(document.activeElement) + MOVES[event.key] + entries.length) % entries.length].focus()
  }
  const choose = (work) => {
    box.current.hidePopover?.() // puts the focus back
    onClose()
    work()
  }
  const entry =
    'flex h-10 w-full items-center rounded-md px-3 text-left font-medium outline-none transition-colors hover:bg-surface-muted focus:bg-surface-muted'
  return (
    <div
      ref={box}
      popover="auto"
      role="menu"
      aria-label={`Options: ${item.title}`}
      onKeyDown={onKeyDown}
      onToggle={(event) => {
        event.stopPropagation() // the bell listens to its own
        if (event.newState === 'closed') onClose()
      }}
      className="fixed inset-auto m-0 w-44 rounded-lg border border-line bg-surface-raised p-1 text-sm text-fg shadow-dialog"
    >
      <button
        type="button"
        role="menuitem"
        tabIndex={-1}
        className={entry}
        onClick={() => choose(() => setRead(item, !item.isRead))}
      >
        {item.isRead ? 'Mark as unread' : 'Mark as read'}
      </button>
      <button
        type="button"
        role="menuitem"
        tabIndex={-1}
        className={`${entry} text-danger`}
        onClick={() => choose(() => remove(item))}
      >
        Delete
      </button>
    </div>
  )
}

/** What can be done with one notification, in words. */
export function NotificationMenu({ item }) {
  const [open, setOpen] = useState(false)
  const button = useRef(null)
  return (
    <span ref={button} className="relative -my-1 -mr-1 shrink-0">
      <IconButton
        icon={EllipsisOutlined}
        label="Options"
        aria-label={`Options: ${item.title}`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      />
      {open && <Actions anchor={button} item={item} onClose={() => setOpen(false)} />}
    </span>
  )
}

import { Link } from 'react-router-dom'
import { ago, dateTime } from '../../lib/format'
import { setRead } from '../../lib/notifications'
import { NotificationMenu } from './NotificationMenu'
import { typeOf } from './types'

/** One notification. Opening it marks it as read and goes to what it is about. */
export function NotificationItem({ item, onOpen, compact }) {
  const [typeName, Icon, colours] = typeOf(item.type)
  // A link into the shop has no page here.
  const to = item.app === 'shop' ? null : item.actionUrl
  const open = () => {
    setRead(item, true)
    onOpen?.()
  }
  const name = (
    <>
      {!item.isRead && <span className="sr-only">Unread: </span>}
      {item.title}
      {/* The whole row can be pressed, except its menu. */}
      <span className="absolute inset-0" aria-hidden />
    </>
  )
  const main = 'text-left break-words outline-none hover:underline'
  return (
    <li
      className={`relative flex gap-3 rounded-lg transition-colors ${compact ? 'p-3' : 'px-3 py-4 sm:px-4'} ${
        item.isRead
          ? 'focus-within:bg-surface-muted hover:bg-surface-muted'
          : 'bg-info-surface/60 focus-within:bg-info-surface hover:bg-info-surface'
      }`}
    >
      <span className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-full ${colours}`} title={typeName}>
        <Icon className="size-4.5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className={`flex items-center gap-2 ${item.isRead ? '' : 'font-semibold'}`}>
          {to ? (
            <Link to={to} data-row onClick={open} className={main}>
              {name}
            </Link>
          ) : (
            <button type="button" data-row onClick={open} className={main}>
              {name}
            </button>
          )}
          {!item.isRead && <span aria-hidden className="size-2 shrink-0 rounded-full bg-dot-info" />}
        </p>
        <p className={`mt-0.5 text-[13px]/5 break-words text-fg-secondary ${compact ? 'line-clamp-2' : ''}`}>
          {item.message}
        </p>
        <p className="mt-1 text-xs text-fg-tertiary">
          <time dateTime={item.createdAt} title={dateTime(item.createdAt)}>
            {ago(item.createdAt)}
          </time>
          {item.actor && ` · ${item.actor.name}`}
        </p>
      </div>
      <NotificationMenu item={item} />
    </li>
  )
}

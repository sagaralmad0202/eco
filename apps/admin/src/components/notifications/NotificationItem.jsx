import { DeleteOutlined, MailOutlined, CheckOutlined } from '@ant-design/icons'
import { Link } from 'react-router-dom'
import { ago, dateTime } from '../../lib/format'
import { remove, setRead } from '../../lib/notifications'
import { IconButton } from '../ui'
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
      {/* The whole row can be pressed, except its buttons. */}
      <span className="absolute inset-0" aria-hidden />
    </>
  )
  const main = 'text-left break-words outline-none hover:underline'
  return (
    <li
      className={`group relative flex gap-3 transition-colors focus-within:bg-surface-muted hover:bg-surface-muted ${
        compact ? 'rounded-md px-3 py-2.5' : 'px-4 py-4 sm:px-5'
      }`}
    >
      <span className={`mt-0.5 grid size-9 shrink-0 place-items-center rounded-full ${colours}`} title={typeName}>
        <Icon className="size-4.5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className={item.isRead ? 'text-fg-secondary' : 'font-semibold'}>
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
      <div className="relative -my-1 flex shrink-0 items-start">
        <IconButton
          icon={item.isRead ? MailOutlined : CheckOutlined}
          label={item.isRead ? 'Mark as unread' : 'Mark as read'}
          aria-label={`${item.isRead ? 'Mark as unread' : 'Mark as read'}: ${item.title}`}
          onClick={() => setRead(item, !item.isRead)}
        />
        {!compact && (
          <IconButton
            danger
            icon={DeleteOutlined}
            label="Delete"
            aria-label={`Delete: ${item.title}`}
            onClick={() => remove(item)}
          />
        )}
        <span
          aria-hidden
          className={`mt-4 ml-1 size-2 rounded-full transition-opacity ${item.isRead ? 'opacity-0' : 'bg-dot-danger'}`}
        />
      </div>
    </li>
  )
}

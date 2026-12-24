import { RightOutlined, SettingOutlined } from '@ant-design/icons'
import { Link } from 'react-router-dom'
import { count } from '../../lib/format'
import { LIST, markAllRead } from '../../lib/notifications'
import { todoItems } from '../../lib/todo'
import { useApi } from '../../lib/useApi'
import { IconButton } from '../ui'
import { NotificationList } from './NotificationList'
import { LATEST } from './latest'

/** What opens under the bell: the work that waits, then the latest news. */
export function NotificationDropdown({ unread, todo, onClose }) {
  const state = useApi(LIST, LATEST)
  const waiting = todo ? todoItems(todo) : []
  return (
    <>
      <div className="flex h-14 shrink-0 items-center gap-1 border-b border-line pr-2 pl-5">
        <h2 className="mr-auto text-base font-semibold">Notifications</h2>
        {unread > 0 && (
          <button
            type="button"
            onClick={markAllRead}
            className="h-9 rounded-md px-3 text-[13px] font-medium text-link transition-colors hover:bg-info-surface"
          >
            Mark all as read
          </button>
        )}
        <IconButton icon={SettingOutlined} label="Notification settings" to="/account#notifications" onClick={onClose} />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {waiting.length > 0 && (
          <section aria-label="Waiting for you" className="border-b border-line px-5 py-3">
            <h3 className="mb-2 text-[13px] text-fg-tertiary">Waiting for you</h3>
            <ul className="flex flex-wrap gap-2">
              {waiting.map(({ n, label, to, icon: Icon }) => (
                <li key={to}>
                  <Link
                    to={to}
                    data-row
                    onClick={onClose}
                    className="flex h-9 items-center gap-1.5 rounded-full bg-mint px-3 text-[13px] text-fg-accent transition-colors hover:bg-surface-muted"
                  >
                    <Icon className="size-4" aria-hidden />
                    <span>
                      <strong>{count(n)}</strong> {label}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        )}
        <NotificationList
          state={state}
          compact
          onOpen={onClose}
          empty={<p className="px-5 py-10 text-center text-fg-secondary">You are up to date.</p>}
        />
      </div>
      <Link
        to="/notifications"
        data-row
        onClick={onClose}
        className="flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-b-lg border-t border-line font-medium text-link transition-colors hover:bg-surface-muted"
      >
        See all notifications
        <RightOutlined className="size-3.5" aria-hidden />
      </Link>
    </>
  )
}

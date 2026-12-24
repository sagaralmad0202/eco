import { isToday } from '../../lib/format'
import { Empty, LoadError, Skeleton } from '../ui'
import { NotificationItem } from './NotificationItem'

/** A page of notifications, or what to say while there is nothing to show. */
export function NotificationList({ state, empty, compact, oldestFirst, onOpen }) {
  if (state.error) return <LoadError error={state.error} onRetry={state.reload} />
  if (!state.data) {
    return (
      <div role="status" className={compact ? 'px-3 py-2' : 'px-4 py-3 sm:px-5'}>
        <span className="sr-only">Loading</span>
        {[0, 1, 2, 3].map((n) => (
          <div key={n} className="flex gap-3 py-2.5">
            <Skeleton className="size-9 rounded-full" />
            <div className="flex-1 space-y-2 py-1">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-4/5" />
            </div>
          </div>
        ))}
      </div>
    )
  }
  if (!state.data.items.length) return empty ?? <Empty title="No notifications" />
  const groups = [
    ['Today', state.data.items.filter((item) => isToday(item.createdAt))],
    ['Earlier', state.data.items.filter((item) => !isToday(item.createdAt))],
  ].filter(([, items]) => items.length)
  if (oldestFirst) groups.reverse()
  return (
    <div
      aria-busy={state.loading}
      className={`transition-opacity ${state.loading ? 'opacity-60' : ''} ${compact ? 'p-2' : 'p-2 sm:p-3'}`}
    >
      {groups.map(([name, items]) => (
        <section key={name} aria-label={name}>
          <h3 className="px-3 pt-2 pb-1.5 text-[13px] font-medium text-fg-tertiary">{name}</h3>
          <ul className="space-y-1">
            {items.map((item) => (
              <NotificationItem key={item.id} item={item} compact={compact} onOpen={onOpen} />
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

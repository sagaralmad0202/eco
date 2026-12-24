import { CheckOutlined, ClearOutlined, SettingOutlined } from '@ant-design/icons'
import { useState } from 'react'
import { count } from '../../lib/format'
import { APP, clearAll, LIST, markAllRead, useUnread } from '../../lib/notifications'
import { notify } from '../../lib/notify'
import { useApi } from '../../lib/useApi'
import { useFilters } from '../../lib/useFilters'
import { Button, ConfirmDialog, Empty, FilterTabs, PageHeader, Pager } from '../ui'
import { NotificationList } from './NotificationList'
import { TYPES } from './types'

/** Every notification, with filters, a page at a time. */
export function NotificationCenter() {
  const [filters, setFilters] = useFilters()
  const state = useApi(LIST, { ...filters, ...APP })
  const unread = useUnread()
  const [clearing, setClearing] = useState(false)
  const [busy, setBusy] = useState(false)
  const pagination = state.data?.pagination
  const filtered = Boolean(filters.status || filters.type)

  const clear = async () => {
    setBusy(true)
    if (await clearAll()) notify.success('Notifications cleared')
    setBusy(false)
    setClearing(false)
  }

  return (
    <>
      <PageHeader
        title="Notifications"
        actions={
          <>
            <Button icon={SettingOutlined} to="/account#notifications">
              Settings
            </Button>
            <Button icon={CheckOutlined} disabled={!unread} onClick={markAllRead}>
              Mark all as read
            </Button>
            <Button
              icon={ClearOutlined}
              variant="danger"
              disabled={!pagination || (!pagination.total && !filtered)}
              onClick={() => setClearing(true)}
            >
              Clear all
            </Button>
          </>
        }
      />
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-line p-4 sm:p-5">
          <FilterTabs
            label="Read or unread"
            value={filters.status ?? ''}
            onChange={(status) => setFilters({ status })}
            tabs={[
              { id: '', label: 'All' },
              { id: 'unread', label: 'Unread', count: unread || null },
              { id: 'read', label: 'Read' },
            ]}
          />
          <div className="flex w-full gap-3 sm:ml-auto sm:w-auto">
            <select
              aria-label="Kind of notification"
              className="field sm:w-44"
              value={filters.type ?? ''}
              onChange={(event) => setFilters({ type: event.target.value })}
            >
              <option value="">Every kind</option>
              {Object.entries(TYPES).map(([id, [name]]) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
            <select
              aria-label="Sort notifications"
              className="field sm:w-36"
              value={filters.sort ?? ''}
              onChange={(event) => setFilters({ sort: event.target.value })}
            >
              <option value="">Newest first</option>
              <option value="oldest">Oldest first</option>
            </select>
          </div>
        </div>
        <NotificationList
          state={state}
          oldestFirst={filters.sort === 'oldest'}
          empty={
            filtered || pagination?.total ? (
              <Empty title="Nothing here">
                <Button className="mt-3" onClick={() => setFilters({ status: '', type: '' })}>
                  Show all
                </Button>
              </Empty>
            ) : (
              <Empty title="No notifications yet">New orders, refunds, messages and low stock will be here.</Empty>
            )
          }
        />
        {pagination?.total > 0 && !state.error && (
          <div className="border-t border-line">
            <Pager pagination={pagination} noun="notifications" onPage={(page) => setFilters({ page })} />
          </div>
        )}
      </section>
      {clearing && (
        <ConfirmDialog
          danger
          title="Clear all notifications?"
          confirm={busy ? 'Clearing…' : 'Clear all'}
          busy={busy}
          onConfirm={clear}
          onClose={() => setClearing(false)}
        >
          They are deleted for you{unread ? `, including ${count(unread)} you have not read` : ''}. This cannot be undone.
          Orders and messages stay as they are.
        </ConfirmDialog>
      )}
    </>
  )
}

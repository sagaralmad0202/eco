import { DeleteOutlined, EyeOutlined } from '@ant-design/icons'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { notify } from '../lib/notify'
import { ConfirmDelete } from '../components/ConfirmDelete'
import { DataList, SearchBox } from '../components/ListPage'
import { Badge, Button, Dialog, Empty, FilterTabs, IconButton, PageHeader } from '../components/ui'
import api from '../lib/api'
import { dateTime } from '../lib/format'
import { useApi } from '../lib/useApi'
import { useFilters } from '../lib/useFilters'

const STATUS = {
  NEW: ['New', 'warning'],
  READ: ['Read', 'info'],
  RESOLVED: ['Done', 'success'],
}
const Status = ({ status }) => <Badge tone={STATUS[status][1]}>{STATUS[status][0]}</Badge>

const COLUMNS = [
  {
    header: 'From',
    cell: (m) => (
      <>
        <p className={m.status === 'NEW' ? 'font-semibold' : 'font-medium'}>{m.fullName}</p>
        <p className="text-xs break-all text-fg-tertiary">{m.email}</p>
      </>
    ),
  },
  {
    header: 'Message',
    className: 'max-w-lg',
    cell: (m) => <p className="line-clamp-2 break-words text-fg-secondary">{m.message}</p>,
  },
  {
    header: 'Sent',
    className: 'whitespace-nowrap',
    cell: (m) => dateTime(m.createdAt),
  },
  {
    header: 'Status',
    cell: (m) => <Status status={m.status} />,
  },
]

export default function Messages() {
  const [filters, setFilters] = useFilters()
  const state = useApi('/admin/messages', filters)
  const [open, setOpen] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [busy, setBusy] = useState(false)
  const counts = state.data?.counts

  const mark = async (message, status) => {
    setBusy(true)
    try {
      const saved = await api.patch(`/admin/messages/${message.id}`, {
        status,
      })
      setOpen((current) => (current?.id === saved.id ? saved : current))
      if (status === 'RESOLVED') notify.success('Message marked as done')
      state.reload()
    } catch (error) {
      notify.error('Could not update the message', error.message)
    }
    setBusy(false)
  }
  const show = (message) => {
    setOpen(message)
    if (message.status === 'NEW') mark(message, 'READ')
  }
  const done = open?.status === 'RESOLVED'

  return (
    <>
      <PageHeader title="Messages">
        <p className="mt-1 text-[13px] text-fg-secondary">Sent from the contact page of the shop and the app.</p>
      </PageHeader>
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 p-4 sm:p-5">
          <FilterTabs
            label="Message status"
            value={filters.status ?? ''}
            onChange={(status) => setFilters({ status })}
            tabs={[
              {
                id: '',
                label: 'All',
                count: counts && Object.values(counts).reduce((a, b) => a + b, 0),
              },
              ...Object.entries(STATUS).map(([id, [label]]) => ({
                id,
                label,
                count: counts && (counts[id] ?? 0),
              })),
            ]}
          />
          <SearchBox label="Search messages" value={filters.q} onChange={(q) => setFilters({ q })} />
        </div>
        <DataList
          state={state}
          label="Messages"
          noun="messages"
          columns={COLUMNS}
          onPage={(page) => setFilters({ page })}
          empty={
            !filters.q && !filters.status && <Empty title="No messages yet">What customers write to you will be here.</Empty>
          }
          actions={(m) => (
            <>
              <IconButton icon={EyeOutlined} label={`Read the message from ${m.fullName}`} onClick={() => show(m)} />
              <IconButton
                danger
                icon={DeleteOutlined}
                label={`Delete the message from ${m.fullName}`}
                onClick={() => setDeleting(m)}
              />
            </>
          )}
        />
      </section>
      {deleting && (
        <ConfirmDelete
          title="Delete this message?"
          confirm="Delete message"
          done="Message deleted"
          path={`/admin/messages/${deleting.id}`}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            setDeleting(null)
            state.reload()
          }}
        >
          The message from {deleting.fullName} is removed for good. This cannot be undone.
        </ConfirmDelete>
      )}
      {open && (
        <Dialog wide title={open.fullName} onClose={() => setOpen(null)}>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-fg-secondary">
            <span className="break-all">{open.email}</span>
            <span>{dateTime(open.createdAt)}</span>
            <Status status={open.status} />
          </div>
          <p className="mt-5 text-base/6 break-words whitespace-pre-line">{open.message}</p>
          <div className="mt-7 flex flex-wrap items-center justify-end gap-2">
            {open.userId && (
              <Link
                to={`/customers/${open.userId}`}
                className="mr-auto text-[13px] font-medium text-fg-secondary hover:underline"
              >
                Open customer
              </Link>
            )}
            <Button busy={busy} onClick={() => mark(open, done ? 'READ' : 'RESOLVED')}>
              {done ? 'Open it again' : 'Mark as done'}
            </Button>
            <a
              href={`mailto:${encodeURIComponent(open.email)}?subject=${encodeURIComponent('Your message to eco')}`}
              className="inline-flex h-10 items-center rounded-md bg-action px-4 font-medium text-on-action transition hover:bg-action-pressed active:scale-[.965]"
            >
              Reply by email
            </a>
          </div>
        </Dialog>
      )}
    </>
  )
}

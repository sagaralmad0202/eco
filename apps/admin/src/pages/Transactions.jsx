import { CreditCardOutlined } from '@ant-design/icons'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CountUp } from '../components/CountUp'
import { DataList, ExportButton, SearchBox } from '../components/ListPage'
import { Badge, Card, Dialog, FilterTabs, LoadError, PageHeader, Skeleton, StatCard } from '../components/ui'
import { count, dateTime, money, moneyRounded, plural, today } from '../lib/format'
import { ORDER_STATUS, PAYMENT_METHOD, PAYMENT_STATUS, methodName } from '../lib/orderStatus'
import { useApi } from '../lib/useApi'
import { useFilters } from '../lib/useFilters'

const TABS = [
  ['', 'All'],
  ['PAID', 'Paid'],
  ['PENDING', 'Not paid'],
  ['FAILED', 'Failed'],
  ['REFUNDED', 'Refunded'],
  ['CHECK', 'Refund to check'],
]

const EXPORT = [
  ['Payment ID', (p) => p.providerPaymentId],
  ['Razorpay order', (p) => p.providerOrderId],
  ['Started', (p) => dateTime(p.createdAt)],
  ['Status', (p) => PAYMENT_STATUS[p.status].label],
  ['Paid with', (p) => (p.method ? methodName(p.method) : '')],
  ['Amount', (p) => Number(p.amount)],
  ['Razorpay fee', (p) => (p.fee ? Number(p.fee) : '')],
  ['Order', (p) => p.order.orderNumber],
  ['Order status', (p) => ORDER_STATUS[p.order.status].label],
  ['Customer', (p) => p.order.shippingName],
  ['Email', (p) => p.order.user?.email],
]

const Status = ({ payment }) => (
  <span className="inline-flex flex-wrap gap-1.5 justify-center max-md:justify-end">
    <Badge tone={PAYMENT_STATUS[payment.status].tone}>{PAYMENT_STATUS[payment.status].label}</Badge>
    {payment.refundToCheck && <Badge tone="warning">Check refund</Badge>}
  </span>
)

const COLUMNS = [
  {
    header: 'Transaction',
    cell: (p) => (
      <>
        <p className="font-medium break-all">{p.providerPaymentId ?? 'No payment yet'}</p>
        <Link to={`/orders/${p.order.id}`} className="text-xs break-all text-fg-tertiary hover:underline">
          Order {p.order.orderNumber}
        </Link>
      </>
    ),
  },
  { header: 'Customer', cell: (p) => p.order.shippingName },
  {
    header: 'Amount',
    cell: (p) => <span className="font-semibold whitespace-nowrap">{money(p.amount)}</span>,
  },
  { header: 'Paid with', cell: (p) => (p.method ? methodName(p.method) : '–') },
  {
    header: 'Started',
    className: 'whitespace-nowrap',
    cell: (p) => dateTime(p.createdAt),
  },
  { header: 'Status', cell: (p) => <Status payment={p} /> },
]

const Row = ({ label, children }) => (
  <div className="flex justify-between gap-4">
    <dt className="shrink-0 text-fg-secondary">{label}</dt>
    <dd className="min-w-0 text-right break-words">{children}</dd>
  </div>
)

function TransactionDialog({ id, onClose }) {
  const { data: p, error, reload } = useApi(`/admin/payments/${id}`)
  return (
    <Dialog title="Transaction" onClose={onClose}>
      {error && <LoadError error={error} onRetry={reload} />}
      {!p && !error && <Skeleton className="h-60" />}
      {p && (
        <div className="animate-fade">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-3xl font-semibold tracking-tight">{money(p.amount)}</p>
            <Status payment={p} />
          </div>
          {p.refundToCheck && (
            <p role="note" className="mt-4 rounded-input bg-warning-surface px-4 py-3 text-warning">
              This order is {ORDER_STATUS[p.order.status].label.toLowerCase()}, but the money was taken and no refund is
              recorded here. Check it in Razorpay.
            </p>
          )}
          {p.failure && <p className="mt-4 rounded-input bg-danger-surface px-4 py-3 text-danger">{p.failure}</p>}
          <dl className="mt-5 space-y-2.5">
            <Row label="Order">
              <Link to={`/orders/${p.order.id}`} className="font-medium underline-offset-2 hover:underline">
                {p.order.orderNumber}
              </Link>
            </Row>
            <Row label="Customer">{p.order.shippingName}</Row>
            {p.method && (
              <Row label="Paid with">{[methodName(p.method), p.bank ?? p.wallet].filter(Boolean).join(', ')}</Row>
            )}
            {p.fee && <Row label="Razorpay fee">{money(p.fee)}</Row>}
            <Row label="Started">{dateTime(p.createdAt)}</Row>
            {p.providerPaymentId && <Row label="Payment ID">{p.providerPaymentId}</Row>}
            {p.providerOrderId && <Row label="Razorpay order">{p.providerOrderId}</Row>}
          </dl>
          {p.events.length > 0 && (
            <>
              <h3 className="mt-6 mb-2 font-semibold">Messages from Razorpay</h3>
              <ul className="space-y-2">
                {p.events.map((e) => (
                  <li key={e.id} className="flex justify-between gap-4 text-[13px]">
                    <span className="break-all">
                      {e.eventType}
                      {e.lastError && <span className="block text-danger">{e.lastError}</span>}
                    </span>
                    <span className="shrink-0 text-fg-secondary">{dateTime(e.receivedAt)}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <p className="mt-6 border-t border-line pt-4 text-[13px] text-fg-secondary">
            Refunds are made in Razorpay, not here.
          </p>
        </div>
      )}
    </Dialog>
  )
}

export default function Transactions() {
  const [filters, setFilters] = useFilters()
  const state = useApi('/admin/payments', filters)
  const [open, setOpen] = useState(null)
  const summary = state.data?.summary
  const none = { count: 0, amount: 0 }
  const part = (id) => summary?.[id] ?? none
  const statuses = Object.keys(PAYMENT_STATUS)
  const countOf = (id) => summary && (id ? part(id).count : statuses.reduce((n, s) => n + part(s).count, 0))
  const tiles = [
    ['Received', 'PAID'],
    ['Not paid', 'PENDING'],
    ['Failed', 'FAILED'],
    ['Refunds to check', 'CHECK'],
  ]

  return (
    <>
      <PageHeader
        title="Transactions"
        actions={<ExportButton path="/admin/payments" params={filters} name="transactions" columns={EXPORT} />}
      />
      <div className="mb-5 grid gap-5 xl:grid-cols-2">
        <div className="stagger grid grid-cols-2 gap-3 sm:gap-5">
          {tiles.map(([label, id]) => (
            <StatCard
              key={id}
              title={label}
              value={summary ? <CountUp value={Number(part(id).amount)} format={moneyRounded} /> : '–'}
              note={summary ? plural(part(id).count, 'transaction') : 'Loading'}
            />
          ))}
        </div>
        <Card title="Payment method">
          <div className="grid items-center gap-5 sm:grid-cols-[minmax(0,1.2fr)_1fr]">
            <div className="flex aspect-[1.7] max-h-56 flex-col justify-between rounded-xl bg-linear-to-br from-[#4ea674] to-[#023337] p-5 text-white">
              <div className="flex items-start justify-between">
                <span className="text-xl font-bold">Razorpay</span>
                <CreditCardOutlined className="size-7" aria-hidden />
              </div>
              <div>
                <p className="text-[13px]">Received</p>
                <p className="text-2xl/8 font-bold tabular-nums">{summary ? money(part('PAID').amount) : '–'}</p>
              </div>
            </div>
            <dl className="space-y-3">
              <Row label="Paid">{summary ? plural(part('PAID').count, 'transaction') : '–'}</Row>
              <Row label="All attempts">{summary ? count(countOf('')) : '–'}</Row>
              <Row label="Methods">UPI, card, net banking, wallet</Row>
            </dl>
          </div>
          <p className="mt-4 text-[13px] text-fg-secondary">Every payment goes through Razorpay. Refunds are made there.</p>
        </Card>
      </div>
      <section className="card overflow-hidden">
        <div className="space-y-3 p-4 sm:p-5">
          <FilterTabs
            label="Payment status"
            value={filters.status ?? ''}
            onChange={(status) => setFilters({ status })}
            tabs={TABS.map(([id, label]) => ({
              id,
              label,
              count: countOf(id),
            }))}
          />
          <div className="flex flex-wrap items-center gap-2">
            <SearchBox label="Search transactions" value={filters.q} onChange={(q) => setFilters({ q })} />
            {[
              ['From', 'from', { max: filters.to ?? today() }],
              ['To', 'to', { min: filters.from, max: today() }],
            ].map(([label, name, limits]) => (
              <label key={name} className="flex w-full items-center gap-2 text-[13px] text-fg-secondary sm:w-auto">
                <span className="w-9 sm:w-auto">{label}</span>
                <input
                  type="date"
                  className="field sm:w-38"
                  {...limits}
                  value={filters[name] ?? ''}
                  onChange={(e) => setFilters({ [name]: e.target.value })}
                />
              </label>
            ))}
            <select
              aria-label="Paid with"
              className="field sm:w-40"
              value={filters.method ?? ''}
              onChange={(e) => setFilters({ method: e.target.value })}
            >
              <option value="">Any method</option>
              {Object.entries(PAYMENT_METHOD)
                .filter(([id]) => id !== 'unknown')
                .map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
            </select>
            <select
              aria-label="Sort transactions"
              className="field sm:w-44"
              value={filters.sort ?? 'newest'}
              onChange={(e) => setFilters({ sort: e.target.value })}
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="amount_desc">Highest amount</option>
              <option value="amount_asc">Lowest amount</option>
            </select>
          </div>
        </div>
        <DataList
          state={state}
          label="Transactions"
          noun="transactions"
          columns={COLUMNS}
          onPage={(page) => setFilters({ page })}
          actions={(p) => (
            <button
              type="button"
              aria-label={`View details of the transaction for order ${p.order.orderNumber}`}
              onClick={() => setOpen(p.id)}
              className="h-9 rounded-md px-2 font-medium whitespace-nowrap text-link hover:underline"
            >
              View details
            </button>
          )}
        />
      </section>
      {open && <TransactionDialog id={open} onClose={() => setOpen(null)} />}
    </>
  )
}

import { EyeOutlined, SyncOutlined } from '@ant-design/icons'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { OrderStatus } from '../components/OrderStatus'
import { ChangeStatus } from '../components/ChangeStatus'
import { CountUp } from '../components/CountUp'
import { DataList, ExportButton, SearchBox } from '../components/ListPage'
import { Badge, FilterTabs, IconButton, PageHeader, StatCard, Thumb } from '../components/ui'
import { count, dateTime, deliveryDates, money, today } from '../lib/format'
import { ORDER_STATUS, PAYMENT_STATUS } from '../lib/orderStatus'
import { useApi } from '../lib/useApi'
import { useFilters } from '../lib/useFilters'

const TABS = [
  ['', 'All'],
  ['CONFIRMED', 'To pack'],
  ['PACKED', 'Packed'],
  ['SHIPPED', 'Shipping'],
  ['DELIVERED', 'Completed'],
  ['CANCELLED,RETURNED', 'Cancelled & returned'],
  ['PENDING', 'Not paid'],
]

const CARDS = [
  ['Total orders', '', 'Every order in this list'],
  ['New orders', 'CONFIRMED', 'Paid, still to pack'],
  ['Completed orders', 'DELIVERED', 'With the customer'],
  ['Cancelled orders', 'CANCELLED,RETURNED', 'Cancelled or returned'],
]

const EXPORT = [
  ['Order', (o) => o.orderNumber],
  ['Placed', (o) => dateTime(o.placedAt)],
  ['Status', (o) => ORDER_STATUS[o.status].label],
  ['Expected delivery', (o) => (o.delivery ? deliveryDates(o.delivery) : '')],
  ['Payment', (o) => PAYMENT_STATUS[o.paymentStatus]?.label ?? ''],
  ['Customer', (o) => o.shippingName],
  ['Email', (o) => o.user?.email],
  ['Phone', (o) => o.shippingPhone],
  ['Address', (o) => [o.shippingLine1, o.shippingLine2].filter(Boolean).join(', ')],
  ['City', (o) => o.shippingCity],
  ['State', (o) => o.shippingState],
  ['PIN code', (o) => o.shippingPostalCode],
  ['Items', (o) => o.items.map((i) => `${i.quantity} × ${i.productName} (${i.variantTitle}) ${i.sku}`).join('; ')],
  ['Discount', (o) => Number(o.discount)],
  ['Delivery', (o) => Number(o.shippingFee)],
  ['Tax', (o) => Number(o.tax)],
  ['Total', (o) => Number(o.total)],
]

const COLUMNS = [
  {
    header: 'Order',
    cell: (o) => (
      <div className="flex items-center gap-3">
        <Thumb src={o.items[0]?.imageUrl} />
        <div className="min-w-0">
          <Link to={`/orders/${o.id}`} className="font-medium hover:underline">
            {o.items[0]?.productName ?? 'No items'}
            {o.items.length > 1 && <span className="text-fg-secondary"> + {o.items.length - 1} more</span>}
          </Link>
          <p className="text-xs break-all text-fg-tertiary">{o.orderNumber}</p>
        </div>
      </div>
    ),
  },
  { header: 'Customer', cell: (o) => o.shippingName },
  {
    header: 'Total',
    cell: (o) => <span className="font-semibold whitespace-nowrap">{money(o.total)}</span>,
  },
  {
    header: 'Placed',
    className: 'whitespace-nowrap',
    cell: (o) => dateTime(o.placedAt),
  },
  {
    header: 'Payment',
    cell: (o) => {
      const status = PAYMENT_STATUS[o.paymentStatus ?? 'PENDING']
      return <Badge tone={status.tone}>{status.label}</Badge>
    },
  },
  {
    header: 'Status',
    cell: (o) => (
      <>
        <OrderStatus status={o.status} />
        {o.delivery && (
          <p className={`mt-1 text-xs whitespace-nowrap ${o.delivery.late ? 'text-warning' : 'text-fg-tertiary'}`}>
            {o.delivery.late ? 'Late, was due' : 'Due'} {deliveryDates(o.delivery)}
          </p>
        )}
      </>
    ),
  },
]

export default function Orders() {
  const [filters, setFilters] = useFilters()
  const state = useApi('/admin/orders', filters)
  const [changing, setChanging] = useState(null)
  const counts = state.data?.counts
  const countOf = (statuses) =>
    counts && (statuses ? statuses.split(',') : Object.keys(counts)).reduce((n, s) => n + (counts[s] ?? 0), 0)

  return (
    <>
      <PageHeader
        title="Orders"
        heading="Order list"
        actions={<ExportButton path="/admin/orders" params={filters} name="orders" columns={EXPORT} />}
      />
      <div className="stagger mb-5 grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">
        {CARDS.map(([title, statuses, note]) => (
          <StatCard
            key={title}
            title={title}
            value={counts ? <CountUp value={countOf(statuses)} format={count} /> : '–'}
            change={
              statuses && countOf('') > 0 ? (
                <span className="text-sm text-fg-tertiary">{Math.round((countOf(statuses) / countOf('')) * 100)}%</span>
              ) : null
            }
            note={note}
          />
        ))}
      </div>
      <section className="card overflow-hidden">
        <div className="space-y-3 p-4 sm:p-5">
          <FilterTabs
            label="Order status"
            value={filters.status ?? ''}
            onChange={(status) => setFilters({ status })}
            tabs={TABS.map(([id, label]) => ({
              id,
              label,
              count: countOf(id),
            }))}
          />
          <div className="flex flex-wrap items-center gap-2">
            <SearchBox label="Search orders" value={filters.q} onChange={(q) => setFilters({ q })} />
            <label className="flex w-full items-center gap-2 text-[13px] text-fg-secondary sm:w-auto">
              <span className="w-9 sm:w-auto">From</span>
              <input
                type="date"
                className="field sm:w-38"
                max={filters.to ?? today()}
                value={filters.from ?? ''}
                onChange={(e) => setFilters({ from: e.target.value })}
              />
            </label>
            <label className="flex w-full items-center gap-2 text-[13px] text-fg-secondary sm:w-auto">
              <span className="w-9 sm:w-auto">To</span>
              <input
                type="date"
                className="field sm:w-38"
                min={filters.from}
                max={today()}
                value={filters.to ?? ''}
                onChange={(e) => setFilters({ to: e.target.value })}
              />
            </label>
            <select
              aria-label="Sort orders"
              className="field sm:w-44"
              value={filters.sort ?? 'newest'}
              onChange={(e) => setFilters({ sort: e.target.value })}
            >
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="total_desc">Highest total</option>
              <option value="total_asc">Lowest total</option>
            </select>
          </div>
        </div>
        <DataList
          state={state}
          label="Orders"
          noun="orders"
          columns={COLUMNS}
          onPage={(page) => setFilters({ page })}
          actions={(o) => (
            <>
              {o.nextStatuses.length > 0 && (
                <IconButton
                  icon={SyncOutlined}
                  label={`Change the status of ${o.orderNumber}`}
                  onClick={() => setChanging(o)}
                />
              )}
              <IconButton to={`/orders/${o.id}`} icon={EyeOutlined} label={`Open order ${o.orderNumber}`} />
            </>
          )}
        />
      </section>
      {changing && (
        <ChangeStatus
          order={changing}
          onClose={() => setChanging(null)}
          onChanged={() => {
            setChanging(null)
            state.reload()
          }}
        />
      )}
    </>
  )
}

import { CheckCircleFilled, EditOutlined, PlusCircleOutlined, RightOutlined, SearchOutlined } from '@ant-design/icons'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrangeableCards } from '../components/ArrangeableCards'
import { CategoryOptions } from '../components/CategoryOptions'
import { CountUp } from '../components/CountUp'
import { DateRange } from '../components/DateRange'
import { BarList, BusyTimes, MiniBars, SalesChart } from '../components/charts'
import { Table } from '../components/ListPage'
import { OrderStatus } from '../components/OrderStatus'
import {
  Badge,
  Button,
  Card,
  Change,
  Dialog,
  Empty,
  Figures,
  IconButton,
  Loaded,
  PageHeader,
  StatCard,
  TextField,
  Thumb,
} from '../components/ui'
import { addDays, count, dateTime, money, moneyRounded, plural } from '../lib/format'
import { ORDER_STATUS, PAYMENT_STATUS, methodName } from '../lib/orderStatus'
import { dashboardParams } from '../lib/pages'
import { periodLabel, periodOf, periodsBetween } from '../lib/periods'
import { ApiError, OLD_SERVER } from '../lib/api'
import { arrange, readOrder, saveOrder } from '../lib/cardOrder'
import { useApi } from '../lib/useApi'
import { useFilters } from '../lib/useFilters'
import { todoItems } from '../lib/todo'

const TARGET_KEY = 'eco-admin-monthly-target'

function readTarget() {
  try {
    return Number(localStorage.getItem(TARGET_KEY)) || 0
  } catch {
    return 0
  }
}

function SalesTarget({ sales, month }) {
  const [target, setTarget] = useState(readTarget)
  const [editing, setEditing] = useState(false)
  const percent = target ? Math.floor((sales / target) * 100) : 0
  const save = (event) => {
    event.preventDefault()
    const next = Number(new FormData(event.currentTarget).get('target'))
    try {
      localStorage.setItem(TARGET_KEY, next)
    } catch {
      // Private window: the target lasts until the tab closes.
    }
    setTarget(next)
    setEditing(false)
  }
  return (
    <Card
      title={`Sales target, ${month}`}
      action={target > 0 && <IconButton icon={EditOutlined} label="Change the target" onClick={() => setEditing(true)} />}
    >
      {target ? (
        <>
          <p className="flex flex-wrap items-baseline justify-between gap-2">
            <span>
              <span className="text-2xl font-semibold">{moneyRounded(sales)}</span>
              <span className="text-fg-secondary"> of {moneyRounded(target)}</span>
            </span>
            <span className="font-semibold">{count(percent)}%</span>
          </p>
          <div
            role="progressbar"
            aria-label="Sales target"
            aria-valuenow={Math.min(percent, 100)}
            aria-valuemin={0}
            aria-valuemax={100}
            className="mt-3 h-3 overflow-hidden rounded-full bg-surface-muted"
          >
            <div
              className="h-full origin-left animate-grow-x rounded-full bg-chart"
              style={{ width: `${Math.min(percent, 100)}%` }}
            />
          </div>
        </>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p>
            <span className="text-2xl font-semibold">{moneyRounded(sales)}</span>
            <span className="text-fg-secondary"> sold this month</span>
          </p>
          <Button onClick={() => setEditing(true)}>Set a target</Button>
        </div>
      )}
      {editing && (
        <Dialog title="Monthly sales target" onClose={() => setEditing(false)}>
          <form onSubmit={save}>
            <TextField
              label="Target in rupees"
              name="target"
              type="number"
              min="1"
              step="1"
              required
              defaultValue={target || ''}
              hint="Saved in this browser only."
              autoFocus
            />
            <div className="mt-6 flex justify-end gap-2">
              <Button onClick={() => setEditing(false)}>Go back</Button>
              <Button type="submit" variant="primary">
                Save target
              </Button>
            </div>
          </form>
        </Dialog>
      )}
    </Card>
  )
}

/** Only what waits for somebody; nothing waiting is said once. */
function Todo({ todo }) {
  const items = todoItems(todo)
  if (!items.length) {
    return (
      <p className="card flex items-center gap-3 px-5 py-4">
        <CheckCircleFilled className="size-5 text-success" aria-hidden /> Nothing is waiting for you.
      </p>
    )
  }
  return (
    <ul aria-label="Waiting for you" className="card flex overflow-x-auto py-1.5 max-sm:flex-col sm:divide-x sm:divide-line">
      {items.map(({ n, label, to, icon: Icon }) => (
        <li key={to} className="flex-1 px-1.5">
          <Link
            to={to}
            className="group flex h-full items-center gap-2.5 rounded-md px-3 py-2.5 whitespace-nowrap transition-colors hover:bg-surface-muted"
          >
            <Icon className="size-5 shrink-0 text-warning" aria-hidden />
            <span>
              <strong className="font-semibold">{count(n)}</strong> {label}
            </span>
            <RightOutlined
              className="ml-auto size-4 text-fg-tertiary transition-transform group-hover:translate-x-0.5"
              aria-hidden
            />
          </Link>
        </li>
      ))}
    </ul>
  )
}

const SeeAll = ({ to, children = 'See all' }) => (
  <Link to={to} className="shrink-0 text-[13px] font-medium text-link hover:underline">
    {children}
  </Link>
)

const TRANSACTIONS = [
  {
    header: 'Customer',
    cell: (p) => (
      <Link to={`/orders/${p.orderId}`} className="font-medium hover:underline">
        {p.shippingName}
      </Link>
    ),
  },
  { header: 'Order date', className: 'whitespace-nowrap', cell: (p) => dateTime(p.createdAt) },
  {
    header: 'Status',
    cell: (p) =>
      p.refundToCheck ? (
        <Badge tone="warning">Check refund</Badge>
      ) : (
        <Badge tone={PAYMENT_STATUS[p.status].tone}>{PAYMENT_STATUS[p.status].label}</Badge>
      ),
  },
  { header: 'Amount', cell: (p) => <span className="font-medium">{money(p.amount)}</span> },
]

const BEST_SELLERS = [
  {
    header: 'Product',
    cell: (p) => (
      <div className="flex items-center gap-3">
        <Thumb src={p.image} />
        <Link to={`/products/${p.id}`} className="font-medium hover:underline">
          {p.name}
        </Link>
      </div>
    ),
  },
  { header: 'Sold', cell: (p) => count(p.units) },
  {
    header: 'Status',
    cell: (p) => <Badge tone={p.stock > 0 ? 'success' : 'danger'}>{p.stock > 0 ? 'In stock' : 'Out of stock'}</Badge>,
  },
  { header: 'Price', cell: (p) => <span className="font-medium">{p.priceFrom ? money(p.priceFrom) : '–'}</span> },
]

const RECENT = [
  {
    header: 'Order',
    cell: (o) => (
      <div className="flex items-center gap-3">
        <Thumb src={o.image} />
        <Link to={`/orders/${o.id}`} className="font-medium hover:underline">
          {o.firstItem ?? 'No items'}
          {o.itemCount > 1 && ` + ${o.itemCount - 1} more`}
        </Link>
      </div>
    ),
  },
  { header: 'Customer', cell: (o) => o.shippingName },
  { header: 'Placed', className: 'whitespace-nowrap', cell: (o) => dateTime(o.placedAt) },
  { header: 'Total', cell: (o) => <span className="font-medium">{money(o.total)}</span> },
  { header: 'Status', cell: (o) => <OrderStatus status={o.status} /> },
]

/** A card with a table to its edges and a "Details" button under it. */
const TableCard = ({ title, to, empty, items, columns }) => (
  <Card title={title} padded={false}>
    <div className="mt-4">
      {items.length ? <Table items={items} columns={columns} label={title} /> : <Empty title={empty} />}
    </div>
    <div className="flex justify-end px-4 py-4 sm:px-5">
      <Button variant="pill" to={to}>
        Details
      </Button>
    </div>
  </Card>
)

function TopProducts({ products }) {
  const navigate = useNavigate()
  return (
    <Card title="Top products" action={<SeeAll to="/products">All products</SeeAll>}>
      <form
        role="search"
        className="relative mb-2"
        onSubmit={(event) => {
          event.preventDefault()
          const q = new FormData(event.currentTarget).get('q').trim()
          if (q) navigate(`/products?q=${encodeURIComponent(q)}`)
        }}
      >
        <SearchOutlined className="absolute top-1/2 left-3 size-4.5 -translate-y-1/2 text-fg-tertiary" aria-hidden />
        <input
          name="q"
          type="search"
          maxLength={100}
          aria-label="Find a product"
          placeholder="Find a product"
          className="field pl-9"
        />
      </form>
      {products.length ? (
        <ul className="divide-y divide-line">
          {products.map((p) => (
            <li key={p.id} className="flex items-center gap-3 py-3">
              <Thumb src={p.image} className="size-12" />
              <span className="min-w-0 flex-1">
                <Link to={`/products/${p.id}`} className="block truncate font-medium hover:underline">
                  {p.name}
                </Link>
                <span className="text-[13px] text-fg-tertiary">{count(p.units)} sold</span>
              </span>
              <span className="font-medium tabular-nums">{moneyRounded(p.revenue)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <NoSales />
      )}
    </Card>
  )
}

/** A way in to a new product, the departments, and the sizes that need new stock. */
function AddAndRestock({ lowStock }) {
  const categories = useApi('/admin/categories')
  const departments = (categories.data?.items ?? []).filter((c) => !c.depth && c.products > 0).slice(0, 3)
  return (
    <Card
      title="Add new product"
      action={
        <Link to="/products/new" className="flex items-center gap-1.5 font-medium text-link hover:underline">
          <PlusCircleOutlined className="size-4.5" aria-hidden /> Add new
        </Link>
      }
    >
      {departments.length > 0 && (
        <>
          <h3 className="mb-2 text-[13px] text-fg-tertiary">Categories</h3>
          <ul className="space-y-2">
            {departments.map((c) => (
              <li key={c.id}>
                <Link
                  to={`/products?category=${c.slug}`}
                  className="flex items-center gap-3 rounded-lg p-2 shadow-card transition-colors hover:bg-surface-muted"
                >
                  <Thumb src={c.image} />
                  <span className="min-w-0 flex-1 truncate font-medium">{c.name}</span>
                  <RightOutlined className="size-3.5 text-fg-tertiary" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <h3 className="mt-5 mb-1 text-[13px] text-fg-tertiary">Running out</h3>
      {lowStock.length ? (
        <ul className="divide-y divide-line">
          {lowStock.slice(0, 4).map((v) => (
            <li key={v.id} className="flex items-center gap-3 py-2.5">
              <Thumb src={v.image} />
              <span className="min-w-0 flex-1">
                <Link to={`/products/${v.productId}`} className="block truncate font-medium hover:underline">
                  {v.name}
                </Link>
                <span className="block truncate text-[13px] text-fg-tertiary">
                  {v.title} · {v.stock > 0 ? `${count(v.stock)} left` : 'sold out'}
                </span>
              </span>
              <Button
                variant="primary"
                icon={PlusCircleOutlined}
                to={`/stock?q=${encodeURIComponent(v.sku)}`}
                aria-label={`Add stock of ${v.name}, ${v.title}`}
                className="h-8 rounded-full! px-3 text-[13px]"
              >
                Add
              </Button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="py-4 text-fg-secondary">Every size has enough stock.</p>
      )}
      <div className="mt-2 text-center">
        <SeeAll to="/stock">See stock</SeeAll>
      </div>
    </Card>
  )
}

const NoSales = () => <p className="py-8 text-center text-fg-secondary">No sales in this period.</p>

/** Previous days and their number, the way the cards say it. */
const Before = ({ days, children }) => (
  <>
    Previous {days === 1 ? 'day' : `${count(days)} days`} <span className="font-medium text-link">({children})</span>
  </>
)

function Overview({ data, saved, onSaved, arranging }) {
  const [metric, setMetric] = useState('revenue')
  const { kpis, unit, todo, buyers, statuses } = data
  const now = new Map(data.series.map((s) => [s.period, s]))
  const then = new Map(data.beforeSeries.map((s) => [s.period, s]))
  const periods = periodsBetween(data.from, data.to, unit)
  const periodsBefore = periodsBetween(data.beforeFrom, addDays(data.from, -1), unit)
  const read = (series, period, key) => {
    const row = series.get(period)
    if (key === 'average') return row?.orders ? Number(row.revenue) / row.orders : 0
    return Number(row?.[key] ?? 0)
  }
  const isMoney = metric === 'revenue' || metric === 'average'
  const points = periods.map((period, i) => ({
    label: periodLabel(period),
    longLabel: periodLabel(period, true),
    value: read(now, period, metric),
    orders: isMoney ? read(now, period, 'orders') : undefined,
    before: read(then, periodsBefore[i], metric),
    beforeLabel: periodsBefore[i] && periodLabel(periodsBefore[i], true),
  }))
  const days = Math.round((Date.parse(data.to) - Date.parse(data.from)) / 86_400_000) + 1
  const span = days === 1 ? periodLabel(data.to, true) : `${data.to === data.today ? 'Last ' : ''}${count(days)} days`
  const month = periodLabel(data.today.slice(0, 7))
  const first = buyers.buyers - buyers.returning
  const placed = (...ids) => ids.reduce((n, id) => n + (statuses[id] ?? 0), 0)
  const figures = [
    { id: 'revenue', label: 'Sales', text: moneyRounded(kpis.revenue.value) },
    { id: 'orders', label: 'Paid orders', text: count(kpis.orders.value) },
    { id: 'average', label: 'Average order', text: moneyRounded(kpis.average.value) },
    { id: 'buyers', label: 'Customers who bought', text: count(buyers.buyers) },
  ]

  const cards = [
    {
      id: 'sales',
      name: 'Total sales',
      size: 'small',
      content: (
        <StatCard
          title="Total sales"
          period={span}
          value={<CountUp value={Number(kpis.revenue.value)} format={moneyRounded} />}
          change={<Change {...kpis.revenue} />}
          note={<Before days={days}>{moneyRounded(kpis.revenue.before)}</Before>}
          action={
            <Button variant="pill" to="/reports" aria-label="Details of the sales">
              Details
            </Button>
          }
        />
      ),
    },
    {
      id: 'orders',
      name: 'Total orders',
      size: 'small',
      content: (
        <StatCard
          title="Total orders"
          period={span}
          value={<CountUp value={Number(kpis.orders.value)} format={count} />}
          change={<Change {...kpis.orders} />}
          note={<Before days={days}>{count(kpis.orders.before)}</Before>}
          action={
            <Button variant="pill" to="/orders" aria-label="Details of the orders">
              Details
            </Button>
          }
        />
      ),
    },
    {
      id: 'open',
      name: 'Pending and cancelled',
      size: 'small',
      content: (
        <section className="card flex min-w-0 flex-col p-4 sm:p-5">
          <h2 className="text-base/6 font-semibold">Pending &amp; cancelled</h2>
          <p className="text-[13px] text-fg-tertiary">{span}</p>
          <dl className="mt-3 grid grid-cols-2 divide-x divide-line">
            <div>
              <dt className="text-[13px] text-fg-secondary">To pack or ship</dt>
              <dd className="text-2xl/9 font-semibold tabular-nums">
                <CountUp value={placed('CONFIRMED', 'PACKED')} format={count} />
              </dd>
            </div>
            <div className="pl-4">
              <dt className="text-[13px] text-fg-secondary">Cancelled</dt>
              <dd className="text-2xl/9 font-semibold text-danger tabular-nums">
                <CountUp value={placed('CANCELLED', 'RETURNED')} format={count} />
              </dd>
            </div>
          </dl>
          <div className="mt-auto flex justify-end pt-3">
            <Button variant="pill" to="/orders?status=CONFIRMED" aria-label="Details of the orders to pack">
              Details
            </Button>
          </div>
        </section>
      ),
    },
    {
      id: 'chart',
      name: 'Report',
      size: 'wide',
      content: (
        <SalesChart
          key={metric}
          title="Report for this period"
          counts={!isMoney}
          points={points}
          name="This period"
          beforeName="Period before"
          figures={<Figures label="Show in the chart" items={figures} value={metric} onChange={setMetric} />}
        />
      ),
    },
    {
      id: 'states',
      name: 'Customers and states',
      size: 'side',
      content: (
        <section className="card flex min-w-0 flex-col p-4 sm:p-5">
          <h2 className="text-[13px] font-medium text-link">Customers who bought</h2>
          <p className="text-[28px]/9 font-semibold tabular-nums">
            <CountUp value={buyers.buyers} format={count} />
          </p>
          <p className="mb-2 text-[13px] text-fg-tertiary">
            {count(first)} for the first time, {count(buyers.returning)} again
          </p>
          <MiniBars
            label={`Customers who bought, per ${unit}`}
            points={periods.map((p) => ({ label: periodLabel(p, true), value: read(now, p, 'buyers') }))}
          />
          {!data.filtered && (
            <p className="mt-3 flex items-center justify-between gap-2">
              <span className="text-fg-secondary">New customers</span>
              <span className="flex items-center gap-2 font-medium">
                <Change {...kpis.customers} /> {count(kpis.customers.value)}
              </span>
            </p>
          )}
          <h2 className="mt-4 mb-3 border-t border-line pt-4 text-base/6 font-semibold">Orders by state</h2>
          {data.states.length ? (
            <BarList
              items={data.states.slice(0, 4).map((s) => ({
                label: s.state,
                value: s.orders,
                text: `${plural(s.orders, 'order')} · ${moneyRounded(s.revenue)}`,
              }))}
            />
          ) : (
            <NoSales />
          )}
          <div className="mt-auto pt-5">
            <Button variant="pill" to="/reports" className="w-full">
              View report
            </Button>
          </div>
        </section>
      ),
    },
    {
      id: 'transactions',
      name: 'Transactions',
      size: 'wide',
      content: (
        <TableCard
          title="Transactions"
          to="/transactions"
          empty="No transactions yet"
          items={data.transactions}
          columns={TRANSACTIONS}
        />
      ),
    },
    { id: 'top', name: 'Top products', size: 'side', content: <TopProducts products={data.topEarners ?? []} /> },
    {
      id: 'products',
      name: 'Best sellers',
      size: 'wide',
      content: (
        <TableCard
          title="Best selling products"
          to="/products"
          empty="No sales in this period"
          items={data.products}
          columns={BEST_SELLERS}
        />
      ),
    },
    { id: 'stock', name: 'Add new product', size: 'side', content: <AddAndRestock lowStock={data.lowStock} /> },
    { id: 'todo', name: 'Waiting for you', size: 'full', content: <Todo todo={todo} /> },
    {
      id: 'target',
      name: 'Sales target',
      size: 'half',
      content: <SalesTarget sales={Number(data.monthRevenue)} month={month} />,
    },
    {
      id: 'statuses',
      name: 'Orders placed',
      size: 'half',
      content: (
        <Card title="Orders placed">
          {Object.keys(statuses).length ? (
            <BarList
              items={Object.entries(ORDER_STATUS)
                .filter(([id]) => statuses[id])
                .map(([id, { label }]) => ({
                  label,
                  value: statuses[id],
                  text: count(statuses[id]),
                }))}
            />
          ) : (
            <p className="py-6 text-center text-fg-secondary">No orders in this period.</p>
          )}
        </Card>
      ),
    },
    {
      id: 'categories',
      name: 'Categories',
      size: 'half',
      content: (
        <Card title="Categories" action={<SeeAll to="/reports">See report</SeeAll>}>
          {data.categories.length ? (
            <BarList
              items={data.categories.slice(0, 6).map((c) => ({
                label: c.category,
                value: Number(c.revenue),
                text: moneyRounded(c.revenue),
              }))}
            />
          ) : (
            <NoSales />
          )}
        </Card>
      ),
    },
    {
      id: 'methods',
      name: 'How customers pay',
      size: 'half',
      content: (
        <Card title="How customers pay" action={<SeeAll to="/transactions" />}>
          {data.methods.length ? (
            <BarList
              items={data.methods.map((m) => ({
                label: methodName(m.method),
                value: Number(m.amount),
                text: `${moneyRounded(m.amount)} · ${plural(m.payments, 'payment')}`,
              }))}
            />
          ) : (
            <p className="py-8 text-center text-fg-secondary">No payments in this period.</p>
          )}
        </Card>
      ),
    },
    {
      id: 'recent',
      name: 'Latest orders',
      size: 'full',
      content: (
        <TableCard title="Latest orders" to="/orders" empty="No orders yet" items={data.recentOrders} columns={RECENT} />
      ),
    },
    {
      id: 'hours',
      name: 'Busiest times',
      size: 'full',
      content: (
        <Card title="Busiest times">
          <BusyTimes hours={data.hours} />
          <p className="mt-2 text-xs text-fg-tertiary">Paid orders, India time. A stronger colour means more orders.</p>
        </Card>
      ),
    },
  ]
  const ids = cards.map((card) => card.id)

  return (
    <ArrangeableCards
      cards={cards}
      order={arrange(saved, ids)}
      arranging={arranging}
      onOrder={(change) => onSaved((current) => (typeof change === 'function' ? change(arrange(current, ids)) : change))}
    />
  )
}

/** Category, state and payment method. Nothing is listed that no order has. */
function Filters({ filters, options, onChange }) {
  const categories = useApi('/admin/categories')
  // A chosen value stays listed, also while the first answer is on its way.
  const withChosen = (values = [], chosen) => (chosen && !values.includes(chosen) ? [...values, chosen] : values)
  const any = filters.category || filters.state || filters.method
  const select = (name, label, all, children) => (
    <select
      aria-label={label}
      className={`field sm:w-52 ${filters[name] ? 'border-action font-medium' : ''}`}
      value={filters[name] ?? ''}
      onChange={(event) => onChange({ [name]: event.target.value })}
    >
      <option value="">{all}</option>
      {children}
    </select>
  )
  return (
    <div role="group" aria-label="Filters" className="mb-4 flex flex-wrap items-center gap-2">
      {select(
        'category',
        'Category',
        'All categories',
        categories.data?.items ? (
          <CategoryOptions items={categories.data.items} valueKey="slug" withParents />
        ) : (
          filters.category && <option value={filters.category}>{filters.category}</option>
        ),
      )}
      {select(
        'state',
        'State',
        'All states',
        withChosen(options?.states, filters.state).map((s) => <option key={s}>{s}</option>),
      )}
      {select(
        'method',
        'Paid with',
        'Any payment method',
        withChosen(options?.methods, filters.method).map((m) => (
          <option key={m} value={m}>
            {methodName(m)}
          </option>
        )),
      )}
      {any && (
        <Button variant="quiet" onClick={() => onChange({ category: '', state: '', method: '' })}>
          Clear filters
        </Button>
      )}
      {filters.category && (
        <p className="basis-full text-[13px] text-fg-secondary">
          Sales count only the items from this category, before discounts, delivery and tax.
        </p>
      )}
    </div>
  )
}

export default function Dashboard() {
  const [filters, setFilters] = useFilters()
  const range = periodOf(filters)
  const [saved, setSaved] = useState(readOrder)
  const [arranging, setArranging] = useState(false)
  useEffect(() => saveOrder(saved), [saved])
  const answer = useApi('/admin/dashboard', dashboardParams(filters))
  // A server from before this dashboard answers with other fields.
  const state = answer.data && !answer.data.options ? { ...answer, data: null, error: new ApiError(OLD_SERVER) } : answer
  return (
    <>
      <PageHeader
        title="Dashboard"
        actions={
          state.data && (
            <>
              {arranging && saved && (
                <Button variant="quiet" onClick={() => setSaved(null)}>
                  Usual order
                </Button>
              )}
              <Button variant={arranging ? 'primary' : 'secondary'} onClick={() => setArranging(!arranging)}>
                {arranging ? 'Done' : 'Arrange cards'}
              </Button>
            </>
          )
        }
      >
        {state.data && (
          <p className="mt-1 text-[13px] text-fg-secondary">
            Compared with {periodLabel(state.data.beforeFrom, true)} to {periodLabel(addDays(state.data.from, -1), true)}
          </p>
        )}
      </PageHeader>
      <DateRange range={range} onChange={setFilters} />
      <Filters filters={filters} options={state.data?.options} onChange={setFilters} />
      <Loaded state={state}>
        {(data) => (
          <div aria-busy={state.loading} className={`transition-opacity ${state.loading ? 'opacity-60' : ''}`}>
            {arranging && (
              <p className="mb-4 rounded-input bg-surface-muted px-4 py-3 text-fg-secondary">
                Drag a card to its new place. On a touch screen, drag the dotted handle. The order is saved in this browser.
              </p>
            )}
            <Overview data={data} saved={saved} onSaved={setSaved} arranging={arranging} />
          </div>
        )}
      </Loaded>
    </>
  )
}

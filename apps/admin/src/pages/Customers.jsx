import { EyeOutlined } from '@ant-design/icons'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { TimeChart } from '../components/charts'
import { CountUp } from '../components/CountUp'
import { DataList, ExportButton, SearchBox } from '../components/ListPage'
import {
  Avatar,
  Badge,
  Blocks,
  Change,
  Figures,
  FilterTabs,
  IconButton,
  PageHeader,
  Skeleton,
  StatCard,
} from '../components/ui'
import { periodLabel } from '../lib/periods'
import { count, date, money } from '../lib/format'
import { useApi } from '../lib/useApi'
import { useFilters } from '../lib/useFilters'

const place = (c) => (c.address ? `${c.address.city}, ${c.address.state}` : '–')

const EXPORT = [
  ['Name', (c) => c.fullName],
  ['Email', (c) => c.email],
  ['Phone', (c) => c.phone],
  ['Orders', (c) => c.orders],
  ['Spent', (c) => Number(c.spent)],
  ['City and state', (c) => (c.address ? place(c) : '')],
  ['Joined', (c) => date(c.createdAt)],
]

const COLUMNS = [
  {
    header: 'Customer',
    picture: true,
    cell: (c) => (
      <div className="flex items-center gap-3">
        <Avatar user={c} />
        <div className="min-w-0">
          <Link to={`/customers/${c.id}`} className="font-medium hover:underline">
            {c.fullName}
          </Link>
          {c.role === 'ADMIN' && <p className="text-xs text-fg-tertiary">Also an admin</p>}
        </div>
      </div>
    ),
  },
  {
    header: 'Contact',
    cell: (c) => (
      <>
        <p className="break-all">{c.email}</p>
        {c.phone && <p className="text-[13px] text-fg-secondary">{c.phone}</p>}
      </>
    ),
  },
  {
    header: 'Spent',
    cell: (c) => <span className="font-semibold">{money(c.spent)}</span>,
  },
  { header: 'Orders', cell: (c) => count(c.orders) },
  { header: 'Address', cell: place },
  {
    header: 'Status',
    cell: (c) => <Badge tone={c.isActive ? 'success' : 'danger'}>{c.isActive ? 'Active' : 'Switched off'}</Badge>,
  },
  {
    header: 'Joined',
    className: 'whitespace-nowrap',
    cell: (c) => date(c.createdAt),
  },
]

const FIGURES = {
  buyers: 'Customers who bought',
  returning: 'Bought again',
  signups: 'New customers',
}

/** The last seven days beside the seven before them. */
function Overview() {
  const { data, error } = useApi('/admin/customers/summary')
  const [metric, setMetric] = useState('buyers')
  const [week, setWeek] = useState('this')
  // The list below still works without these numbers.
  if (error) return null
  if (!data)
    return (
      <div className="mb-5 grid gap-5 xl:grid-cols-3">
        <Blocks
          className="gap-3 sm:grid-cols-3 sm:gap-5 xl:grid-cols-1"
          heights={['h-31 sm:h-41 xl:h-33', 'h-39 sm:h-41', 'h-39 sm:h-41']}
        />
        <Skeleton className="h-140 rounded-card sm:h-109 xl:col-span-2 xl:h-auto" />
      </div>
    )
  const [before, last] = [data.series.slice(0, 7), data.series.slice(7)]
  const shown = week === 'this' ? last : before
  const sum = (days, key) => days.reduce((n, day) => n + day[key], 0)
  const signups = [sum(last, 'signups'), sum(before, 'signups')]
  return (
    <div className="mb-5 grid gap-5 xl:grid-cols-3">
      <div className="stagger grid gap-3 sm:grid-cols-3 sm:gap-5 xl:grid-cols-1">
        <StatCard title="Total customers" period="Since the start" value={<CountUp value={data.total} format={count} />} />
        <StatCard
          title="New customers"
          period="Last 7 days"
          value={<CountUp value={signups[0]} format={count} />}
          change={<Change value={signups[0]} before={signups[1]} />}
          note={`${count(signups[1])} in the 7 days before`}
        />
        <StatCard
          title="Customers who bought"
          period="Last 7 days"
          value={<CountUp value={data.buyers} format={count} />}
          change={<Change value={data.buyers} before={data.buyersBefore} />}
          note={`${count(data.everBought)} since the start`}
        />
      </div>
      <div className="grid min-w-0 xl:col-span-2">
        <TimeChart
          key={`${metric}-${week}`}
          title="Customer overview"
          unit="count"
          name={FIGURES[metric]}
          points={shown.map((day) => ({
            label: periodLabel(day.period),
            longLabel: periodLabel(day.period, true),
            value: day[metric],
          }))}
          action={
            <FilterTabs
              label="Week"
              value={week}
              onChange={setWeek}
              tabs={[
                { id: 'this', label: 'Last 7 days' },
                { id: 'before', label: '7 days before' },
              ]}
            />
          }
          figures={
            <Figures
              label="Show in the chart"
              value={metric}
              onChange={setMetric}
              items={Object.entries(FIGURES).map(([id, label]) => ({
                id,
                label: id === 'signups' ? label : `${label}, by day`,
                text: count(sum(shown, id)),
              }))}
            />
          }
        />
      </div>
    </div>
  )
}

export default function Customers() {
  const [filters, setFilters] = useFilters()
  const state = useApi('/admin/customers', filters)
  return (
    <>
      <PageHeader
        title="Customers"
        actions={<ExportButton path="/admin/customers" params={filters} name="customers" columns={EXPORT} />}
      />
      <Overview />
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 p-4 sm:p-5">
          <SearchBox label="Search customers" value={filters.q} onChange={(q) => setFilters({ q })} />
          <select
            aria-label="Sort customers"
            className="field sm:w-44"
            value={filters.sort ?? 'newest'}
            onChange={(e) => setFilters({ sort: e.target.value })}
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="orders_desc">Most orders</option>
            <option value="name_asc">Name A–Z</option>
          </select>
        </div>
        <DataList
          state={state}
          label="Customers"
          noun="customers"
          columns={COLUMNS}
          onPage={(page) => setFilters({ page })}
          actions={(c) => <IconButton to={`/customers/${c.id}`} icon={EyeOutlined} label={`Open ${c.fullName}`} />}
        />
      </section>
    </>
  )
}

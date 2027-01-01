import { DownloadOutlined } from '@ant-design/icons'
import { Link } from 'react-router-dom'
import { BarList, TimeChart } from '../components/charts'
import { DateRange } from '../components/DateRange'
import { Blocks, Button, Card, Empty, Loaded, PageHeader, Skeleton, StatCard, Thumb } from '../components/ui'
import { downloadCsv } from '../lib/csv'
import { count, money, moneyRounded, plural } from '../lib/format'
import { periodLabel, periodOf, periodsBetween } from '../lib/periods'
import { useApi } from '../lib/useApi'
import { useFilters } from '../lib/useFilters'

function exportReport(report, points) {
  downloadCsv(`eco-sales-${report.from}-to-${report.to}.csv`, [
    ['Sales report', report.from, report.to],
    [],
    ['Paid orders', report.totals.orders],
    ['Items', Number(report.totals.subtotal)],
    ['Discounts', Number(report.totals.discount)],
    ['Delivery', Number(report.totals.shippingFee)],
    ['Sales', Number(report.totals.revenue)],
    ['Tax included in sales', Number(report.totals.tax)],
    [],
    ['Period', 'Orders', 'Sales'],
    ...points.map((p) => [p.longLabel, p.orders, p.value]),
    [],
    ['Product', 'Sold', 'Sales before discount'],
    ...report.products.map((p) => [p.name, p.units, Number(p.revenue)]),
    [],
    ['Category', 'Sold', 'Sales before discount'],
    ...report.categories.map((c) => [c.category, c.units, Number(c.revenue)]),
    [],
    ['State', 'Orders', 'Sales'],
    ...report.states.map((s) => [s.state, s.orders, Number(s.revenue)]),
  ])
}

function Report({ report }) {
  const { totals, previous, unit } = report
  const sales = new Map(report.series.map((s) => [s.period, s]))
  const points = periodsBetween(report.from, report.to, unit).map((period) => ({
    label: periodLabel(period),
    longLabel: periodLabel(period, true),
    value: Number(sales.get(period)?.revenue ?? 0),
    orders: sales.get(period)?.orders ?? 0,
  }))
  const average = totals.orders ? Number(totals.revenue) / totals.orders : 0
  const figures = [
    ['Sales', moneyRounded(totals.revenue), `${moneyRounded(previous.revenue)} in the period before`],
    ['Paid orders', count(totals.orders), `${count(previous.orders)} in the period before`],
    ['Average order', moneyRounded(average), 'Sales divided by orders'],
    ['Discounts', moneyRounded(totals.discount), 'Taken off by coupons'],
  ]
  return (
    <div className="space-y-4">
      <div className="stagger grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">
        {figures.map(([title, value, note]) => (
          <StatCard key={title} title={title} value={value} note={note} />
        ))}
      </div>
      <TimeChart
        kind="bar"
        points={points}
        title={unit === 'month' ? 'Sales per month' : 'Sales per day'}
        action={
          <Button icon={DownloadOutlined} onClick={() => exportReport(report, points)}>
            Export
          </Button>
        }
      >
        <p className="mt-2 text-xs text-fg-tertiary">
          Paid orders that were not cancelled or returned. Sales include {money(totals.tax)} tax and{' '}
          {money(totals.shippingFee)} delivery.
        </p>
      </TimeChart>
      {totals.orders > 0 ? (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card title="Best sellers">
            <ul className="space-y-3">
              {report.products.map((p) => (
                <li key={p.id} className="flex items-center gap-3">
                  <Thumb src={p.image} />
                  <Link to={`/products/${p.id}`} className="min-w-0 flex-1 font-medium hover:underline">
                    {p.name}
                  </Link>
                  <span className="shrink-0 text-right text-[13px] text-fg-secondary">
                    {count(p.units)} sold
                    <br />
                    {moneyRounded(p.revenue)}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
          <Card title="By category">
            <BarList
              items={report.categories.slice(0, 10).map((c) => ({
                label: c.category,
                value: Number(c.revenue),
                text: `${moneyRounded(c.revenue)} · ${count(c.units)} sold`,
              }))}
            />
          </Card>
          <Card title="By state">
            <BarList
              items={report.states.slice(0, 10).map((s) => ({
                label: s.state,
                value: Number(s.revenue),
                text: `${moneyRounded(s.revenue)} · ${plural(s.orders, 'order')}`,
              }))}
            />
          </Card>
        </div>
      ) : (
        <div className="card">
          <Empty title="No sales in this period">Choose other dates.</Empty>
        </div>
      )}
    </div>
  )
}

export default function SalesReport() {
  const [filters, setFilters] = useFilters()
  const range = periodOf(filters)
  const state = useApi('/admin/reports/sales', range)
  return (
    <>
      <PageHeader title="Sales report" />
      <DateRange range={range} onChange={setFilters} />
      <Loaded
        state={state}
        outline={
          <div className="space-y-4">
            <Blocks
              className="grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4"
              heights={['h-39 sm:h-36', 'h-39 sm:h-36', 'h-36', 'h-36']}
            />
            <Skeleton className="h-96 rounded-card" />
            <Blocks className="gap-4 lg:grid-cols-3" heights={['h-147', 'h-147', 'h-147']} />
          </div>
        }
      >
        {(report) => (
          <div aria-busy={state.loading} className={state.loading ? 'opacity-60 transition-opacity' : ''}>
            <Report report={report} />
          </div>
        )}
      </Loaded>
    </>
  )
}

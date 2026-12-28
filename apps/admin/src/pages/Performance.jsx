import { CheckCircleFilled, CloseCircleFilled, QuestionCircleOutlined, WarningFilled } from '@ant-design/icons'
import { useState } from 'react'
import { TimeChart } from '../components/charts'
import { Table } from '../components/ListPage'
import { Badge, Blocks, Button, Card, Empty, Figures, FilterTabs, Loaded, PageHeader } from '../components/ui'
import { clock, count, dateTime, duration, plural } from '../lib/format'
import { useApi } from '../lib/useApi'
import { useFilters } from '../lib/useFilters'

const PERIODS = [
  { id: '60', label: 'Last hour' },
  { id: '360', label: 'Last 6 hours' },
  { id: '1440', label: 'Last 24 hours' },
]
const AGAIN_EVERY = 60_000

// [what the server calls it, its name, how the chart shows it]
const FIGURES = [
  ['p50', 'Half within', 'ms'],
  ['p95', '95% within', 'ms'],
  ['p99', '99% within', 'ms'],
  ['requests', 'Requests', 'count'],
  ['failed', 'Failed', 'count'],
]

const Good = ({ children }) => (
  <Badge tone="success" icon={CheckCircleFilled}>
    {children}
  </Badge>
)
const Watch = ({ children }) => (
  <Badge tone="warning" icon={WarningFilled}>
    {children}
  </Badge>
)
const Bad = ({ children }) => (
  <Badge tone="danger" icon={CloseCircleFilled}>
    {children}
  </Badge>
)

/** Times as the server measured them; a dash when nobody waited for an answer. */
const Time = ({ ms }) => (ms == null ? '–' : <span className="whitespace-nowrap">{duration(ms)}</span>)
const time = (key, header) => ({ header, cell: (item) => <Time ms={item[key]} /> })

// With fewer requests, one slow answer would decide.
const ENOUGH = 20
const isSlow = ({ p95, target }) => p95 > target
const isTooSlow = (route) => isSlow(route) && route.requests >= ENOUGH

const ROUTES = [
  {
    header: 'Address',
    cell: (r) => (
      <>
        <p className="font-medium break-words">{r.route}</p>
        <p className="text-xs text-fg-tertiary">{r.method}</p>
      </>
    ),
  },
  {
    header: 'State',
    cell: (r) =>
      isTooSlow(r) ? (
        <Watch>Too slow</Watch>
      ) : isSlow(r) ? (
        <Badge icon={QuestionCircleOutlined}>Too few to tell</Badge>
      ) : (
        <Good>Fast enough</Good>
      ),
  },
  time('p95', '95% within'),
  time('target', 'Target'),
  { header: 'Requests', cell: (r) => count(r.requests) },
  { header: 'Failed', cell: (r) => count(r.failed) },
  time('p50', 'Half within'),
  time('p99', '99% within'),
]

const SERVICES = [
  { header: 'Service', cell: (s) => <span className="font-medium">{s.name}</span> },
  {
    header: 'State',
    cell: (s) => (s.paused ? <Bad>Paused</Bad> : s.failed ? <Watch>Some failed</Watch> : <Good>Working</Good>),
  },
  { header: 'Calls', cell: (s) => count(s.calls) },
  { header: 'Failed', cell: (s) => count(s.failed) },
  time('p50', 'Half within'),
  time('p95', '95% within'),
]

function Answers({ data }) {
  const [shown, setShown] = useState('p95')
  const [, name, unit] = FIGURES.find(([id]) => id === shown)
  const step = Date.parse(data.points[1].at) - Date.parse(data.points[0].at)
  const points = data.points.map((point, i) => ({
    label: clock(point.at),
    longLabel:
      i === data.points.length - 1
        ? `Since ${clock(point.at)}`
        : `${clock(point.at)} to ${clock(Date.parse(point.at) + step)}`,
    value: point.requests ? point[shown] : null,
    note: shown !== 'requests' && point.requests ? plural(point.requests, 'request') : null,
  }))
  return (
    <TimeChart
      key={`${shown}-${data.minutes}`}
      kind="bar"
      unit={unit}
      none="No requests"
      title="How long answers take"
      name={name}
      points={points}
      figures={
        <Figures
          label="Show in the chart"
          value={shown}
          onChange={setShown}
          items={FIGURES.map(([id, label, figure]) => ({
            id,
            label,
            text: data.total[id] == null ? '–' : figure === 'ms' ? duration(data.total[id]) : count(data.total[id]),
          }))}
        />
      }
    >
      <p className="mt-2 text-xs text-fg-tertiary">
        95% within {data.total.p95 == null ? 'a time' : duration(data.total.p95)} means: 95 of 100 answers were ready by
        then. Waiting for other companies, such as Razorpay, is not part of it.
      </p>
    </TimeChart>
  )
}

const FIRST = 10

function Addresses({ routes }) {
  const [all, setAll] = useState(false)
  const slow = routes.filter(isTooSlow).length
  const items = routes.map((route) => ({ id: `${route.method} ${route.route}`, ...route }))
  return (
    <section className="card overflow-hidden pb-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 p-4 sm:p-5">
        <h2 className="text-lg/7 font-semibold">Addresses of the API, the slowest first</h2>
        {slow ? (
          <Watch>{slow === 1 ? '1 is too slow' : `${count(slow)} are too slow`}</Watch>
        ) : (
          <Good>None is too slow</Good>
        )}
      </div>
      <Table label="Addresses of the API" items={all ? items : items.slice(0, FIRST)} columns={ROUTES} />
      {items.length > FIRST && (
        <div className="px-4 pt-3 text-center sm:px-5">
          <Button onClick={() => setAll(!all)}>
            {all ? `Show the ${FIRST} slowest` : `Show all ${count(items.length)}`}
          </Button>
        </div>
      )}
    </section>
  )
}

const CACHE = {
  redis: <Good>In Redis, for all servers</Good>,
  memory: <Good>In the memory of this server</Good>,
  off: <Watch>Off</Watch>,
}
const LIMITS = {
  ready: <Good>On</Good>,
  memory: <Good>On, for this server alone</Good>,
  unavailable: <Bad>Redis does not answer</Bad>,
  disabled: <Bad>Off</Bad>,
}
const JOBS = { running: <Good>Running</Good>, stopped: <Bad>Stopped</Bad> }

function Server({ server }) {
  const rows = [
    ['Running since', dateTime(server.startedAt)],
    // A version is the code's commit: its first letters are enough to find it.
    ['Version', <span title={server.version}>{server.version.slice(0, 7)}</span>],
    ['Cache', CACHE[server.cache]],
    ['Limits against too many requests', LIMITS[server.rateLimiter]],
    ['Background jobs', JOBS[server.jobQueue]],
    ['Jobs waiting', count(server.jobsWaiting)],
    ['Jobs given up', server.jobsGivenUp ? <Watch>{count(server.jobsGivenUp)}</Watch> : count(0)],
  ]
  return (
    <Card title="This server">
      <dl className="divide-y divide-line">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-4 py-2">
            <dt className="text-fg-secondary">{label}</dt>
            <dd className="min-w-0 text-right">{value}</dd>
          </div>
        ))}
      </dl>
      {server.jobsGivenUp > 0 && (
        <p className="mt-3 text-[13px] text-fg-secondary">
          These jobs failed every time, for example an email that nobody would take. On the server,{' '}
          <code className="font-semibold">npm run jobs:failed</code> lists them and can put them back.
        </p>
      )}
    </Card>
  )
}

export default function Performance() {
  const [filters, setFilters] = useFilters()
  const state = useApi('/admin/performance', filters, { every: AGAIN_EVERY })
  return (
    <>
      <PageHeader title="Performance" />
      <div className="mb-4">
        <FilterTabs
          label="Period"
          tabs={PERIODS}
          value={filters.minutes ?? '60'}
          onChange={(minutes) => setFilters({ minutes })}
        />
      </div>
      <Loaded state={state} outline={<Blocks className="gap-4" heights={['h-162 sm:h-115', 'h-200']} />}>
        {(data) => (
          <div aria-busy={state.loading} className={`space-y-4 ${state.loading ? 'opacity-60 transition-opacity' : ''}`}>
            {data.total.requests ? (
              <>
                <Answers data={data} />
                <Addresses routes={data.routes} />
              </>
            ) : (
              <div className="card">
                <Empty title="No requests in this time">
                  Choose a longer one, or come back when somebody was in the shop.
                </Empty>
              </div>
            )}
            <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
              <section className="card overflow-hidden pb-4">
                <h2 className="p-4 text-lg/7 font-semibold sm:p-5">Other companies we wait for</h2>
                {data.outside.length ? (
                  <Table
                    label="Other companies"
                    items={data.outside.map((service) => ({ id: service.name, ...service }))}
                    columns={SERVICES}
                  />
                ) : (
                  <Empty title="No calls in this time">
                    Payments, emails and photos are listed here when they are used.
                  </Empty>
                )}
                {data.outside.some((service) => service.paused) && (
                  <p className="px-4 pt-3 text-[13px] text-fg-secondary sm:px-5">
                    Paused: it failed five times in a row, so nobody has to wait for it. It is tried again after half a
                    minute.
                  </p>
                )}
              </section>
              <Server server={data.server} />
            </div>
            <p className="text-[13px] text-fg-tertiary">
              These are the numbers of the server that answered, since it started. A restart begins again at zero.
            </p>
          </div>
        )}
      </Loaded>
    </>
  )
}

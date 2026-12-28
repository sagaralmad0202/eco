import { useEffect, useRef, useState } from 'react'
import { count, duration, money, moneyShort, plural } from '../lib/format'
import { niceTicks } from '../lib/periods'
import { Button } from './ui'

function useWidth() {
  const ref = useRef(null)
  const [width, setWidth] = useState(600)
  useEffect(() => {
    if (!window.ResizeObserver) return undefined
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width))
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  return [ref, width]
}

const HEIGHT = 260
const PAD = { top: 12, right: 14, bottom: 28, left: 54 }
// [the value in full, how the axis shows it]
const UNITS = { money: [money, moneyShort], count: [count, count], ms: [duration, duration] }

/**
 * Money, counts or milliseconds over time. `points` is [{ label, longLabel,
 * value, orders?, note?, before? }]: value is null where there is none, and
 * `none` says why; before is the year before.
 * Hover, touch or the arrow keys read a point; a table shows the same numbers.
 */
export function TimeChart({
  points,
  kind = 'line',
  unit = 'money',
  none = 'Still to come',
  name = 'Sales',
  beforeName,
  title,
  action,
  figures,
  children,
}) {
  const [text, short] = UNITS[unit]
  const [ref, width] = useWidth()
  const [active, setActive] = useState(null)
  const [table, setTable] = useState(false)
  const hasBefore = Boolean(beforeName) && points.some((p) => p.before)

  const ticks = niceTicks(Math.max(...points.flatMap((p) => [p.value ?? 0, hasBefore ? p.before : 0])))
  const top = ticks.at(-1)
  const plotWidth = Math.max(width - PAD.left - PAD.right, 10)
  const plotHeight = HEIGHT - PAD.top - PAD.bottom
  const slot = plotWidth / points.length
  const x = (i) => PAD.left + slot * (i + 0.5)
  const y = (value) => PAD.top + plotHeight * (1 - value / top)
  const base = y(0)
  const path = (key) =>
    points
      .map((p, i) => (p[key] == null ? null : `${x(i)},${y(p[key])}`))
      .filter(Boolean)
      .map((point, i) => `${i ? 'L' : 'M'}${point}`)
      .join('')
  const line = path('value')
  const area =
    line &&
    `${line}L${x(points.findLastIndex((p) => p.value != null))},${base}L${x(points.findIndex((p) => p.value != null))},${base}Z`
  const everyNth = Math.ceil(points.length / Math.max(Math.floor(plotWidth / 52), 1))
  const last = points.findLastIndex((p) => p.value != null)
  const point = active == null ? null : points[active]
  const bar = Math.min(Math.max(slot - 2, 1), 28)
  const radius = Math.min(4, bar / 2)

  const move = (event) => {
    const box = event.currentTarget.getBoundingClientRect()
    const i = Math.floor((event.clientX - box.left - PAD.left) / slot)
    setActive(Math.min(Math.max(i, 0), points.length - 1))
  }
  const onKeyDown = (event) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[event.key]
    if (!step) return
    event.preventDefault()
    setActive((i) => Math.min(Math.max((i ?? last) + (i == null ? 0 : step), 0), points.length - 1))
  }
  const read = (p) => (p.value == null ? none : text(p.value))

  return (
    <section className="card min-w-0 p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg/7 font-semibold">{title}</h2>
        <div className="flex min-w-0 items-center gap-1">
          <Button variant="quiet" className="px-3 text-[13px]" onClick={() => setTable(!table)}>
            {table ? 'Show chart' : 'Show table'}
          </Button>
          {action}
        </div>
      </div>
      {figures}
      {hasBefore && (
        <div className="mb-2 flex gap-4 text-[13px] text-fg-secondary">
          <span className="flex items-center gap-1.5">
            <span className="h-0.5 w-4 bg-chart" aria-hidden />
            {name}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-4 border-t-2 border-dashed border-chart-context" aria-hidden />
            {beforeName}
          </span>
        </div>
      )}
      <div ref={ref} className="relative">
        {table ? (
          <div className="max-h-65 overflow-y-auto" tabIndex={0} role="region" aria-label={title}>
            <table className="w-full text-left">
              <thead className="sticky top-0 bg-surface text-[13px] text-fg-secondary">
                <tr>
                  <th className="py-1.5 font-medium">Period</th>
                  {hasBefore && <th className="py-1.5 text-right font-medium">{beforeName}</th>}
                  <th className="py-1.5 text-right font-medium">{name}</th>
                </tr>
              </thead>
              <tbody>
                {points.map((p) => (
                  <tr key={p.longLabel} className="border-t border-line">
                    <td className="py-1.5">{p.longLabel}</td>
                    {hasBefore && <td className="py-1.5 text-right">{text(p.before)}</td>}
                    <td className="py-1.5 text-right">{read(p)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <>
            <svg
              width="100%"
              height={HEIGHT}
              role="img"
              aria-label={`${title}. Use the left and right arrow keys to read the values.`}
              tabIndex={0}
              onPointerMove={move}
              onPointerDown={move}
              onPointerLeave={() => setActive(null)}
              onBlur={() => setActive(null)}
              onKeyDown={onKeyDown}
              className="block touch-pan-y"
            >
              {ticks.map((tick) => (
                <g key={tick}>
                  <line x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} className="stroke-line" />
                  <text x={PAD.left - 8} y={y(tick) + 4} textAnchor="end" className="fill-fg-tertiary text-[11px]">
                    {short(tick)}
                  </text>
                </g>
              ))}
              {points.map(
                (p, i) =>
                  i % everyNth === 0 && (
                    <text
                      key={p.longLabel}
                      x={x(i)}
                      y={HEIGHT - 8}
                      textAnchor="middle"
                      className="fill-fg-tertiary text-[11px]"
                    >
                      {p.label}
                    </text>
                  ),
              )}
              {active != null && (
                <line x1={x(active)} x2={x(active)} y1={PAD.top} y2={base} className="stroke-line-strong" />
              )}
              {kind === 'bar' ? (
                points.map((p, i) => {
                  const height = base - y(p.value ?? 0)
                  if (height <= 0) return null
                  const r = Math.min(radius, height)
                  const left = x(i) - bar / 2
                  return (
                    <path
                      key={p.longLabel}
                      d={`M${left},${base}v${-(height - r)}q0,${-r} ${r},${-r}h${bar - 2 * r}q${r},0 ${r},${r}v${height - r}z`}
                      className={`animate-grow-y fill-chart transition-opacity ${active == null || active === i ? '' : 'opacity-50'}`}
                      style={{
                        transformOrigin: `0 ${base}px`,
                        animationDelay: `${Math.min(i * 40, 160)}ms`,
                      }}
                    />
                  )
                })
              ) : (
                <>
                  {hasBefore && (
                    <path
                      d={path('before')}
                      fill="none"
                      strokeWidth={2}
                      strokeDasharray="5 4"
                      strokeLinejoin="round"
                      className="animate-fade stroke-chart-context"
                    />
                  )}
                  <path d={area} className="animate-fade fill-chart/15" />
                  <path
                    key={title}
                    d={line}
                    fill="none"
                    pathLength={1}
                    strokeDasharray={1}
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    className="animate-draw stroke-chart"
                  />
                  {[last, active].map(
                    (i, n) =>
                      i != null &&
                      points[i]?.value != null && (
                        <circle
                          key={n}
                          cx={x(i)}
                          cy={y(points[i].value)}
                          r={4.5}
                          strokeWidth={2}
                          className="fill-chart stroke-surface"
                        />
                      ),
                  )}
                </>
              )}
            </svg>
            <div aria-live="polite">
              {point && (
                <div
                  className="pointer-events-none absolute top-2 z-10 rounded-lg bg-mint px-3 py-2 text-[13px] whitespace-nowrap shadow-popover"
                  style={x(active) > width / 2 ? { right: width - x(active) + 10 } : { left: x(active) + 10 }}
                >
                  <p className="text-fg-secondary">{point.longLabel}</p>
                  <p className="font-semibold">{read(point)}</p>
                  {point.orders != null && <p className="text-fg-secondary">{plural(point.orders, 'order')}</p>}
                  {point.note && <p className="text-fg-secondary">{point.note}</p>}
                  {hasBefore && (
                    <p className="text-fg-secondary">
                      {point.beforeLabel ?? beforeName}: {text(point.before)}
                    </p>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>
      {children}
    </section>
  )
}

/** Ranked bars with the value written beside each one. */
export function BarList({ items }) {
  const top = Math.max(...items.map((i) => i.value), 1)
  return (
    <ul className="space-y-3">
      {items.map((item) => (
        <li key={item.label}>
          <div className="mb-1 flex items-baseline justify-between gap-3">
            <span className="min-w-0 break-words">{item.label}</span>
            <span className="shrink-0 text-[13px] text-fg-secondary">{item.text}</span>
          </div>
          <div className="h-2 rounded-full bg-surface-muted" aria-hidden>
            <div
              className="h-full min-w-1 animate-grow-x rounded-full bg-chart-bars"
              style={{
                width: `${(item.value / top) * 100}%`,
                transformOrigin: '0 0',
              }}
            />
          </div>
        </li>
      ))}
    </ul>
  )
}

/** Thin bars without axes, beside the number they belong to. `points` is [{ label, value }]. */
export function MiniBars({ points, label }) {
  const top = Math.max(...points.map((p) => p.value), 1)
  return (
    <div role="img" aria-label={label} className="flex h-16 items-end gap-0.5 border-b border-line">
      {points.map((p) => (
        <span key={p.label} title={`${p.label}: ${count(p.value)}`} className="flex h-full min-w-0 flex-1 items-end">
          <span
            className="block w-full max-w-3 origin-bottom animate-grow-y rounded-t-sm bg-chart"
            style={{ height: `${(p.value / top) * 100}%` }}
          />
        </span>
      ))}
    </div>
  )
}

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
const SPANS = ['12 am', '3 am', '6 am', '9 am', '12 pm', '3 pm', '6 pm', '9 pm']

/** Orders by weekday and three-hour span: the stronger the colour, the busier. `hours` is [{ day: 1–7, hour, orders }]. */
export function BusyTimes({ hours }) {
  const cells = DAYS.map(() => SPANS.map(() => 0))
  for (const { day, hour, orders } of hours) cells[day - 1][Math.floor(hour / 3)] += orders
  const top = Math.max(...cells.flat(), 1)
  return (
    <table className="w-full table-fixed border-separate border-spacing-0.5 text-xs text-fg-tertiary">
      <thead>
        <tr>
          <th className="w-9">
            <span className="sr-only">Day</span>
          </th>
          {SPANS.map((span) => (
            <th key={span} scope="col" className="pb-1 text-left font-normal">
              {span}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {cells.map((row, d) => (
          <tr key={DAYS[d]}>
            <th scope="row" className="text-left font-normal">
              {DAYS[d]}
            </th>
            {row.map((orders, s) => (
              <td
                key={SPANS[s]}
                title={`${DAYS[d]} from ${SPANS[s]}: ${plural(orders, 'order')}`}
                className="h-7 animate-fade rounded-[5px] bg-surface-muted p-0"
                style={{
                  animationDelay: `${Math.min((d + s) * 20, 160)}ms`,
                  ...(orders && {
                    background: `color-mix(in oklab, var(--color-chart) ${25 + (orders / top) * 75}%, var(--color-surface))`,
                  }),
                }}
              >
                <span className="sr-only">{orders}</span>
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

import { addDays, today } from './format'

/** Every day or month between two dates, so a chart shows the empty ones too. */
export function periodsBetween(from, to, unit) {
  const periods = []
  if (unit === 'month') {
    let [year, month] = from.split('-').map(Number)
    const last = to.slice(0, 7)
    for (;;) {
      const period = `${year}-${String(month).padStart(2, '0')}`
      periods.push(period)
      if (period >= last) return periods
      month += 1
      if (month > 12) [year, month] = [year + 1, 1]
    }
  }
  for (let day = from; day <= to; day = addDays(day, 1)) periods.push(day)
  return periods
}

/** "2026-12" → "Dec" or "Dec 2026"; "2026-12-23" → "23 Dec". */
export function periodLabel(period, withYear = false) {
  const isMonth = period.length === 7
  return new Intl.DateTimeFormat('en-IN', {
    timeZone: 'UTC',
    month: 'short',
    ...(isMonth ? {} : { day: 'numeric' }),
    ...(withYear ? { year: 'numeric' } : {}),
  }).format(new Date(`${isMonth ? `${period}-01` : period}T00:00:00Z`))
}

/** The ranges offered above the dashboard and the report. */
export function presets(now) {
  return [
    { id: '7', label: '7 days', from: addDays(now, -6), to: now },
    { id: '30', label: '30 days', from: addDays(now, -29), to: now },
    { id: '90', label: '90 days', from: addDays(now, -89), to: now },
    {
      id: 'month',
      label: 'This month',
      from: `${now.slice(0, 7)}-01`,
      to: now,
    },
    {
      id: 'year',
      label: 'This year',
      from: `${now.slice(0, 4)}-01-01`,
      to: now,
    },
  ]
}

/** The chosen dates, or the last 30 days. */
export function periodOf({ from, to }) {
  const now = today()
  return { from: from ?? presets(now)[1].from, to: to ?? now }
}

/** 0, 500, 1,000 … four or five round steps that cover the highest value. */
export function niceTicks(max) {
  if (!(max > 0)) return [0, 1]
  const rough = max / 4
  const power = 10 ** Math.floor(Math.log10(rough))
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= rough)
  return Array.from({ length: Math.ceil(max / step) + 1 }, (_, i) => i * step)
}

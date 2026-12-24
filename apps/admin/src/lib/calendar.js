// Days are "YYYY-MM-DD" text, as date fields use them, so no time zone can move them.
const DAY = 86_400_000
const time = (day) => Date.parse(`${day}T00:00:00Z`)
const text = (ms) => new Date(ms).toISOString().slice(0, 10)

export const MONTHS = Array.from({ length: 12 }, (_, i) =>
  new Intl.DateTimeFormat('en-IN', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2026, i, 1))),
)
export const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** "Thursday, 24 December 2026" */
export const dayName = (day) =>
  `${WEEKDAYS[new Date(time(day)).getUTCDay()]}, ${Number(day.slice(8))} ${MONTHS[day.slice(5, 7) - 1]} ${day.slice(0, 4)}`

export const moveDays = (day, n) => text(time(day) + n * DAY)

/** The same day some months on, or that month's last day when it is shorter. */
export function moveMonths(day, n) {
  const [year, month, date] = day.split('-').map(Number)
  const last = new Date(Date.UTC(year, month + n, 0)).getUTCDate()
  return text(Date.UTC(year, month - 1 + n, Math.min(date, last)))
}

export const clampDay = (day, min, max) => (min && day < min ? min : max && day > max ? max : day)

/** The weeks that show a month, Sunday first, with the days around it. */
export function weeksOf(day) {
  const first = `${day.slice(0, 7)}-01`
  const start = moveDays(first, -new Date(time(first)).getUTCDay())
  const weeks = []
  for (let week = start; week < moveMonths(first, 1); week = moveDays(week, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => moveDays(week, i)))
  }
  return weeks
}

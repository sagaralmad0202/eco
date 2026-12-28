const LOCALE = 'en-IN'
const TIME_ZONE = 'Asia/Kolkata' // the shop's own time, wherever the admin is

const rupees = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: 'INR',
})
const wholeRupees = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})
const compactRupees = new Intl.NumberFormat(LOCALE, {
  style: 'currency',
  currency: 'INR',
  notation: 'compact',
  maximumFractionDigits: 1,
})
const number = new Intl.NumberFormat(LOCALE)
const twoDecimals = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 2 })

/** "2999.00" → ₹2,999; paise are shown only when there are some. */
export const money = (value) => (Number(value) % 1 ? rupees : wholeRupees).format(Number(value))
export const moneyRounded = (value) => wholeRupees.format(Number(value))
export const moneyShort = (value) => compactRupees.format(Number(value))
export const count = (value) => number.format(value)

const dateFormat = (options) => {
  const format = new Intl.DateTimeFormat(LOCALE, {
    timeZone: TIME_ZONE,
    ...options,
  })
  return (value) => (value ? format.format(new Date(value)) : '–')
}
export const date = dateFormat({
  day: 'numeric',
  month: 'short',
  year: 'numeric',
})
export const dateTime = dateFormat({
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})

export const clock = dateFormat({ hour: 'numeric', minute: '2-digit' })
/** 85 → "85 ms", 1240 → "1.24 s" */
export const duration = (ms) => (ms < 1000 ? `${count(ms)} ms` : `${twoDecimals.format(ms / 1000)} s`)

const dayOf = (moment) => new Date(moment).toLocaleDateString('en-CA', { timeZone: TIME_ZONE })
export const isToday = (value, now = Date.now()) => dayOf(value) === dayOf(now)

/** "Just now", "5 min ago", "3 h ago", "Yesterday, 4:10 pm", then the date. */
export function ago(value, now = Date.now()) {
  const minutes = Math.floor((now - Date.parse(value)) / 60_000)
  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`
  if (isToday(value, now)) return `${Math.floor(minutes / 60)} h ago`
  if (isToday(value, now - 86_400_000)) return `Yesterday, ${clock(value)}`
  return dateTime(value)
}

/** Today in India as "YYYY-MM-DD". */
export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: TIME_ZONE }).format(new Date())
export const addDays = (day, days) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)

export const plural = (n, one, many = `${one}s`) => `${count(n)} ${n === 1 ? one : many}`
export const initials = (name = '') =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase())
    .join('')
/** "women-tops-shirts" style address from a product name. */
export const slugify = (name) =>
  name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[\u0300-\u036f']/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

/** { from, to } as days → "27–30 Dec", or "30 Dec – 2 Jan" across months. */
export function deliveryDates({ from, to }) {
  const show = (day, options) =>
    new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', { timeZone: 'UTC', day: 'numeric', ...options })
  const last = show(to, { month: 'short' })
  if (from === to) return last
  return from.slice(0, 7) === to.slice(0, 7) ? `${show(from)}–${last}` : `${show(from, { month: 'short' })} – ${last}`
}

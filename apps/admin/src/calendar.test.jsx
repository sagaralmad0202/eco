import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { DateField, DateFilter } from './components/DateInput'
import { ViewSwitch } from './components/ListPage'
import { moveMonths, weeksOf } from './lib/calendar'
import { useSaved } from './lib/useSaved'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-24T06:00:00Z') })
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})
const openIt = () => fireEvent.click(screen.getByRole('button', { name: 'Open the calendar' }))

it('shows whole weeks, and keeps month ends inside the month', () => {
  const weeks = weeksOf('2026-12-24')
  expect([weeks[0][0], weeks.at(-1)[6]]).toEqual(['2026-11-29', '2027-01-02'])
  expect(moveMonths('2026-12-31', 2)).toBe('2027-02-28')
  expect(moveMonths('2026-01-31', -1)).toBe('2025-12-31')
})

it('picks a day, and leaves out days beyond the limits', () => {
  const onChange = vi.fn()
  render(<DateFilter label="To" value="2026-12-20" min="2026-12-05" max="2026-12-24" onChange={onChange} />)
  openIt()
  expect(screen.getByRole('button', { name: 'Friday, 25 December 2026' }).disabled).toBe(true)
  expect(screen.getByRole('button', { name: 'Friday, 4 December 2026' }).disabled).toBe(true)
  expect(screen.getByRole('button', { name: 'Next month' }).disabled).toBe(true)
  fireEvent.click(screen.getByRole('button', { name: 'Thursday, 10 December 2026' }))
  expect(onChange).toHaveBeenCalledWith('2026-12-10')
  expect(screen.queryByRole('dialog', { hidden: true })).toBeNull()
})

it('moves with the arrow keys, also into another month', () => {
  render(<DateFilter label="From" value="2026-12-03" onChange={() => {}} />)
  openIt()
  const start = screen.getByRole('button', { name: 'Thursday, 3 December 2026' })
  expect(document.activeElement).toBe(start)
  fireEvent.keyDown(start, { key: 'ArrowUp' })
  expect(document.activeElement.getAttribute('aria-label')).toBe('Thursday, 26 November 2026')
  expect(screen.getByLabelText('Month').value).toBe('10')
})

it('fills a form field, keeps the time that was there, and can be cleared', () => {
  render(
    <form aria-label="Coupon">
      <DateField label="Ends" name="ends" time="23:59" defaultValue="2026-12-20T18:30" />
    </form>,
  )
  const ends = () => new FormData(screen.getByRole('form')).get('ends')
  openIt()
  fireEvent.click(screen.getByRole('button', { name: 'Monday, 21 December 2026' }))
  expect(ends()).toBe('2026-12-21T18:30')
  openIt()
  fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
  expect(ends()).toBe('')
  openIt()
  fireEvent.click(screen.getByRole('button', { name: 'Today' }))
  expect(ends()).toBe('2026-12-24T23:59')
})

it('remembers the chosen view', () => {
  const kept = {}
  vi.stubGlobal('localStorage', { getItem: (k) => kept[k] ?? null, setItem: (k, v) => (kept[k] = v) })
  function Views() {
    const [view, setView] = useSaved('view', ['list', 'grid', 'compact'])
    return <ViewSwitch value={view} onChange={setView} />
  }
  const first = render(<Views />)
  fireEvent.click(screen.getByRole('button', { name: 'Grid' }))
  first.unmount()
  render(<Views />)
  expect(screen.getByRole('button', { name: 'Grid' }).getAttribute('aria-pressed')).toBe('true')
  vi.unstubAllGlobals()
})

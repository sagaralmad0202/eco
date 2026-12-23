import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Notifications } from './components/Notifications'
import { notify } from './lib/notify'

beforeEach(() => vi.useFakeTimers())
afterEach(() => {
  act(() => vi.runAllTimers())
  cleanup()
  vi.useRealTimers()
})

it('shows one notification at a time, with its reason', () => {
  render(<Notifications />)
  act(() => notify.success('Product saved', 'Linen shirt'))
  expect(screen.getByRole('status').textContent).toContain('Product savedLinen shirt')
  act(() => notify.error('Could not save the stock', 'Try again.'))
  expect(screen.queryByText('Product saved')).toBeNull()
  expect(screen.getByText('Could not save the stock')).toBeTruthy()
})

it('goes away by itself, or when closed', () => {
  render(<Notifications />)
  act(() => notify.success('Coupon added'))
  act(() => vi.advanceTimersByTime(3000))
  expect(screen.getByText('Coupon added')).toBeTruthy()
  act(() => vi.advanceTimersByTime(3000))
  act(() => vi.advanceTimersByTime(1500)) // time to leave the screen
  expect(screen.queryByText('Coupon added')).toBeNull()
  act(() => notify.error('Could not export'))
  fireEvent.click(screen.getByRole('button', { name: 'Close notification' }))
  act(() => vi.advanceTimersByTime(1500))
  expect(screen.queryByText('Could not export')).toBeNull()
})

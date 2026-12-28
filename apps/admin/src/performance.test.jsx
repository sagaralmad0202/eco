import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import MockAdapter from 'axios-mock-adapter'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import api from './lib/api'
import { duration } from './lib/format'
import { queries } from './lib/query'
import Performance from './pages/Performance'

const measured = (numbers) => ({ requests: 0, failed: 0, p50: null, p95: null, p99: null, ...numbers })
const route = (path, numbers) => ({ method: 'GET', route: path, target: 700, ...measured(numbers) })
const answer = {
  minutes: 60,
  total: measured({ requests: 240, failed: 3, p50: 40, p95: 320, p99: 1240 }),
  points: Array.from({ length: 12 }, (_, i) => ({
    at: new Date(Date.UTC(2026, 11, 25, 10, 5 * i)).toISOString(),
    ...measured(i === 3 && { requests: 240, p50: 40, p95: 320, p99: 1240 }),
  })),
  routes: [
    route('/api/orders', { requests: 40, p50: 600, p95: 900, p99: 1000 }),
    route('/api/reviews', { requests: 2, p50: 800, p95: 850, p99: 850 }),
    route('/api/products', { requests: 198, failed: 3, p50: 40, p95: 90, p99: 120 }),
  ],
  outside: [
    { name: 'Razorpay', calls: 9, failed: 5, p50: 400, p95: 900, p99: 900, paused: true },
    { name: 'Email', calls: 4, failed: 0, p50: 700, p95: 800, p99: 800, paused: false },
  ],
  server: {
    version: 'dab26d42db3c1b91',
    startedAt: '2026-12-25T06:00:00.000Z',
    cache: 'memory',
    rateLimiter: 'disabled',
    jobQueue: 'running',
    jobsWaiting: 0,
    jobsGivenUp: 2,
  },
}

let server
beforeEach(() => {
  server = new MockAdapter(api)
})
afterEach(() => {
  cleanup()
  queries.clear()
  vi.useRealTimers()
})
const show = (data, address = '/performance') => {
  server.onGet('/admin/performance').reply(200, { data })
  return render(
    <MemoryRouter initialEntries={[address]}>
      <Performance />
    </MemoryRouter>,
  )
}
/** The words of a table's row, or of its entry in the list on a narrow screen. */
const row = async (words) => (await screen.findByText(words)).closest('tr, li').textContent

it('says which addresses are too slow, and does not judge by two requests', async () => {
  show(answer)
  expect(await row('/api/orders')).toMatch(/Too slow.*900 ms/)
  expect(await row('/api/reviews')).toMatch(/Too few to tell/)
  expect(await row('/api/products')).toMatch(/Fast enough/)
  expect(screen.getByText('1 is too slow')).toBeTruthy()
  expect(await row('Razorpay')).toMatch(/Paused/)
  expect(await row('Email')).toMatch(/Working/)
})

it('shows the state of the server, and what to do about jobs that were given up', async () => {
  show(answer)
  const rows = within((await screen.findByText('This server')).closest('section'))
  expect(rows.getByText('dab26d4')).toBeTruthy()
  expect(rows.getByText('Limits against too many requests').parentElement.textContent).toMatch(/Off$/)
  expect(rows.getByText('npm run jobs:failed')).toBeTruthy()
})

it('draws another figure on request, and reads the same numbers as a table', async () => {
  show(answer)
  fireEvent.click(await screen.findByRole('button', { name: /99% within/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Show table' }))
  const table = within(screen.getByRole('region', { name: 'How long answers take' }))
  expect(table.getAllByText('No requests')).toHaveLength(11)
  expect(table.getByText('1.24 s')).toBeTruthy()
  expect(table.getByText('3:45 pm to 3:50 pm')).toBeTruthy()
})

it('asks for the chosen period, and again every minute', async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  show(answer, '/performance?minutes=360')
  await screen.findByText('This server')
  expect(server.history.get[0].params).toEqual({ minutes: '360' })
  await vi.advanceTimersByTimeAsync(61_000)
  expect(server.history.get).toHaveLength(2)
})

it('says so when nobody was there', async () => {
  show({
    ...answer,
    total: measured(),
    routes: [],
    outside: [],
    points: answer.points.map(({ at }) => ({ at, ...measured() })),
  })
  expect(await screen.findByText('No requests in this time')).toBeTruthy()
  expect(screen.getByText('No calls in this time')).toBeTruthy()
})

it('writes milliseconds and seconds', () => {
  expect([85, 999, 1000, 1240, 47_580].map(duration)).toEqual(['85 ms', '999 ms', '1 s', '1.24 s', '47.58 s'])
})

import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it, vi } from 'vitest'
import ErrorBoundary from './components/ErrorBoundary'
import api from './lib/api'
import Dashboard from './pages/Dashboard'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('says so when the server is older than the dashboard', async () => {
  vi.spyOn(api, 'get').mockResolvedValue({ sales: {}, months: [] })
  render(
    <MemoryRouter>
      <Dashboard />
    </MemoryRouter>,
  )
  expect((await screen.findByRole('alert')).textContent).toMatch(/older version/)
})

it('shows a message when a screen breaks', () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const Broken = () => {
    throw new Error('broken')
  }
  render(
    <ErrorBoundary>
      <Broken />
    </ErrorBoundary>,
  )
  expect(screen.getByRole('alert').textContent).toMatch(/Something went wrong/)
})

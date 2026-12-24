import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import MockAdapter from 'axios-mock-adapter'
import { afterEach, beforeEach, expect, it } from 'vitest'
import api from './lib/api'
import { prepare } from './lib/pages'
import { queries } from './lib/query'
import { useApi } from './lib/useApi'

let server
let stock
beforeEach(() => {
  stock = 4
  server = new MockAdapter(api)
  server.onGet('/admin/stock').reply(() => [200, { data: { stock } }])
  server.onPatch('/admin/stock/1').reply(200, { data: {} })
})
afterEach(() => {
  cleanup()
  queries.clear()
})

function Stock({ form }) {
  const { data, loading } = useApi('/admin/stock', {}, { form })
  return <p>{data ? `${data.stock} left` : loading && 'Loading'}</p>
}
const show = (props) => render(<Stock {...props} />)
const asked = () => server.history.get.filter((r) => r.url === '/admin/stock').length

it('shows a page prepared ahead at once, without asking again', async () => {
  await prepare('/stock')
  show()
  expect(screen.getByText('4 left')).toBeTruthy()
  expect(asked()).toBe(1)
})

it('shows what was saved, on screen and on lists left before', async () => {
  const page = show()
  await screen.findByText('4 left')
  stock = 9
  await act(() => api.patch('/admin/stock/1', {}))
  await screen.findByText('9 left')

  page.unmount()
  stock = 7
  await api.patch('/admin/stock/1', {})
  show()
  expect(screen.queryByText('9 left')).toBeNull()
  await screen.findByText('7 left')
})

it('starts a form only from a fresh answer', async () => {
  await prepare('/stock')
  queries.invalidateQueries({ refetchType: 'none' })
  // Answers are told apart by their time, so the two must not share a millisecond.
  await new Promise((done) => setTimeout(done, 5))
  stock = 2
  show({ form: true })
  expect(screen.queryByText('4 left')).toBeNull()
  await waitFor(() => expect(screen.getByText('2 left')).toBeTruthy())
})

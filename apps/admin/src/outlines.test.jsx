import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, expect, it } from 'vitest'
import { DataList } from './components/ListPage'
import { FilterTabs, Loaded } from './components/ui'

afterEach(cleanup)

const COLUMNS = [
  { header: 'Customer', picture: true, cell: (c) => c.name },
  { header: 'Orders', cell: (c) => c.orders },
]
const list = (state) => (
  <MemoryRouter>
    <DataList
      state={{ loading: false, error: null, data: null, ...state }}
      label="Customers"
      noun="customers"
      columns={COLUMNS}
    />
  </MemoryRouter>
)

it('shows the headings of a list while its rows are on the way, and says so once', () => {
  const page = render(list({ loading: true }))
  expect(screen.getByRole('status').textContent).toBe('Loading')
  expect(screen.getAllByText('Orders').length).toBeGreaterThan(0)
  // An outline is not read out: it is no table yet.
  expect(screen.queryByRole('table')).toBeNull()
  expect(screen.queryByRole('list')).toBeNull()

  const pagination = { page: 1, limit: 10, total: 1, totalPages: 1, hasNext: false, hasPrev: false }
  page.rerender(list({ data: { items: [{ id: '1', name: 'Asha Rao', orders: 3 }], pagination } }))
  expect(screen.getByText('Asha Rao')).toBeTruthy()
  expect(screen.queryByRole('status')).toBeNull()
})

it('shows the outline of a page, then the page; an error can be tried again', () => {
  const page = (state) => (
    <Loaded state={state} outline={<p>The outline</p>}>
      {(data) => <p>{data.text}</p>}
    </Loaded>
  )
  const { rerender } = render(page({}))
  expect(screen.getByText('The outline')).toBeTruthy()
  rerender(page({ data: { text: 'The page' } }))
  expect(screen.queryByText('The outline')).toBeNull()
  expect(screen.getByText('The page')).toBeTruthy()
  rerender(page({ error: new Error('No connection'), reload: () => {} }))
  expect(within(screen.getByRole('alert')).getByRole('button', { name: 'Try again' })).toBeTruthy()
})

it('keeps the place of a number that is still unknown, without reading one out', () => {
  const tabs = (count) => <FilterTabs label="Stars" value="" onChange={() => {}} tabs={[{ id: '', label: 'All', count }]} />
  const { rerender } = render(tabs(undefined))
  expect(screen.getByRole('button', { name: 'All' })).toBeTruthy()
  rerender(tabs(0))
  expect(screen.getByRole('button', { name: 'All (0)' })).toBeTruthy()
})

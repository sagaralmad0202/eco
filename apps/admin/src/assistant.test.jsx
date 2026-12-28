import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import MockAdapter from 'axios-mock-adapter'
import { MemoryRouter, useLocation } from 'react-router-dom'
import { afterEach, beforeEach, expect, it } from 'vitest'
import Assistant from './components/Assistant'
import api, { SAVED } from './lib/api'
import { queries } from './lib/query'

let server
beforeEach(() => {
  queries.clear()
  server = new MockAdapter(api)
  server.onGet('/admin/assistant').reply(200, { data: { ready: true, sample: false } })
})
afterEach(cleanup)

const Where = () => <output data-testid="where">{useLocation().pathname}</output>
const open = () => {
  render(
    <MemoryRouter>
      <Assistant />
      <Where />
    </MemoryRouter>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Ask Mira' }))
}
const answers = (data) =>
  server.onPost('/admin/assistant').reply(200, { data: { cards: [], open: null, action: null, ...data } })
const ask = (words) => {
  fireEvent.change(screen.getByLabelText('Ask Mira', { selector: 'input' }), { target: { value: words } })
  fireEvent.click(screen.getByRole('button', { name: 'Send' }))
}
const action = {
  title: 'Change the stock?',
  lines: [['New stock', '20']],
  done: 'Shirt now has 20 in stock.',
  method: 'patch',
  path: '/admin/stock/v1',
  body: { stock: 20, previousStock: 3 },
  sample: false,
}

it('answers, shows what it found and opens a page', async () => {
  answers({ reply: 'One order.', cards: [{ title: 'ORD-1', detail: 'Asha', to: '/orders/1' }], open: '/orders' })
  open()
  ask('Orders?')
  await screen.findByText('One order.')
  expect(screen.getByRole('link', { name: /ORD-1/ }).getAttribute('href')).toBe('/orders/1')
  await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/orders'))
})

it('saves a change only after Confirm, and once', async () => {
  answers({ reply: 'Press Confirm.', action })
  server.onPatch('/admin/stock/v1').reply(200, { data: {} })
  open()
  ask('Set it to 20')
  const confirm = await screen.findByRole('button', { name: 'Confirm' })
  expect(server.history.patch).toHaveLength(0)
  fireEvent.click(confirm)
  await screen.findByText('Done: Shirt now has 20 in stock.')
  expect(server.history.patch.map((r) => JSON.parse(r.data))).toEqual([action.body])
  expect(screen.queryByRole('button', { name: 'Confirm' })).toBeNull()
})

it('keeps the card and says why when saving fails', async () => {
  answers({ reply: 'Press Confirm.', action })
  server.onPatch('/admin/stock/v1').reply(409, { message: 'The stock has just changed' })
  open()
  ask('Set it to 20')
  fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }))
  await screen.findByText('The stock has just changed')
  expect(screen.getByRole('button', { name: 'Confirm' })).toBeTruthy()
})

it('saves nothing for a sample, after Cancel, or after another question', async () => {
  answers({ reply: 'Press Confirm.', action: { ...action, sample: true } })
  open()
  ask('Set it to 20')
  fireEvent.click(await screen.findByRole('button', { name: 'Confirm' }))
  await screen.findByText('Sample only, nothing was saved')
  ask('Again')
  await screen.findByRole('button', { name: 'Confirm' })
  ask('Something else')
  await waitFor(() => expect(screen.getAllByText('Not changed')).toHaveLength(1))
  fireEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
  expect(screen.getAllByText('Not changed')).toHaveLength(2)
  expect(server.history.patch).toHaveLength(0)
})

it('does not mark loaded pages as changed when a question is asked', async () => {
  queries.setQueryData(['/admin/orders', {}], { items: [] })
  act(() => window.dispatchEvent(new CustomEvent(SAVED, { detail: '/admin/assistant' })))
  expect(queries.getQueryState(['/admin/orders', {}]).isInvalidated).toBe(false)
})

it('says when it is not set up', async () => {
  server.onGet('/admin/assistant').reply(200, { data: { ready: false, sample: true } })
  open()
  expect((await screen.findByRole('alert')).textContent).toContain('GEMINI_API_KEY')
})

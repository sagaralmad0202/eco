import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, expect, it } from 'vitest'
import { ArrangeableCards } from './components/ArrangeableCards'

afterEach(cleanup)

const cards = ['Sales', 'Orders', 'Stock'].map((name) => ({ id: name, name, size: 'small', content: <p>{name}</p> }))
function Cards() {
  const [order, setOrder] = useState(cards.map((c) => c.id))
  return (
    <>
      <ArrangeableCards cards={cards} order={order} onOrder={setOrder} />
      <output data-testid="order">{order.join()}</output>
    </>
  )
}
const order = () => screen.getByTestId('order').textContent

it('moves a card with the arrow keys at any time and says where it is', () => {
  render(<Cards />)
  const handle = screen.getByRole('button', { name: /^Move Sales/ })
  fireEvent.keyDown(handle, { key: 'ArrowRight' })
  expect(order()).toBe('Orders,Sales,Stock')
  expect(screen.getByText(/place/).textContent).toBe('Sales: place 2 of 3')
  fireEvent.keyDown(handle, { key: 'ArrowUp' })
  fireEvent.keyDown(handle, { key: 'ArrowUp' })
  expect(order()).toBe('Sales,Orders,Stock')
})

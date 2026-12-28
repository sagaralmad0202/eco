import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { ProductPhotos } from './components/ProductPhotos'
import api, { ApiError } from './lib/api'

afterEach(cleanup)

const saved = vi.fn()
const make = (key, colorName) => ({ key, colorName, url: `https://example.com/${key}.png` })
function Form({ start, colours }) {
  const [images, setImages] = useState(start)
  return (
    <ProductPhotos images={images} colours={colours} onChange={(next) => (saved(next), setImages(next))} onAdd={() => {}} />
  )
}
const jacket = ['Navy', 'Olive'].flatMap((colour) => [1, 2, 3, 4].map((n) => make(`${colour}${n}`, colour)))
const click = (name) => fireEvent.click(screen.getByRole('button', { name }))
const count = () => screen.queryAllByRole('button', { name: /^Show photo/ }).length
const order = () => saved.mock.lastCall[0].map((x) => x.key).join(' ')

it('shows the photos of one colour at a time', () => {
  render(<Form start={jacket} colours={['Navy', 'Olive']} />)
  expect(count()).toBe(4)
  screen.getByText('Main photo')
  click(/^Olive/)
  expect(count()).toBe(4)
  expect(screen.getByAltText('Photo 1').src).toContain('Olive1')
  expect(screen.queryByText('Main photo')).toBeNull()
})

it('moves and removes inside the colour, and keeps the others', () => {
  render(<Form start={jacket} colours={['Navy', 'Olive']} />)
  click(/^Olive/)
  expect(screen.getByRole('button', { name: 'Move photo 1 earlier' }).disabled).toBe(true)
  click('Move photo 1 later')
  expect(order()).toBe('Navy1 Navy2 Navy3 Navy4 Olive2 Olive1 Olive3 Olive4')
  expect(screen.getByAltText('Photo 2').src).toContain('Olive1') // still the one that was moved
  click('Remove photo 2')
  expect(order()).toBe('Navy1 Navy2 Navy3 Navy4 Olive2 Olive3 Olive4')
  click('Show Olive first in the shop')
  expect(order()).toBe('Olive2 Olive3 Olive4 Navy1 Navy2 Navy3 Navy4')
  screen.getByText('Main photo')
})

it('follows a photo that gets another colour', () => {
  render(<Form start={jacket} colours={['Navy', 'Olive']} />)
  fireEvent.change(screen.getByLabelText('Colour of this photo'), { target: { value: 'Olive' } })
  expect(count()).toBe(5)
  expect(screen.getByAltText('Photo 1').src).toContain('Navy1')
})

it('waits when the server has had enough for a minute, and loses no photo', async () => {
  const added = vi.fn()
  let calls = 0
  const post = vi.spyOn(api, 'post').mockImplementation(async (_url, body) => {
    calls += 1
    if (calls === 2) throw new ApiError('Too many requests.', { status: 429, retryAfter: 0.05 })
    return { url: `https://example.com/${body.get('image').name}` }
  })
  const { container } = render(<ProductPhotos images={[]} colours={[]} onChange={() => {}} onAdd={added} />)
  const files = ['a.png', 'b.png', 'c.png'].map((name) => new File(['x'], name, { type: 'image/png' }))
  fireEvent.change(container.querySelector('input[type=file]'), { target: { files } })
  await waitFor(() => expect(added).toHaveBeenCalledTimes(3))
  expect(added.mock.calls.map(([photo]) => photo.url.split('/').pop())).toEqual(['a.png', 'b.png', 'c.png'])
  expect(calls).toBe(4)
  post.mockRestore()
})

it('has no tabs when there is only one colour', () => {
  render(<Form start={[make('a', ''), make('b', '')]} colours={[]} />)
  expect(count()).toBe(2)
  expect(screen.queryByRole('group')).toBeNull()
})

import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import MockAdapter from 'axios-mock-adapter'
import toast from 'react-hot-toast'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { afterEach, beforeAll, beforeEach, expect, it, vi } from 'vitest'
import { Notifications } from './components/Notifications'
import { NotificationBell } from './components/notifications/NotificationBell'
import { NotificationCenter } from './components/notifications/NotificationCenter'
import { NotificationPreferences } from './components/notifications/NotificationPreferences'
import api from './lib/api'

import { onNews } from './lib/notifications'
import { queries } from './lib/query'

vi.mock('./lib/live', () => ({ connectLive: vi.fn(() => () => {}) }))

let server
let items
let down
const make = (id, changes) => ({
  id,
  type: 'TASK',
  category: 'shop-orders',
  app: 'admin',
  title: `Order ${id}`,
  message: 'Ready to pack.',
  actionUrl: `/orders/${id}`,
  actor: { name: 'Asha Rao', avatarUrl: null },
  isRead: false,
  createdAt: new Date().toISOString(),
  ...changes,
})
const unread = () => items.filter((n) => !n.isRead).length
const ok = (data) => [200, { data }]

beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function () {
    this.open = true
  }
  HTMLDialogElement.prototype.close ??= function () {
    this.open = false
  }
})
beforeEach(() => {
  down = false
  items = [make('1'), make('2', { isRead: true }), make('3')]
  server = new MockAdapter(api)
  server.onGet('/notifications/unread-count').reply(() => ok({ unread: unread() }))
  server.onGet('/notifications').reply(({ params }) => {
    if (down) return [500]
    const found = items.filter((n) => !params.status || n.isRead === (params.status === 'read'))
    return ok({
      items: found,
      unread: unread(),
      pagination: { page: 1, limit: 20, total: found.length, totalPages: 1, hasNext: false, hasPrev: false },
    })
  })
  server.onPatch('/notifications/read-all').reply(() => {
    items = items.map((n) => ({ ...n, isRead: true }))
    return ok({ unread: 0 })
  })
  server.onPatch(/\/notifications\/\d\/(un)?read/).reply(({ url }) => {
    const [, id, un] = /(\d)\/(un)?read/.exec(url)
    items = items.map((n) => (n.id === id ? { ...n, isRead: !un } : n))
    return ok({ unread: unread() })
  })
  server.onDelete('/notifications').reply(() => {
    items = []
    return ok({ unread: 0 })
  })
  server.onDelete(/\/notifications\/\d/).reply(({ url }) => {
    items = items.filter((n) => !url.endsWith(n.id))
    return ok({ unread: unread() })
  })
})
afterEach(() => {
  act(() => toast.remove())
  cleanup()
  queries.clear()
  server.restore()
})

const Where = () => <p data-testid="where">{useLocation().pathname}</p>
const show = (element) =>
  render(
    <MemoryRouter>
      <Notifications />
      <Where />
      <Routes>
        <Route path="*" element={element} />
      </Routes>
    </MemoryRouter>,
  )
const bell = (name) => screen.findByRole('button', { name, hidden: true })
// jsdom has no popover: tell the panel it was opened, as a browser does.
const openBell = async () => {
  const panel = document.getElementById('notification-panel')
  fireEvent(panel, Object.assign(new Event('toggle'), { newState: 'open' }))
  await screen.findByText('Order 1')
  return panel
}

const choose = async (title, action) => {
  fireEvent.click(await screen.findByRole('button', { name: `Options: ${title}` }))
  fireEvent.click(await screen.findByRole('menuitem', { name: action, hidden: true }))
}

it('counts what is unread, and new ones without a reload', async () => {
  show(<NotificationBell todo={{ toPack: 4 }} />)
  await bell('Notifications: 2 unread')
  const panel = await openBell()
  expect(panel.textContent).toContain('4 to pack')
  const fresh = make('4', { title: 'New order: ₹5,998' })
  items = [fresh, ...items]
  act(() => onNews({ type: 'notification', unread: 3, notification: fresh }))
  await bell('Notifications: 3 unread')
  await waitFor(() => expect(within(panel).getByText('New order: ₹5,998')).toBeTruthy())
  // The open bell shows it: no message on top.
  expect(screen.getAllByText('New order: ₹5,998')).toHaveLength(1)
})

it('says what happened, with a way to it, while the bell is closed', async () => {
  show(<NotificationBell />)
  await bell('Notifications: 2 unread')
  act(() => onNews({ type: 'notification', unread: 3, notification: items[0] }))
  fireEvent.click(await screen.findByRole('link', { name: 'Open' }))
  expect(screen.getByTestId('where').textContent).toBe('/orders/1')
  await waitFor(() => expect(items[0].isRead).toBe(true))
})

it('leaves the news about their own purchases to the shop', async () => {
  show(<NotificationBell />)
  await bell('Notifications: 2 unread')
  const own = make('4', { app: 'shop', title: 'Order confirmed' })
  act(() => onNews({ type: 'notification', unread: 9, unreadIn: { shop: 6, admin: 3 }, notification: own }))
  await bell('Notifications: 3 unread')
  expect(screen.queryByText('Order confirmed')).toBeNull()
  expect(server.history.get.every(({ params }) => params.app === 'admin')).toBe(true)
})

it('puts those of today apart from earlier ones', async () => {
  items = [make('1'), make('2', { createdAt: '2026-01-05T08:00:00Z' })]
  show(<NotificationCenter />)
  const today = await screen.findByRole('region', { name: 'Today' })
  expect(within(today).queryByText('Order 2')).toBeNull()
  within(screen.getByRole('region', { name: 'Earlier' })).getByText('Order 2')
})

it('opens what it is about and marks it as read', async () => {
  show(<NotificationBell />)
  await openBell()
  fireEvent.click(screen.getByText('Order 1'))
  expect(screen.getByTestId('where').textContent).toBe('/orders/1')
  await bell('Notifications: 1 unread')
  expect(items[0].isRead).toBe(true)
})

it('moves through the bell with the arrow keys', async () => {
  show(<NotificationBell />)
  const panel = await openBell()
  fireEvent.keyDown(panel, { key: 'ArrowDown' })
  expect(document.activeElement.textContent).toContain('Order 1')
  fireEvent.keyDown(panel, { key: 'End' })
  expect(document.activeElement.textContent).toBe('See all notifications')
})

it('marks as unread, marks all as read and deletes one', async () => {
  show(<NotificationCenter />)
  await choose('Order 2', 'Mark as unread')
  await waitFor(() => expect(unread()).toBe(3))
  fireEvent.click(screen.getByRole('button', { name: 'Mark all as read' }))
  await waitFor(() => expect(unread()).toBe(0))
  await choose('Order 1', 'Delete')
  await waitFor(() => expect(screen.queryByText('Order 1')).toBeNull())
  expect(items).toHaveLength(2)
})

it('takes a change back when the server refuses it', async () => {
  server.onDelete(/\/notifications\/\d/).reply(500)
  show(<NotificationCenter />)
  await choose('Order 1', 'Delete')
  await screen.findByText('Could not delete the notification')
  expect(screen.getByText('Order 1')).toBeTruthy()
})

it('clears only after asking', async () => {
  show(<NotificationCenter />)
  await screen.findByText('Order 1')
  fireEvent.click(screen.getByRole('button', { name: 'Clear all' }))
  const dialog = document.querySelector('dialog')
  expect(dialog.textContent).toContain('cannot be undone')
  expect(items).toHaveLength(3)
  fireEvent.click(within(dialog).getByRole('button', { name: 'Clear all', hidden: true }))
  await screen.findByText('No notifications yet')
})

it('says so when the list cannot be loaded, and tries again', async () => {
  down = true
  show(<NotificationCenter />)
  const again = await screen.findByRole('button', { name: 'Try again' })
  down = false
  fireEvent.click(again)
  await screen.findByText('Order 1')
})

it('saves a preference, and puts it back when that fails', async () => {
  const saved = {
    inApp: true,
    email: true,
    emailVerified: true,
    categories: [
      { id: 'stock', label: 'Stock', hint: '', locked: false, inApp: true, email: true },
      { id: 'account', label: 'Account', hint: '', locked: true, inApp: true, email: true },
    ],
  }
  server.onGet('/notifications/preferences').reply(200, { data: saved })
  server.onPatch('/notifications/preferences').replyOnce(500)
  show(<NotificationPreferences />)
  const box = await screen.findByLabelText('Stock: by email')
  expect(screen.getByLabelText('Account: by email').disabled).toBe(true)
  fireEvent.click(box)
  await screen.findByText('Could not save the notification settings')
  expect(screen.getByLabelText('Stock: by email').checked).toBe(true)
  expect(JSON.parse(server.history.patch[0].data)).toEqual({ categories: [{ id: 'stock', email: false }] })
})

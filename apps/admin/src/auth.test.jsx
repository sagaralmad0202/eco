import { afterEach, beforeEach, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import MockAdapter from 'axios-mock-adapter'
import { MemoryRouter } from 'react-router-dom'
import App from './App'
import api, { refreshClient, setAccessToken } from './lib/api'
import { AuthProvider } from './lib/auth'

let server
let refreshServer
const admin = {
  id: 'u1',
  fullName: 'Asha Rao',
  email: 'admin@example.test',
  role: 'ADMIN',
}

beforeEach(() => {
  window.scrollTo = () => {}
  HTMLDialogElement.prototype.showModal ??= function showModal() {}
  HTMLDialogElement.prototype.close ??= function close() {}
  server = new MockAdapter(api)
  refreshServer = new MockAdapter(refreshClient)
  refreshServer.onPost('/auth/refresh').reply(401)
  server.onGet('/auth/me').reply(401)
  setAccessToken(null)
})
afterEach(cleanup)

const open = (path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AuthProvider>
        <App />
      </AuthProvider>
    </MemoryRouter>,
  )
const signIn = async () => {
  fireEvent.change(await screen.findByLabelText('Email'), {
    target: { value: 'someone@example.test' },
  })
  fireEvent.change(screen.getByLabelText('Password'), {
    target: { value: 'secret-1' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
}

it('asks for a sign-in, then opens the page that was wanted', async () => {
  server.onPost('/auth/login').reply(200, { data: { user: admin, accessToken: 't1' } })
  server.onGet('/admin/coupons').reply(200, {
    data: { items: [], pagination: { page: 1, limit: 20, total: 0 } },
  })
  open('/coupons')
  await signIn()
  expect(await screen.findByText('No coupons yet')).toBeTruthy()
  expect(server.history.get.at(-1).headers.Authorization).toBe('Bearer t1')
})

it('turns a customer away and signs them out', async () => {
  server.onPost('/auth/login').reply(200, {
    data: { user: { ...admin, role: 'CUSTOMER' }, accessToken: 't1' },
  })
  server.onPost('/auth/logout').reply(200, { data: null })
  open('/')
  await signIn()
  expect((await screen.findByRole('alert')).textContent).toMatch(/not an eco admin/)
  await waitFor(() => expect(server.history.post.map((r) => r.url)).toContain('/auth/logout'))
  expect(server.history.get.some((r) => r.url.startsWith('/admin'))).toBe(false)
})

it('renews an expired session once and repeats the request', async () => {
  refreshServer.reset()
  refreshServer.onPost('/auth/refresh').reply(200, { data: { accessToken: 't2' } })
  server.onGet('/x').replyOnce(401).onGet('/x').reply(200, { data: 'ok' })
  server.onGet('/y').replyOnce(401).onGet('/y').reply(200, { data: 'ok' })
  expect(await Promise.all([api.get('/x'), api.get('/y')])).toEqual(['ok', 'ok'])
  expect(refreshServer.history.post).toHaveLength(1)
})

it('does not take a wrong password for an expired session', async () => {
  refreshServer.reset()
  server.onPost('/auth/change-password').reply(401, { error: { code: 'WRONG_PASSWORD', message: 'Wrong' } })
  await expect(api.post('/auth/change-password', {})).rejects.toMatchObject({ status: 401, message: 'Wrong' })
  expect(server.history.post).toHaveLength(1)
  expect(refreshServer.history.post).toHaveLength(0)
})

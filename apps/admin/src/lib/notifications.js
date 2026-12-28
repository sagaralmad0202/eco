// The admin's notifications: what the server has, kept by TanStack Query, and
// the changes to it. A change shows at once and is taken back if the server
// refuses it. (The small messages in the corner are lib/notify.js.)
import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import api, { API_BASE_URL } from './api'
import { connectLive } from './live'
import { notify } from './notify'
import { queries, request } from './query'

export const LIST = '/notifications'
const COUNT = '/notifications/unread-count'
// An admin who also shops reads about their own orders in the shop, not here.
export const APP = { app: 'admin' }
const own = { params: APP }
const COUNT_KEY = request(COUNT, APP).queryKey

// Without the live connection the count is asked for every minute. With it,
// now and then, in case a message was lost on the way.
const CHECK_MS = 60_000
const CHECK_LIVE_MS = 5 * 60_000
let live = false

export function useUnread() {
  const { data } = useQuery({ ...request(COUNT, APP), refetchInterval: () => (live ? CHECK_LIVE_MS : CHECK_MS) }, queries)
  return data?.unread ?? 0
}

const setUnread = (unread) => queries.setQueryData(COUNT_KEY, { unread: Math.max(0, unread) })
const loadAgain = () => queries.invalidateQueries({ queryKey: [LIST] })

// -------------------------------- changes --------------------------------

/** `edit` changes one notification, or returns null to take it off the list. */
async function change({ edit, unread, send, failed }) {
  await queries.cancelQueries({ queryKey: [LIST] })
  const lists = queries.getQueriesData({ queryKey: [LIST] })
  const countBefore = queries.getQueryData(COUNT_KEY)
  queries.setQueriesData({ queryKey: [LIST] }, (list) => list && { ...list, items: list.items.map(edit).filter(Boolean) })
  setUnread(unread(countBefore?.unread ?? 0))
  try {
    const answer = await send()
    setUnread(answer.unread)
    loadAgain()
    return true
  } catch (error) {
    lists.forEach(([key, data]) => queries.setQueryData(key, data))
    queries.setQueryData(COUNT_KEY, countBefore)
    notify.error(failed, error.message)
    return false
  }
}

const only = (id, edit) => (item) => (item.id === id ? edit(item) : item)

export const setRead = (item, isRead) =>
  item.isRead === isRead
    ? Promise.resolve(true)
    : change({
        edit: only(item.id, (n) => ({ ...n, isRead })),
        unread: (n) => n + (isRead ? -1 : 1),
        send: () => api.patch(`${LIST}/${item.id}/${isRead ? 'read' : 'unread'}`, undefined, own),
        failed: 'Could not change the notification',
      })

export const markAllRead = () =>
  change({
    edit: (n) => ({ ...n, isRead: true }),
    unread: () => 0,
    send: () => api.patch(`${LIST}/read-all`, undefined, own),
    failed: 'Could not mark them as read',
  })

export const remove = (item) =>
  change({
    edit: only(item.id, () => null),
    unread: (n) => n - (item.isRead ? 0 : 1),
    send: () => api.delete(`${LIST}/${item.id}`, own),
    failed: 'Could not delete the notification',
  })

export const clearAll = () =>
  change({
    edit: () => null,
    unread: () => 0,
    send: () => api.delete(LIST, own),
    failed: 'Could not clear the notifications',
  })

// ---------------------------------- live ----------------------------------

const TONES = { SUCCESS: 'success', WARNING: 'warning', ERROR: 'error' }
// What the server's news makes out of date. Lists only: a form that somebody is
// filling in must not load again under their hands.
const TOUCHED = ['/admin/todo', '/admin/orders', '/admin/payments', '/admin/stock', '/admin/messages', '/admin/reviews']

export function onNews(message) {
  setUnread(message.unreadIn?.admin ?? message.unread)
  loadAgain()
  if (message.type !== 'notification') return // read or deleted in another tab
  if (message.notification.app === 'shop') return // the shop shows that one
  queries.invalidateQueries({ predicate: ({ queryKey }) => TOUCHED.includes(queryKey[0]) })
  const { notification } = message
  // Only the tab somebody is looking at speaks up.
  if (document.visibilityState === 'hidden') return
  if (document.querySelector('#notification-panel[data-open]')) return // the open bell shows it
  notify.news(TONES[notification.type] ?? 'info', notification.title, notification.message, notification)
}

/** Listens for as long as an admin is signed in. */
export function useLiveNotifications() {
  useEffect(() => {
    const address = new URL(`${API_BASE_URL}${LIST}/live`, window.location.origin)
    address.protocol = address.protocol === 'https:' ? 'wss:' : 'ws:'
    let lostBefore = false
    const stop = connectLive({
      getTicket: () => api.post(`${LIST}/live-ticket`),
      address: address.href,
      onMessage: onNews,
      onChange: (now) => {
        live = now
        // What happened while nobody was listening.
        if (now && lostBefore) queries.invalidateQueries({ predicate: ({ queryKey }) => queryKey[0].startsWith(LIST) })
        if (!now) lostBefore = true
      },
    })
    return () => {
      stop()
      live = false
    }
  }, [])
}

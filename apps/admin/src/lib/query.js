// Keeps what the server answered, so a page seen before opens at once and is
// checked for changes in the background. In memory only: the answers hold
// customers' details, so nothing is written to the browser's storage.
import { QueryClient } from '@tanstack/react-query'
import api, { SAVED } from './api'

export const FRESH_MS = 30_000

export const queries = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: FRESH_MS, // after this, opening a page or coming back to the tab checks again
      gcTime: 30 * 60_000,
      retry: false, // the page offers "Try again"
      networkMode: 'always',
    },
  },
})

queries.mount() // notices when the admin comes back to the tab

export const request = (path, params) => ({
  queryKey: [path, params ?? {}],
  queryFn: ({ signal }) => api.get(path, { params, signal }),
})

/** Loads an answer before it is needed. Does nothing while a fresh one is there. */
export const preload = (path, params) => queries.prefetchQuery(request(path, params))

const kind = (path) => path.replace(/^\/admin/, '').split('/')[1]

// Something was saved. What is on screen loads again now. Other lists and records
// of the same kind are forgotten, so an admin never sees them without the change;
// the latest few are loaded again ahead of time. The rest (counts, dashboard) is
// checked when it is opened.
window.addEventListener(SAVED, ({ detail: path }) => {
  // A question to the assistant is sent like a change, but saves nothing.
  // Notifications look after their own (lib/notifications.js).
  if (/^\/(auth|upload)\/|^\/notifications|^\/admin\/assistant$/.test(path)) return
  const cache = queries.getQueryCache()
  const hidden = cache
    .findAll({ type: 'inactive', predicate: ({ queryKey }) => kind(queryKey[0]) === kind(path) })
    .sort((a, b) => b.state.dataUpdatedAt - a.state.dataUpdatedAt)
  hidden.forEach((query) => cache.remove(query))
  const onScreen = ({ queryKey }) => kind(queryKey[0]) === kind(path) || queryKey[0] === '/admin/todo'
  queries.invalidateQueries({ predicate: (query) => !onScreen(query), refetchType: 'none' })
  queries.invalidateQueries({ predicate: onScreen })
  // A record that was just deleted would only answer "not found".
  const lists = hidden.filter(({ queryKey }) => queryKey[0] === `/admin/${kind(path)}`)
  lists.slice(0, 3).forEach(({ queryKey }) => preload(...queryKey))
})

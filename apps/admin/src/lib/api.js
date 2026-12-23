// The one HTTP client. The access token is kept in memory only (never in
// localStorage); the refresh token lives in an httpOnly cookie the page cannot
// read. A 401 refreshes the session once and repeats the request.
import axios from 'axios'

const CONFIGURED = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api'
export const API_BASE_URL = import.meta.env.DEV
  ? new URL(CONFIGURED, window.location.origin).pathname.replace(/\/$/, '')
  : CONFIGURED

const defaults = {
  baseURL: API_BASE_URL,
  timeout: 30_000,
  withCredentials: true,
  headers: { 'X-Requested-With': 'XMLHttpRequest' },
}
const api = axios.create(defaults)
export const refreshClient = axios.create(defaults) // no interceptors, so it cannot loop

export const SAVED = 'eco-admin-saved'

let accessToken = null
let refreshing = null
let onSessionEnd = () => {}

export const setAccessToken = (token) => {
  accessToken = token || null
}
export const setSessionEndHandler = (handler) => {
  onSessionEnd = handler
}

export class ApiError extends Error {
  constructor(message, { status, fields = [] } = {}) {
    super(message)
    this.status = status
    this.fields = fields // [{ field: "variants.0.price", message }]
  }
}

/** The page is newer than the server it talks to, so an address or a field is missing. */
export const OLD_SERVER = 'The server is running an older version than this page. Restart it, then try again.'

function toApiError(error) {
  const status = error.response?.status
  const body = error.response?.data
  if (!error.response) {
    return new ApiError(
      error.code === 'ECONNABORTED'
        ? 'The server took too long to answer. Try again.'
        : 'The server cannot be reached. Check that it is running, then try again.',
    )
  }
  const fields = Array.isArray(body?.details) ? body.details : []
  const message =
    (body?.error?.code === 'ROUTE_NOT_FOUND' && OLD_SERVER) ||
    (status === 422 && fields.length === 1 && fields[0].message) ||
    (status === 422 && 'Some details need fixing.') ||
    body?.error?.message ||
    body?.message ||
    (status >= 500 ? 'The server had a problem. Try again in a moment.' : 'That did not work. Try again.')
  return new ApiError(message, { status, fields })
}

function refresh() {
  refreshing ??= refreshClient
    .post('/auth/refresh', {})
    .then((res) => setAccessToken(res.data?.data?.accessToken))
    .finally(() => {
      refreshing = null
    })
  return refreshing
}

const NO_REFRESH = ['/auth/login', '/auth/refresh', '/auth/logout']

api.interceptors.request.use((config) => {
  if (accessToken) config.headers.Authorization = `Bearer ${accessToken}`
  return config
})

api.interceptors.response.use(
  (response) => {
    const renewed = response.headers?.['x-access-token']
    if (renewed) setAccessToken(renewed)
    // Something was saved, so what was loaded before may be out of date (see query.js).
    if (response.config.method !== 'get') {
      window.dispatchEvent(new CustomEvent(SAVED, { detail: response.config.url }))
    }
    return response.data?.data
  },
  async (error) => {
    if (axios.isCancel(error)) throw error
    const { config, response } = error
    if (response?.status === 401 && !config._retried && !NO_REFRESH.some((p) => config.url.includes(p))) {
      try {
        await refresh()
      } catch (refreshError) {
        if ([400, 401, 403].includes(refreshError.response?.status)) {
          setAccessToken(null)
          onSessionEnd()
          throw toApiError(error)
        }
        throw toApiError(refreshError)
      }
      return api({ ...config, _retried: true })
    }
    throw toApiError(error)
  },
)

export default api

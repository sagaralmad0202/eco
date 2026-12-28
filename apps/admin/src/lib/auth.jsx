import { createContext, use, useEffect, useState } from 'react'
import api, { setAccessToken, setSessionEndHandler } from './api'
import { prepare } from './pages'
import { queries } from './query'

const AuthContext = createContext(null)
// eslint-disable-next-line react-refresh/only-export-components
export const useAuth = () => use(AuthContext)

// Only says that an admin was signed in here, so the first page can be asked for early.
const WAS_IN = 'eco-admin-was-in'
const remember = (signedIn) => {
  try {
    if (signedIn) localStorage.setItem(WAS_IN, '1')
    else localStorage.removeItem(WAS_IN)
  } catch {
    // Storage is switched off: the first page simply waits for the session.
  }
}
const wasSignedIn = () => {
  try {
    return localStorage.getItem(WAS_IN) === '1'
  } catch {
    return false
  }
}

// A server that was asleep usually starts within a minute, but it has taken more than three.
const PATIENCE = 240_000

const NOT_ADMIN = 'This account is not an eco admin. Sign in with an admin account.'

export function AuthProvider({ children }) {
  // undefined = still checking, null = signed out
  const [user, setUser] = useState(undefined)
  const [problem, setProblem] = useState(null) // why that is still not known
  const [attempt, setAttempt] = useState(1)

  const signedIn = (admin) => {
    remember(true)
    setProblem(null)
    setUser(admin)
  }
  const signedOut = () => {
    remember(false)
    // Whoever signs in next must not see what this admin loaded.
    queries.clear()
    setUser(null)
  }

  useEffect(() => {
    setSessionEndHandler(signedOut)
    // Asked for together with the session, not after it.
    if (wasSignedIn()) prepare(window.location.href)
    api
      .get('/auth/me', { _patience: PATIENCE })
      .then((data) => (data.user.role === 'ADMIN' ? signedIn(data.user) : signedOut()))
      // Only the server can say that nobody is signed in. No answer does not mean that.
      .catch((error) => (error.status >= 400 && error.status < 429 ? signedOut() : setProblem(error)))
  }, [attempt])

  const accept = async (request) => {
    const session = await request
    setAccessToken(session.accessToken)
    if (session.user.role !== 'ADMIN') {
      await api.post('/auth/logout', {}).catch(() => {})
      setAccessToken(null)
      throw new Error(NOT_ADMIN)
    }
    signedIn(session.user)
  }

  const value = {
    user,
    problem,
    checkAgain: () => {
      setProblem(null)
      setAttempt(attempt + 1)
    },
    updateUser: (changes) => setUser((current) => ({ ...current, ...changes })),
    login: (email, password) => accept(api.post('/auth/login', { email, password })),
    logout: async () => {
      await api.post('/auth/logout', {})
      setAccessToken(null)
      signedOut()
    },
  }
  return <AuthContext value={value}>{children}</AuthContext>
}

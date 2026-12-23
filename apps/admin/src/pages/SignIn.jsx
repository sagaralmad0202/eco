import { EyeInvisibleOutlined, EyeOutlined } from '@ant-design/icons'
import { useEffect, useState } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import { SwingTag } from '../components/SwingTag'
import { Button, IconButton, TextField } from '../components/ui'
import api from '../lib/api'
import { useAuth } from '../lib/auth'

const HEADLINE = 'Orders, products and customers in one place.'

function Password() {
  const [visible, setVisible] = useState(false)
  const [caps, setCaps] = useState(false)
  const readCaps = (event) => setCaps(event.getModifierState?.('CapsLock') ?? false)
  return (
    <div className="relative">
      <TextField
        label="Password"
        name="password"
        type={visible ? 'text' : 'password'}
        autoComplete="current-password"
        required
        hint={caps ? 'Caps Lock is on.' : undefined}
        onKeyDown={readCaps}
        onKeyUp={readCaps}
        style={{ paddingRight: 48, height: 48 }}
      />
      <IconButton
        icon={visible ? EyeInvisibleOutlined : EyeOutlined}
        label={visible ? 'Hide password' : 'Show password'}
        onClick={() => setVisible(!visible)}
        className="absolute top-7.5 right-1"
      />
    </div>
  )
}

export default function SignIn() {
  const { user, login } = useAuth()
  const location = useLocation()
  const [mode, setMode] = useState('sign-in') // 'forgot', then 'sent'
  const [email, setEmail] = useState('')
  const [error, setError] = useState('')
  const [failures, setFailures] = useState(0)
  const [busy, setBusy] = useState(false)
  const [turned, setTurned] = useState(false)
  useEffect(() => {
    document.title = 'Sign in · eco admin'
  }, [])

  if (user) return <Navigate to={location.state?.from ?? '/'} replace />

  const forgot = mode === 'forgot'
  const change = (next) => {
    setMode(next)
    setError('')
    setTurned(false)
  }
  const submit = async (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      if (forgot) {
        await api.post('/auth/forgot-password', { email: email.trim() })
        change('sent')
      } else {
        await login(email.trim(), form.get('password'))
      }
    } catch (err) {
      setError(err.message)
      setFailures((n) => n + 1)
    }
    setBusy(false)
  }

  return (
    <div className="flex min-h-dvh flex-col bg-surface lg:grid lg:grid-cols-[1fr_1.1fr]">
      <aside className="relative flex h-60 shrink-0 justify-center overflow-hidden bg-showcase text-on-showcase lg:order-last lg:m-3 lg:h-auto lg:rounded-[28px]">
        <SwingTag turned={turned} nudge={failures} />
        <p className="absolute bottom-10 left-10 hidden max-w-lg text-4xl/11 font-semibold tracking-tight lg:block [@media(max-height:760px)]:hidden">
          {HEADLINE.split(' ').map((word, i) => (
            <span
              key={i}
              className="inline-block animate-rise whitespace-pre"
              style={{ animationDelay: `${160 + i * 40}ms` }}
            >
              {word}{' '}
            </span>
          ))}
        </p>
      </aside>
      <main className="flex flex-1 items-start justify-center px-5 py-9 sm:py-12 lg:items-center">
        <div key={mode} className="stagger w-full max-w-sm">
          <h1 className="text-[32px]/10 font-semibold tracking-tight">
            {mode === 'sign-in' ? 'Sign in to the admin' : forgot ? 'Reset your password' : 'Check your email'}
          </h1>
          <p className="mt-2 mb-7 text-fg-secondary">
            {mode === 'sign-in'
              ? 'Use your eco admin account.'
              : forgot
                ? 'We will email you a link to choose a new one.'
                : `If ${email.trim()} has an account, a link to choose a new password is on its way.`}
          </p>
          {mode === 'sent' ? (
            <Button className="h-12 w-full" onClick={() => change('sign-in')}>
              Back to sign in
            </Button>
          ) : (
            <div>
              {error && (
                <p
                  key={failures}
                  role="alert"
                  className="mb-4 animate-shake rounded-input bg-danger-surface px-4 py-3 text-danger"
                >
                  {error}
                </p>
              )}
              <form onSubmit={submit} className="space-y-4">
                <TextField
                  label="Email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  required
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  style={{ height: 48 }}
                />
                {!forgot && (
                  <div onFocus={(e) => setTurned(e.target.name === 'password')} onBlur={() => setTurned(false)}>
                    <Password />
                  </div>
                )}
                <Button type="submit" variant="primary" busy={busy} className="mt-2 h-12 w-full text-base">
                  {busy ? (forgot ? 'Sending…' : 'Signing in…') : forgot ? 'Email me a link' : 'Sign in'}
                </Button>
              </form>
              <div className="mt-4 text-center">
                <Button variant="quiet" onClick={() => change(forgot ? 'sign-in' : 'forgot')}>
                  {forgot ? 'Back to sign in' : 'Forgot your password?'}
                </Button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}

import { CheckCircleFilled, MinusCircleFilled } from '@ant-design/icons'
import { useState } from 'react'
import { notify } from '../lib/notify'
import { Avatar, Button, Card, Loaded, PageHeader, SelectField, TextField } from '../components/ui'
import api, { setAccessToken } from '../lib/api'
import { useAuth } from '../lib/auth'
import { today } from '../lib/format'
import { useApi } from '../lib/useApi'

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']

function Profile({ profile, onSaved }) {
  const { updateUser } = useAuth()
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(null)

  const accept = (user) => {
    onSaved({ user })
    updateUser({ fullName: user.fullName, avatarUrl: user.avatarUrl })
  }
  const submit = async (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy('form')
    setErrors({})
    try {
      const { user } = await api.patch('/users/me/profile', {
        fullName: form.get('fullName'),
        phone: form.get('phone'),
        gender: form.get('gender') || null,
        dateOfBirth: form.get('dateOfBirth') || null,
      })
      accept(user)
      notify.success('Profile saved')
    } catch (error) {
      setErrors(Object.fromEntries(error.fields?.map((f) => [f.field, f.message]) ?? []))
      if (!error.fields?.length) notify.error('Could not save the profile', error.message)
    }
    setBusy(null)
  }
  const upload = async (event) => {
    const file = event.target.files[0]
    event.target.value = ''
    if (!file) return
    if (!PHOTO_TYPES.includes(file.type)) {
      notify.warning('Photo not added', 'Choose a JPEG, PNG or WebP photo.')
      return
    }
    const body = new FormData()
    body.append('avatar', file)
    setBusy('photo')
    try {
      const { user } = await api.post('/users/me/avatar', body, {
        timeout: 60_000,
      })
      accept(user)
      notify.success('Photo saved')
    } catch (error) {
      notify.error('Could not save the photo', error.message)
    }
    setBusy(null)
  }

  return (
    <Card title="Profile update">
      <div className="mb-6 flex items-center gap-4">
        <Avatar user={profile} className="size-20 text-2xl" />
        <label className="inline-flex h-10 cursor-pointer items-center rounded-md bg-action px-4 font-medium text-on-action focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus hover:bg-action-pressed">
          {busy === 'photo' ? 'Uploading…' : 'Change photo'}
          <input type="file" accept={PHOTO_TYPES.join()} className="sr-only" disabled={Boolean(busy)} onChange={upload} />
        </label>
      </div>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Full name"
          name="fullName"
          required
          minLength={2}
          maxLength={100}
          autoComplete="name"
          defaultValue={profile.fullName}
          error={errors.fullName}
        />
        <TextField label="Email" value={profile.email} disabled readOnly hint="You sign in with this email." />
        <TextField
          label="Phone"
          name="phone"
          type="tel"
          autoComplete="tel"
          defaultValue={profile.phone ?? ''}
          error={errors.phone}
        />
        <SelectField label="Gender" name="gender" defaultValue={profile.gender ?? ''} error={errors.gender}>
          <option value="">Not given</option>
          <option>Male</option>
          <option>Female</option>
          <option>Other</option>
        </SelectField>
        <TextField
          label="Birthday"
          name="dateOfBirth"
          type="date"
          max={today()}
          defaultValue={profile.dateOfBirth ?? ''}
          error={errors.dateOfBirth}
        />
        <div className="flex justify-end sm:col-span-2">
          <Button type="submit" variant="primary" busy={busy === 'form'}>
            {busy === 'form' ? 'Saving…' : 'Save profile'}
          </Button>
        </div>
      </form>
    </Card>
  )
}

function Security() {
  const [next, setNext] = useState('')
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const rules = [
    ['At least 8 characters', next.length >= 8],
    ['A letter', /[a-zA-Z]/.test(next)],
    ['A number', /[0-9]/.test(next)],
  ]
  const submit = async (event) => {
    event.preventDefault()
    const formElement = event.currentTarget
    const form = new FormData(formElement)
    if (form.get('confirm') !== next) {
      setErrors({ confirm: 'The two new passwords are not the same' })
      return
    }
    setBusy(true)
    setErrors({})
    try {
      const { accessToken } = await api.post('/auth/change-password', {
        currentPassword: form.get('currentPassword'),
        newPassword: next,
      })
      setAccessToken(accessToken)
      formElement.reset()
      setNext('')
      notify.success('Password changed', 'Other devices were signed out.')
    } catch (error) {
      const fields = Object.fromEntries(error.fields?.map((f) => [f.field, f.message]) ?? [])
      setErrors(error.status === 401 ? { currentPassword: error.message } : fields)
      if (error.status !== 401 && !error.fields?.length) notify.error('Could not change the password', error.message)
    }
    setBusy(false)
  }
  return (
    <Card title="Change password">
      <form onSubmit={submit} className="space-y-4">
        <TextField
          label="Current password"
          name="currentPassword"
          type="password"
          autoComplete="current-password"
          required
          error={errors.currentPassword}
        />
        <TextField
          label="New password"
          name="newPassword"
          type="password"
          autoComplete="new-password"
          required
          maxLength={128}
          value={next}
          onChange={(e) => setNext(e.target.value)}
          error={errors.newPassword}
        />
        <ul className="space-y-1 text-[13px]">
          {rules.map(([text, met]) => (
            <li key={text} className={`flex items-center gap-2 ${met ? 'text-success' : 'text-fg-secondary'}`}>
              {met ? (
                <CheckCircleFilled className="size-4" aria-hidden />
              ) : (
                <MinusCircleFilled className="size-4" aria-hidden />
              )}
              {text}
              <span className="sr-only">{met ? ' (done)' : ' (still needed)'}</span>
            </li>
          ))}
        </ul>
        <TextField
          label="New password again"
          name="confirm"
          type="password"
          autoComplete="new-password"
          required
          error={errors.confirm}
        />
        <p className="text-[13px] text-fg-secondary">Your other devices will be signed out.</p>
        <div className="flex justify-end">
          <Button type="submit" variant="primary" busy={busy} disabled={!rules.every(([, met]) => met)}>
            {busy ? 'Saving…' : 'Change password'}
          </Button>
        </div>
      </form>
    </Card>
  )
}

function Me({ profile }) {
  return (
    <Card title="Profile">
      <div className="flex flex-col items-center py-2 text-center">
        <Avatar user={profile} className="size-24 text-3xl" />
        <p className="mt-3 text-lg/7 font-semibold break-words">{profile.fullName}</p>
        <p className="break-all text-fg-secondary">{profile.email}</p>
        {profile.phone && <p className="text-fg-secondary">{profile.phone}</p>}
        <p className="mt-2 rounded-md bg-mint px-2.5 py-0.5 text-[13px] font-medium text-fg-accent">Admin</p>
      </div>
    </Card>
  )
}

export default function Account() {
  const state = useApi('/users/me/profile', undefined, { form: true })
  return (
    <>
      <PageHeader title="Account & settings" heading="About you" />
      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <div className="grid min-w-0 gap-5">
          {state.data && <Me profile={state.data.user} />}
          <Security />
        </div>
        <div className="min-w-0">
          <Loaded state={state}>{({ user }) => <Profile profile={user} onSaved={state.setData} />}</Loaded>
        </div>
      </div>
    </>
  )
}

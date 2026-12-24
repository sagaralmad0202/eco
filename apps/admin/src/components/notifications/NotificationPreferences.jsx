import { useState } from 'react'
import api from '../../lib/api'
import { APP } from '../../lib/notifications'
import { notify } from '../../lib/notify'
import { useApi } from '../../lib/useApi'
import { Card, LoadError, Skeleton, Switch } from '../ui'

const PATH = '/notifications/preferences'

/** What to be told about, in the admin and by email. Saved as soon as it is switched. */
export function NotificationPreferences() {
  const state = useApi(PATH, APP, { form: true })
  const [busy, setBusy] = useState(false)
  const saved = state.data

  const save = async (changes, shown) => {
    setBusy(true)
    state.setData(shown)
    try {
      state.setData(await api.patch(PATH, changes, { params: APP }))
    } catch (error) {
      state.setData(saved)
      notify.error('Could not save the notification settings', error.message)
    }
    setBusy(false)
  }
  const setMain = (channel) => (on) => save({ [channel]: on }, { ...saved, [channel]: on })
  const setOne = (id, channel) => (event) => {
    const on = event.target.checked
    save(
      { categories: [{ id, [channel]: on }] },
      { ...saved, categories: saved.categories.map((c) => (c.id === id ? { ...c, [channel]: on } : c)) },
    )
  }

  return (
    <Card title="Notifications">
      {state.error ? (
        <LoadError error={state.error} onRetry={state.reload} />
      ) : !saved ? (
        <div role="status" className="space-y-3">
          <span className="sr-only">Loading</span>
          <Skeleton className="h-10" />
          <Skeleton className="h-10" />
          <Skeleton className="h-40" />
        </div>
      ) : (
        <>
          <div className="space-y-4 border-b border-line pb-5">
            <Switch
              label="In the admin"
              hint="On the bell, as soon as something happens"
              checked={saved.inApp}
              disabled={busy}
              onChange={setMain('inApp')}
            />
            <Switch
              label="By email"
              hint={saved.emailVerified ? 'To the address you sign in with' : 'Confirm your email address first'}
              checked={saved.email && saved.emailVerified}
              disabled={busy || !saved.emailVerified}
              onChange={setMain('email')}
            />
          </div>
          <table className="mt-2 w-full">
            <thead>
              <tr className="text-xs text-fg-tertiary">
                <th scope="col" className="py-2 text-left font-normal">
                  Tell me about
                </th>
                <th scope="col" className="w-16 font-normal">
                  Admin
                </th>
                <th scope="col" className="w-16 font-normal">
                  Email
                </th>
              </tr>
            </thead>
            <tbody>
              {saved.categories.map((c) => (
                <tr key={c.id} className="border-t border-line">
                  <th scope="row" className="py-2.5 pr-3 text-left font-normal">
                    <span className="block text-sm font-medium">{c.label}</span>
                    <span className="block text-xs text-fg-tertiary">{c.hint}</span>
                  </th>
                  {['inApp', 'email'].map((channel) => (
                    <td key={channel} className="p-0 text-center">
                      <label className="grid h-11 cursor-pointer place-items-center has-disabled:cursor-default">
                        <input
                          type="checkbox"
                          className="size-5 accent-action disabled:opacity-40"
                          aria-label={`${c.label}: ${channel === 'inApp' ? 'in the admin' : 'by email'}`}
                          checked={c[channel] && (c.locked || saved[channel])}
                          disabled={busy || c.locked || !saved[channel] || (channel === 'email' && !saved.emailVerified)}
                          onChange={setOne(c.id, channel)}
                        />
                      </label>
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}
    </Card>
  )
}

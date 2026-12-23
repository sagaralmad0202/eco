import { useState } from 'react'
import { notify } from '../lib/notify'
import api from '../lib/api'
import { deliveryDates, today } from '../lib/format'
import { Badge, Button, Dialog, TextField } from './ui'

function DatesDialog({ order, onClose, onChanged }) {
  const { from, to, changed } = order.delivery
  const [first, setFirst] = useState(from)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const send = async (work, message) => {
    setBusy(true)
    try {
      const saved = await work()
      notify.success(message)
      onChanged(saved)
      onClose()
    } catch (err) {
      setError(err.fields?.[0]?.message ?? err.message)
      setBusy(false)
    }
  }
  const path = `/admin/orders/${order.id}/delivery`
  const save = (event) => {
    event.preventDefault()
    const dates = Object.fromEntries(new FormData(event.currentTarget))
    send(() => api.put(path, dates), 'Delivery dates saved')
  }
  return (
    <Dialog title="Expected delivery" onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <p className="text-fg-secondary">The customer sees these dates in the shop and in the app.</p>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="First day"
            name="from"
            type="date"
            required
            value={first}
            onChange={(event) => setFirst(event.target.value)}
          />
          <TextField
            label="Last day"
            name="to"
            type="date"
            required
            min={first > today() ? first : today()}
            defaultValue={to}
          />
        </div>
        {error && (
          <p role="alert" className="rounded-input bg-danger-surface px-4 py-3 text-danger">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          {changed && (
            <Button
              variant="quiet"
              className="mr-auto"
              busy={busy}
              onClick={() => send(() => api.delete(path), 'The usual dates count again')}
            >
              Use the usual dates
            </Button>
          )}
          <Button onClick={onClose}>Go back</Button>
          <Button type="submit" variant="primary" busy={busy}>
            {busy ? 'Saving…' : 'Save dates'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

/** When the order is expected, with a button to change it. Nothing once it arrived or was cancelled. */
export function DeliveryDates({ order, onChanged }) {
  const [editing, setEditing] = useState(false)
  const { delivery } = order
  if (!delivery) return null
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-input bg-canvas px-4 py-3">
      <div>
        <p className="text-[13px] text-fg-secondary">
          Expected delivery{delivery.changed ? ', set by you' : ''} {delivery.late && <Badge tone="warning">Late</Badge>}
        </p>
        <p className="font-semibold">{deliveryDates(delivery)}</p>
        {delivery.late && (
          <p className="mt-1 text-[13px] text-fg-secondary">
            The customer is told it is taking longer. Set new dates to show them.
          </p>
        )}
      </div>
      <Button onClick={() => setEditing(true)}>Change dates</Button>
      {editing && <DatesDialog order={order} onClose={() => setEditing(false)} onChanged={onChanged} />}
    </div>
  )
}

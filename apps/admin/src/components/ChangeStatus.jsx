import { useState } from 'react'
import { notify } from '../lib/notify'
import api from '../lib/api'
import { ORDER_STATUS, statusEffect } from '../lib/orderStatus'
import { Button, Dialog, SelectField } from './ui'

/** Moves an order to another status. `to` is the one offered first. */
export function ChangeStatus({ order, to, onClose, onChanged }) {
  const [next, setNext] = useState(to ?? order.nextStatuses[0])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const danger = ['CANCELLED', 'RETURNED'].includes(next)
  const save = async (event) => {
    event.preventDefault()
    setBusy(true)
    try {
      const saved = await api.patch(`/admin/orders/${order.id}/status`, { from: order.status, to: next })
      notify.success('Status changed', `Order is now: ${ORDER_STATUS[next].label.toLowerCase()}`)
      onChanged(saved)
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  return (
    <Dialog title="Change status" onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        <p className="text-fg-secondary">
          <span className="break-all">{order.orderNumber}</span> is now{' '}
          <strong className="font-medium text-fg">{ORDER_STATUS[order.status].label.toLowerCase()}</strong>.
        </p>
        <SelectField label="New status" value={next} onChange={(event) => setNext(event.target.value)}>
          {order.nextStatuses.map((status) => (
            <option key={status} value={status}>
              {ORDER_STATUS[status].label}
            </option>
          ))}
        </SelectField>
        <p aria-live="polite" className={danger ? 'text-danger' : 'text-fg-secondary'}>
          {statusEffect(order.status, next, order.paymentStatus === 'PAID')}
        </p>
        {error && (
          <p role="alert" className="rounded-input bg-danger-surface px-4 py-3 text-danger">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2 pt-2">
          <Button onClick={onClose}>Go back</Button>
          <Button type="submit" variant={danger ? 'danger' : 'primary'} busy={busy}>
            {busy ? 'Saving…' : next === 'CANCELLED' ? 'Cancel order' : 'Save status'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

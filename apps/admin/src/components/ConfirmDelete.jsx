import { useState } from 'react'
import { notify } from '../lib/notify'
import api from '../lib/api'
import { Button, Dialog } from './ui'

/**
 * Asks before deleting, and says why when the server refuses. `blocked` is a
 * reason that is known beforehand: then there is nothing to confirm.
 */
export function ConfirmDelete({ title, path, confirm = 'Delete', done, blocked, onClose, onDeleted, children }) {
  const [busy, setBusy] = useState(false)
  const [refused, setRefused] = useState(blocked)
  const remove = async () => {
    setBusy(true)
    try {
      await api.delete(path)
      notify.success(done)
      onDeleted()
    } catch (error) {
      setRefused(error.message)
      setBusy(false)
    }
  }
  return (
    <Dialog title={title} onClose={onClose}>
      {!blocked && <div className="text-fg-secondary">{children}</div>}
      {refused && (
        <p role="alert" className="mt-4 rounded-input bg-warning-surface px-4 py-3 text-warning">
          {refused}
        </p>
      )}
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <Button onClick={onClose}>Go back</Button>
        {!blocked && (
          <Button variant="danger" busy={busy} onClick={remove}>
            {busy ? 'Deleting…' : confirm}
          </Button>
        )}
      </div>
    </Dialog>
  )
}

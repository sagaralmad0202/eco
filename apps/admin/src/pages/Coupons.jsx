import { DeleteOutlined, EditOutlined, PlusOutlined } from '@ant-design/icons'
import { useState } from 'react'
import { notify } from '../lib/notify'
import { ConfirmDelete } from '../components/ConfirmDelete'
import { DataList, SearchBox } from '../components/ListPage'
import { DateField } from '../components/DateInput'
import { Badge, Button, Dialog, Empty, IconButton, PageHeader, SelectField, Switch, TextField } from '../components/ui'
import api from '../lib/api'
import { count, dateTime, money } from '../lib/format'
import { useApi } from '../lib/useApi'
import { useFilters } from '../lib/useFilters'

function couponStatus(c, now = new Date()) {
  if (!c.isActive) return ['Off', 'neutral']
  if (c.expiresAt && new Date(c.expiresAt) <= now) return ['Expired', 'danger']
  if (c.usageLimit != null && c.usedCount >= c.usageLimit) return ['Used up', 'danger']
  if (c.startsAt && new Date(c.startsAt) > now) return ['Not started', 'info']
  return ['Active', 'success']
}

const COLUMNS = [
  {
    header: 'Code',
    cell: (c) => (
      <>
        <p className="font-semibold break-all">{c.code}</p>
        {c.autoApply && <p className="text-xs text-fg-tertiary">Applied by itself</p>}
      </>
    ),
  },
  {
    header: 'Discount',
    cell: (c) => (
      <>
        <p>{c.discountType === 'PERCENT' ? `${Number(c.value)}% off` : `${money(c.value)} off`}</p>
        {c.discountType === 'PERCENT' && c.maxDiscount && (
          <p className="text-xs text-fg-tertiary">Up to {money(c.maxDiscount)}</p>
        )}
      </>
    ),
  },
  {
    header: 'Smallest order',
    cell: (c) => (c.minOrderTotal ? money(c.minOrderTotal) : 'Any'),
  },
  {
    header: 'Used',
    cell: (c) => `${count(c.usedCount)}${c.usageLimit ? ` of ${count(c.usageLimit)}` : ''}`,
  },
  {
    header: 'Ends',
    className: 'whitespace-nowrap',
    cell: (c) => (c.expiresAt ? dateTime(c.expiresAt) : 'No end date'),
  },
  {
    header: 'Status',
    cell: (c) => {
      const [label, tone] = couponStatus(c)
      return <Badge tone={tone}>{label}</Badge>
    },
  },
]

// <input type="datetime-local"> has no zone. The shop's times are Indian times.
const toInput = (iso) => (iso ? new Date(Date.parse(iso) + 5.5 * 3_600_000).toISOString().slice(0, 16) : '')
const fromInput = (value) => (value ? new Date(`${value}:00+05:30`).toISOString() : null)

function CouponDialog({ coupon, onClose, onSaved }) {
  const [type, setType] = useState(coupon?.discountType ?? 'PERCENT')
  const [isActive, setActive] = useState(coupon?.isActive ?? true)
  const [autoApply, setAutoApply] = useState(coupon?.autoApply ?? false)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const number = (name) => (form.get(name) ? Number(form.get(name)) : null)
    const body = {
      discountType: type,
      value: number('value'),
      minOrderTotal: number('minOrderTotal'),
      maxDiscount: type === 'PERCENT' ? number('maxDiscount') : null,
      usageLimit: number('usageLimit'),
      startsAt: fromInput(form.get('startsAt')),
      expiresAt: fromInput(form.get('expiresAt')),
      isActive,
      autoApply,
    }
    setBusy(true)
    setErrors({})
    try {
      if (coupon) await api.put(`/admin/coupons/${coupon.id}`, body)
      else await api.post('/admin/coupons', { ...body, code: form.get('code') })
      notify.success(coupon ? 'Coupon saved' : 'Coupon added')
      onSaved()
    } catch (error) {
      const fields = Object.fromEntries(error.fields?.map((f) => [f.field, f.message]) ?? [])
      setErrors(Object.keys(fields).length ? fields : { form: error.message })
      setBusy(false)
    }
  }

  return (
    <Dialog wide title={coupon ? `Edit ${coupon.code}` : 'Add coupon'} onClose={onClose}>
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        {errors.form && (
          <p role="alert" className="rounded-input bg-danger-surface px-4 py-3 text-danger sm:col-span-2">
            {errors.form}
          </p>
        )}
        <TextField
          className="sm:col-span-2"
          label="Code"
          name="code"
          required
          minLength={3}
          maxLength={50}
          disabled={Boolean(coupon)}
          defaultValue={coupon?.code}
          error={errors.code}
          hint={
            coupon ? 'The code cannot change, because past orders use it.' : 'What customers type, for example DIWALI10.'
          }
          style={{ textTransform: 'uppercase' }}
        />
        <SelectField label="Kind of discount" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="PERCENT">Percentage</option>
          <option value="FIXED">Fixed amount</option>
        </SelectField>
        <TextField
          label={type === 'PERCENT' ? 'Percent off' : 'Rupees off'}
          name="value"
          type="number"
          min="0.01"
          step="0.01"
          max={type === 'PERCENT' ? 100 : undefined}
          required
          defaultValue={coupon && Number(coupon.value)}
          error={errors.value}
        />
        <TextField
          label="Smallest order (₹)"
          name="minOrderTotal"
          type="number"
          min="1"
          step="0.01"
          defaultValue={coupon?.minOrderTotal ?? ''}
          error={errors.minOrderTotal}
          hint="Empty: any order"
        />
        {type === 'PERCENT' && (
          <TextField
            label="Largest discount (₹)"
            name="maxDiscount"
            type="number"
            min="1"
            step="0.01"
            defaultValue={coupon?.maxDiscount ?? ''}
            error={errors.maxDiscount}
            hint="Empty: no limit"
          />
        )}
        <TextField
          label="How many times it can be used"
          name="usageLimit"
          type="number"
          min="1"
          step="1"
          defaultValue={coupon?.usageLimit ?? ''}
          error={errors.usageLimit}
          hint={coupon ? `Used ${count(coupon.usedCount)} so far. Empty: no limit` : 'Empty: no limit'}
        />
        <div className="hidden sm:block" />
        <DateField
          label="Starts (India time)"
          name="startsAt"
          time="00:00"
          defaultValue={toInput(coupon?.startsAt)}
          error={errors.startsAt}
          hint="Empty: now"
        />
        <DateField
          label="Ends (India time)"
          name="expiresAt"
          time="23:59"
          defaultValue={toInput(coupon?.expiresAt)}
          error={errors.expiresAt}
          hint="Empty: no end date"
        />
        <div className="space-y-4 border-t border-line pt-4 sm:col-span-2">
          <Switch label="Coupon is on" checked={isActive} onChange={setActive} />
          <Switch
            label="Apply by itself"
            hint="Every customer whose order fits gets it, without typing the code."
            checked={autoApply}
            onChange={setAutoApply}
          />
        </div>
        <div className="flex justify-end gap-2 sm:col-span-2">
          <Button onClick={onClose}>Go back</Button>
          <Button type="submit" variant="primary" busy={busy}>
            {busy ? 'Saving…' : coupon ? 'Save coupon' : 'Add coupon'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

export default function Coupons() {
  const [filters, setFilters] = useFilters()
  const state = useApi('/admin/coupons', filters)
  const [editing, setEditing] = useState(null) // a coupon, or 'new'
  const [deleting, setDeleting] = useState(null)
  const add = (
    <Button variant="primary" icon={PlusOutlined} onClick={() => setEditing('new')}>
      Add coupon
    </Button>
  )
  return (
    <>
      <PageHeader title="Coupons" actions={add} />
      <section className="card overflow-hidden">
        <div className="p-4 sm:p-5">
          <SearchBox label="Search codes" value={filters.q} onChange={(q) => setFilters({ q })} />
        </div>
        <DataList
          state={state}
          label="Coupons"
          noun="coupons"
          columns={COLUMNS}
          onPage={(page) => setFilters({ page })}
          empty={!filters.q && <Empty title="No coupons yet">Add a code that customers can type at checkout.</Empty>}
          actions={(c) => (
            <>
              <IconButton icon={EditOutlined} label={`Edit ${c.code}`} onClick={() => setEditing(c)} />
              <IconButton danger icon={DeleteOutlined} label={`Delete ${c.code}`} onClick={() => setDeleting(c)} />
            </>
          )}
        />
      </section>
      {deleting && (
        <ConfirmDelete
          title={`Delete ${deleting.code}?`}
          confirm="Delete coupon"
          done="Coupon deleted"
          path={`/admin/coupons/${deleting.id}`}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            setDeleting(null)
            state.reload()
          }}
        >
          Customers can no longer use this code. Past orders keep their discount. This cannot be undone. To stop it for a
          while, switch it off instead.
        </ConfirmDelete>
      )}
      {editing && (
        <CouponDialog
          coupon={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            state.reload()
          }}
        />
      )}
    </>
  )
}

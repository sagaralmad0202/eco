import { CopyOutlined, EnvironmentOutlined, MailOutlined, PhoneOutlined } from '@ant-design/icons'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { OrderStatus } from '../components/OrderStatus'
import { notify } from '../lib/notify'
import { ConfirmDelete } from '../components/ConfirmDelete'
import { Table } from '../components/ListPage'
import {
  Avatar,
  Badge,
  Blocks,
  Button,
  Card,
  Dialog,
  Empty,
  IconButton,
  Loaded,
  PageHeader,
  Skeleton,
  StatCard,
  Switch,
  TextField,
} from '../components/ui'
import api from '../lib/api'
import { count, date, dateTime, money } from '../lib/format'
import { useApi } from '../lib/useApi'

const ORDERS = [
  {
    header: 'Order',
    cell: (o) => (
      <Link to={`/orders/${o.id}`} className="font-medium break-all hover:underline">
        {o.orderNumber}
      </Link>
    ),
  },
  { header: 'Placed', className: 'whitespace-nowrap', cell: (o) => dateTime(o.placedAt) },
  { header: 'Items', cell: (o) => count(o.items) },
  { header: 'Total', cell: (o) => <span className="font-medium">{money(o.total)}</span> },
  { header: 'Status', cell: (o) => <OrderStatus status={o.status} /> },
]

function CopyEmail({ email }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(email)
      notify.success('Email copied')
    } catch {
      notify.error('Could not copy the email', 'Select it and copy it by hand.')
    }
  }
  return <IconButton icon={CopyOutlined} label="Copy the email" onClick={copy} className="-my-2" />
}

const Line = ({ icon: Icon, children }) => (
  <li className="flex items-start gap-3">
    <Icon className="mt-0.5 size-4.5 text-fg-tertiary" aria-hidden />
    <div className="min-w-0 break-words">{children}</div>
  </li>
)

const Heading = ({ children }) => <h3 className="mt-6 mb-2.5 text-[13px] text-fg-tertiary">{children}</h3>

function Person({ customer }) {
  const counts = customer.orderCounts ?? {}
  const boxes = [
    ['Total', customer.orders, 'text-link'],
    ['Completed', counts.DELIVERED ?? 0, 'text-success'],
    ['Cancelled', (counts.CANCELLED ?? 0) + (counts.RETURNED ?? 0), 'text-danger'],
  ]
  return (
    <Card>
      <div className="flex flex-col items-center text-center">
        <Avatar user={customer} className="size-24 text-3xl" />
        <h2 className="mt-3 text-lg/7 font-semibold break-words">{customer.fullName}</h2>
        <p className="flex max-w-full items-center gap-1 text-fg-secondary">
          <span className="min-w-0 break-all">{customer.email}</span>
          <CopyEmail email={customer.email} />
        </p>
        <p className="mt-1">
          <Badge tone={customer.isActive ? 'success' : 'danger'}>
            {customer.isActive ? 'Active' : 'Account switched off'}
          </Badge>
        </p>
      </div>
      <div className="mt-5 border-t border-line" />
      <Heading>Contact</Heading>
      <ul className="space-y-3">
        <Line icon={PhoneOutlined}>{customer.phone ?? 'No phone number'}</Line>
        <Line icon={MailOutlined}>{customer.emailVerifiedAt ? 'Email confirmed' : 'Email not confirmed'}</Line>
        {customer.addresses.map((a) => (
          <Line key={a.id} icon={EnvironmentOutlined}>
            <p className="font-medium">
              {a.fullName}
              {a.isDefault && <span className="font-normal text-fg-tertiary"> · Default</span>}
            </p>
            <p className="text-fg-secondary">
              {[a.line1, a.line2, a.city, `${a.state} ${a.postalCode}`].filter(Boolean).join(', ')}
            </p>
            <p className="text-fg-secondary">{a.phone}</p>
          </Line>
        ))}
        {!customer.addresses.length && <Line icon={EnvironmentOutlined}>No saved address</Line>}
      </ul>
      <Heading>Activity</Heading>
      <p>Joined: {date(customer.createdAt)}</p>
      <p className="mt-1">
        Last order: {customer.recentOrders.length ? date(customer.recentOrders[0].placedAt) : 'none yet'}
      </p>
      <Heading>Orders</Heading>
      <dl className="grid grid-cols-3 gap-2.5">
        {boxes.map(([label, value, colour]) => (
          <div key={label} className="flex flex-col-reverse rounded-lg px-1 py-3 text-center shadow-card">
            <dt className="text-xs text-fg-secondary">{label}</dt>
            <dd className={`text-xl/7 font-semibold tabular-nums ${colour}`}>{count(value)}</dd>
          </div>
        ))}
      </dl>
    </Card>
  )
}

function EditCustomer({ customer, onClose, onSaved }) {
  const [isActive, setActive] = useState(customer.isActive)
  const [errors, setErrors] = useState({})
  const [busy, setBusy] = useState(false)
  const save = async (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setBusy(true)
    try {
      const saved = await api.patch(`/admin/customers/${customer.id}`, {
        fullName: form.get('fullName'),
        phone: form.get('phone'),
        isActive,
      })
      notify.success('Customer saved')
      onSaved(saved)
    } catch (error) {
      setErrors(
        error.fields?.length
          ? Object.fromEntries(error.fields.map((f) => [f.field, f.message]))
          : { [error.status === 409 ? 'phone' : 'fullName']: error.message },
      )
      setBusy(false)
    }
  }
  return (
    <Dialog title="Edit customer" onClose={onClose}>
      <form onSubmit={save} className="space-y-5">
        <TextField
          label="Full name"
          name="fullName"
          required
          minLength={2}
          maxLength={100}
          defaultValue={customer.fullName}
          error={errors.fullName}
        />
        <TextField
          label="Phone"
          name="phone"
          type="tel"
          defaultValue={customer.phone ?? ''}
          error={errors.phone}
          hint="Empty: no phone number"
        />
        <Switch
          label="Account is on"
          hint="Switched off, the customer is signed out everywhere and cannot sign in. Nothing is deleted."
          checked={isActive}
          onChange={setActive}
        />
        <p className="text-[13px] text-fg-secondary">The email is how they sign in, so it cannot be changed here.</p>
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Go back</Button>
          <Button type="submit" variant="primary" busy={busy}>
            {busy ? 'Saving…' : 'Save customer'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

export default function CustomerDetails() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [open, setOpen] = useState(null) // 'edit' or 'delete'
  const state = useApi(`/admin/customers/${id}`)
  return (
    <Loaded
      state={state}
      outline={
        <>
          <PageHeader title="Customer" crumbs={[['Customers', '/customers']]} actions={<Skeleton className="h-10 w-52" />} />
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="grid gap-5">
              <Blocks className="gap-3 sm:grid-cols-3 sm:gap-5" heights={['h-36', 'h-36', 'h-36']} />
              <Skeleton className="h-127 rounded-card" />
            </div>
            <Skeleton className="h-160 rounded-card" />
          </div>
        </>
      }
    >
      {(customer) => (
        <>
          <PageHeader
            title={customer.fullName}
            crumbs={[['Customers', '/customers']]}
            actions={
              customer.role !== 'ADMIN' && (
                <>
                  <Button variant="danger" onClick={() => setOpen('delete')}>
                    Delete
                  </Button>
                  <Button onClick={() => setOpen('edit')}>Edit customer</Button>
                </>
              )
            }
          />
          {open === 'edit' && (
            <EditCustomer
              customer={customer}
              onClose={() => setOpen(null)}
              onSaved={(saved) => {
                setOpen(null)
                state.setData(saved)
              }}
            />
          )}
          {open === 'delete' && (
            <ConfirmDelete
              title={`Delete ${customer.fullName}?`}
              confirm="Delete customer"
              done="Customer deleted"
              path={`/admin/customers/${id}`}
              onClose={() => setOpen(null)}
              onDeleted={() => navigate('/customers', { replace: true })}
            >
              Their name, email, phone, addresses, reviews, messages, bag and wishlist are erased and they can no longer sign
              in. Their orders stay for your accounts. This cannot be undone. To only stop them signing in, edit the customer
              and switch the account off.
            </ConfirmDelete>
          )}
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="grid min-w-0 gap-5">
              <div className="stagger grid gap-3 sm:grid-cols-3 sm:gap-5">
                <StatCard title="Spent" value={money(customer.spent)} note="Paid orders" />
                <StatCard title="Orders" value={count(customer.orders)} note="Paid or not" />
                <StatCard title="Reviews" value={count(customer.reviews)} note="Written in the shop" />
              </div>
              <Card title="Orders" padded={false}>
                <div className="mt-4 pb-4">
                  {customer.recentOrders.length ? (
                    <Table items={customer.recentOrders} columns={ORDERS} label="Orders" />
                  ) : (
                    <Empty title="No orders yet" />
                  )}
                </div>
                {customer.orders > customer.recentOrders.length && (
                  <div className="flex justify-end px-5 pb-5">
                    <Button variant="pill" to={`/orders?q=${encodeURIComponent(customer.email)}`}>
                      See all
                    </Button>
                  </div>
                )}
              </Card>
            </div>
            <Person customer={customer} />
          </div>
        </>
      )}
    </Loaded>
  )
}

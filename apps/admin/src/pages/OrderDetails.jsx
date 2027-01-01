import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { OrderStatus } from '../components/OrderStatus'
import { ChangeStatus } from '../components/ChangeStatus'
import { DeliveryDates } from '../components/DeliveryDates'
import { OrderSteps } from '../components/OrderSteps'
import { Badge, Blocks, Button, Card, Loaded, PageHeader, Skeleton, Thumb } from '../components/ui'
import { dateTime, money } from '../lib/format'
import { ORDER_STATUS, PAYMENT_STATUS } from '../lib/orderStatus'
import { useApi } from '../lib/useApi'

const RATINGS = { 1: 'Unhappy', 2: 'Happy', 3: 'Loved it' }

const Row = ({ label, children, strong }) => (
  <div className={`flex justify-between gap-4 ${strong ? 'border-t border-line pt-3 text-base font-semibold' : ''}`}>
    <dt className={strong ? '' : 'text-fg-secondary'}>{label}</dt>
    <dd className="min-w-0 text-right break-words">{children}</dd>
  </div>
)

function Order({ order, onChange }) {
  const [changing, setChanging] = useState(null) // { to }, or null
  const paid = order.paymentStatus === 'PAID'

  return (
    <>
      <PageHeader
        title={order.orderNumber}
        crumbs={[['Orders', '/orders']]}
        actions={order.nextStatuses.length > 0 && <Button onClick={() => setChanging({})}>Change status</Button>}
      >
        <p className="mt-2 flex flex-wrap items-center gap-2 text-fg-secondary">
          <OrderStatus status={order.status} />
          Placed {dateTime(order.placedAt)}
        </p>
      </PageHeader>
      {paid && ['CANCELLED', 'RETURNED'].includes(order.status) && (
        <p role="note" className="mb-4 rounded-input bg-warning-surface px-4 py-3 text-warning">
          This order was paid and no refund is recorded here. Check it in Razorpay.
        </p>
      )}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="grid content-start gap-4 lg:col-span-2">
          <Card title="Status">
            <DeliveryDates order={order} onChanged={onChange} />
            <OrderSteps key={order.status} order={order} onNext={(to) => setChanging({ to })} />
          </Card>
          <Card title="Items">
            <ul className="divide-y divide-line">
              {order.items.map((item) => (
                <li key={item.id} className="flex items-center gap-3 py-3 first:pt-0">
                  <Thumb src={item.imageUrl} className="size-14" />
                  <div className="min-w-0 flex-1">
                    {item.productId ? (
                      <Link to={`/products/${item.productId}`} className="font-medium hover:underline">
                        {item.productName}
                      </Link>
                    ) : (
                      <span className="font-medium">{item.productName}</span>
                    )}
                    <p className="text-[13px] text-fg-secondary">{item.variantTitle}</p>
                    <p className="text-xs break-all text-fg-tertiary">SKU {item.sku}</p>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-semibold">{money(item.lineTotal)}</p>
                    <p className="text-[13px] text-fg-secondary">
                      {item.quantity} × {money(item.unitPrice)}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
            <dl className="space-y-2 border-t border-line pt-3">
              <Row label="Subtotal">{money(order.subtotal)}</Row>
              {Number(order.discount) > 0 && (
                <Row label={`Discount${order.couponCode ? ` (${order.couponCode})` : ''}`}>−{money(order.discount)}</Row>
              )}
              <Row label="Delivery">{Number(order.shippingFee) ? money(order.shippingFee) : 'Free'}</Row>
              {/* Only orders from before January 2027 had tax added to the prices. */}
              {Number(order.tax) > 0 && <Row label="Tax">{money(order.tax)}</Row>}
              <Row label="Total" strong>
                {money(order.total)}
              </Row>
              {Number(order.includedTax) > 0 && <Row label="GST included in the total">{money(order.includedTax)}</Row>}
            </dl>
          </Card>
        </div>
        <div className="grid content-start gap-4">
          <Card title="Customer">
            {order.user ? (
              <div className="space-y-1">
                <Link to={`/customers/${order.user.id}`} className="font-medium hover:underline">
                  {order.user.fullName}
                </Link>
                <p className="break-all text-fg-secondary">{order.user.email}</p>
                {order.user.phone && <p className="text-fg-secondary">{order.user.phone}</p>}
              </div>
            ) : (
              <p className="text-fg-secondary">This customer deleted their account.</p>
            )}
            {order.rating && <p className="mt-3 border-t border-line pt-3">Said after paying: {RATINGS[order.rating]}</p>}
          </Card>
          <Card title="Deliver to">
            <address className="not-italic">
              <p className="font-medium">{order.shippingName}</p>
              <p className="break-words text-fg-secondary">
                {order.shippingLine1}
                {order.shippingLine2 && (
                  <>
                    <br />
                    {order.shippingLine2}
                  </>
                )}
                <br />
                {order.shippingCity}, {order.shippingState} {order.shippingPostalCode}
              </p>
              <p className="mt-1 text-fg-secondary">{order.shippingPhone}</p>
            </address>
          </Card>
          <Card title="Payment">
            {order.payments.length === 0 && <p className="text-fg-secondary">No payment was started.</p>}
            {order.payments.map((payment, i) => (
              <dl key={payment.id} className={`space-y-2 ${i ? 'mt-3 border-t border-line pt-3' : ''}`}>
                <Row label="Status">
                  <Badge tone={PAYMENT_STATUS[payment.status].tone}>{PAYMENT_STATUS[payment.status].label}</Badge>
                </Row>
                <Row label="Amount">{money(payment.amount)}</Row>
                <Row label="Through">{payment.provider === 'razorpay' ? 'Razorpay' : payment.provider}</Row>
                {payment.providerPaymentId && (
                  <Row label="Payment ID">
                    <span className="text-[13px] break-all">{payment.providerPaymentId}</span>
                  </Row>
                )}
              </dl>
            ))}
          </Card>
        </div>
      </div>
      {changing && (
        <ChangeStatus
          order={order}
          to={changing.to}
          onClose={() => setChanging(null)}
          onChanged={(saved) => {
            setChanging(null)
            onChange(saved)
          }}
        />
      )}
    </>
  )
}

export default function OrderDetails() {
  const { id } = useParams()
  const state = useApi(`/admin/orders/${id}`)
  return (
    <Loaded
      state={state}
      outline={
        <>
          <PageHeader title="Order" crumbs={[['Orders', '/orders']]} actions={<Skeleton className="h-10 w-32" />}>
            <Skeleton className="mt-2 h-6 w-48" />
          </PageHeader>
          <div className="grid gap-4 lg:grid-cols-3">
            <Blocks className="content-start gap-4 lg:col-span-2" heights={['h-111', 'h-91']} />
            <Blocks className="content-start gap-4" heights={['h-30', 'h-41', 'h-47']} />
          </div>
        </>
      }
    >
      {(order) => <Order order={order} onChange={state.setData} />}
    </Loaded>
  )
}

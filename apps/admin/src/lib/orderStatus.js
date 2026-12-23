import {
  CarOutlined,
  CheckCircleOutlined,
  ClockCircleOutlined,
  CloseCircleOutlined,
  GiftOutlined,
  InboxOutlined,
  RollbackOutlined,
} from '@ant-design/icons'

export const ORDER_STATUS = {
  PENDING: { label: 'Not paid', tone: 'neutral', icon: ClockCircleOutlined },
  CONFIRMED: { label: 'To pack', tone: 'warning', icon: InboxOutlined },
  PACKED: { label: 'Packed', tone: 'info', icon: GiftOutlined },
  SHIPPED: { label: 'Shipping', tone: 'info', icon: CarOutlined },
  DELIVERED: { label: 'Completed', tone: 'success', icon: CheckCircleOutlined },
  CANCELLED: { label: 'Cancelled', tone: 'danger', icon: CloseCircleOutlined },
  RETURNED: { label: 'Returned', tone: 'danger', icon: RollbackOutlined },
}

/** Razorpay's names for how the customer paid. */
export const PAYMENT_METHOD = {
  upi: 'UPI',
  card: 'Card',
  netbanking: 'Net banking',
  wallet: 'Wallet',
  emi: 'EMI',
  paylater: 'Pay later',
  unknown: 'Not known',
}
export const methodName = (method) => PAYMENT_METHOD[method] ?? method

export const PAYMENT_STATUS = {
  PENDING: { label: 'Not paid', tone: 'neutral' },
  PAID: { label: 'Paid', tone: 'success' },
  FAILED: { label: 'Failed', tone: 'danger' },
  REFUNDED: { label: 'Refunded', tone: 'neutral' },
}

/** The order's own road. A payment does the first step, the admin the others. */
export const STEP_ACTIONS = {
  PACKED: 'Mark as packed',
  SHIPPED: 'Mark as shipped',
  DELIVERED: 'Mark as delivered',
}
const ROAD = ['CONFIRMED', 'PACKED', 'SHIPPED', 'DELIVERED']
const STEP_LABEL = { CONFIRMED: 'Paid', PACKED: 'Packed', SHIPPED: 'Shipped', DELIVERED: 'Delivered' }

/** What the admin is told before the status changes. */
export function statusEffect(from, to, paid) {
  if (to === 'CANCELLED') {
    return paid
      ? 'The items go back into stock, but the customer is not refunded by this. Make the refund in Razorpay. Cancelling cannot be undone.'
      : 'The items go back into stock. This cannot be undone.'
  }
  if (to === 'RETURNED') {
    return 'The order no longer counts as a sale. Stock and money do not change by themselves: check the goods, correct the stock, and make any refund in Razorpay.'
  }
  if (from === 'RETURNED' || ROAD.indexOf(to) < ROAD.indexOf(from)) {
    return 'Use this to correct a mistake. The customer sees the new status. Stock and money do not change.'
  }
  if (to === 'PACKED') return 'The customer can no longer cancel this order themselves.'
  if (to === 'SHIPPED') return 'After this the order can be returned, but not cancelled.'
  return 'The order moves to Completed.'
}

/**
 * The steps to draw: [{ id, label, state, at, note }]. The server keeps the time
 * of the order, the payment and the last change, not of every step in between.
 */
export function orderSteps(order) {
  const payment = order.payments.find((p) => p.status === 'PAID')
  const placed = { id: 'PLACED', label: 'Order placed', state: 'done', at: order.placedAt }
  const paid = { id: 'CONFIRMED', label: 'Paid', state: 'done', at: payment?.createdAt }
  if (order.status === 'CANCELLED') {
    return [
      placed,
      ...(payment ? [paid] : []),
      { id: 'CANCELLED', label: 'Cancelled', state: 'stopped', at: order.updatedAt },
    ]
  }
  if (order.status === 'RETURNED') {
    return [
      placed,
      paid,
      { id: 'PACKED', label: 'Packed', state: 'done' },
      { id: 'SHIPPED', label: 'Shipped', state: 'done' },
      { id: 'RETURNED', label: 'Returned', state: 'stopped', at: order.updatedAt },
    ]
  }
  const reached = ROAD.indexOf(order.status) // -1: not paid yet
  return [
    placed,
    ...ROAD.map((id, i) => ({
      id,
      label: STEP_LABEL[id],
      state: i <= reached ? 'done' : i === reached + 1 ? 'next' : 'later',
      at: i > reached ? undefined : id === 'CONFIRMED' ? payment?.createdAt : i === reached ? order.updatedAt : undefined,
      note: id === 'CONFIRMED' && reached < 0 ? 'Waiting for the payment' : undefined,
    })),
  ]
}

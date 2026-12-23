import { CreditCardOutlined, InboxOutlined, MailOutlined, TruckOutlined } from '@ant-design/icons'

/** What waits for somebody: [{ n, label, to, icon }]. Nothing waiting is left out. */
export const todoItems = (todo) =>
  [
    [todo.toPack, 'to pack', '/orders?status=CONFIRMED', InboxOutlined],
    [todo.toShip, 'to ship', '/orders?status=PACKED', TruckOutlined],
    [
      todo.refunds,
      todo.refunds === 1 ? 'refund to check' : 'refunds to check',
      '/transactions?status=CHECK',
      CreditCardOutlined,
    ],
    [todo.messages, todo.messages === 1 ? 'new message' : 'new messages', '/messages?status=NEW', MailOutlined],
    [todo.outOfStock, todo.outOfStock === 1 ? 'size sold out' : 'sizes sold out', '/stock?level=out', InboxOutlined],
  ]
    .filter(([n]) => n > 0)
    .map(([n, label, to, icon]) => ({ n, label, to, icon }))

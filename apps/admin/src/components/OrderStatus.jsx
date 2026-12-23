import { ORDER_STATUS } from '../lib/orderStatus'
import { Badge } from './ui'

export function OrderStatus({ status }) {
  const { label, tone, icon } = ORDER_STATUS[status]
  return (
    <Badge tone={tone} icon={icon}>
      {label}
    </Badge>
  )
}

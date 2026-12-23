import { CheckOutlined, CloseOutlined } from '@ant-design/icons'
import { dateTime } from '../lib/format'
import { STEP_ACTIONS, orderSteps } from '../lib/orderStatus'
import { Button } from './ui'

const DOT = {
  done: 'bg-action text-on-action',
  stopped: 'bg-danger text-surface',
  next: 'border-2 border-line-control bg-surface',
  later: 'border-2 border-line bg-surface',
}
const SAID = { done: 'Done', stopped: 'Stopped here', next: 'Next', later: 'Not yet' }

/** The order's way from checkout to the door, top to bottom, with the next step's button in its place. */
export function OrderSteps({ order, onNext }) {
  const steps = orderSteps(order)
  const last = steps.findLastIndex((s) => s.state === 'done' || s.state === 'stopped')
  return (
    <ol aria-label="Order progress">
      {steps.map((step, i) => {
        const reached = i <= last
        const Icon = step.state === 'stopped' ? CloseOutlined : CheckOutlined
        const action = step.state === 'next' && order.nextStatuses.includes(step.id) && STEP_ACTIONS[step.id]
        return (
          <li key={step.id} aria-current={i === last ? 'step' : undefined} className="relative flex gap-3.5 pb-6 last:pb-0">
            {i < steps.length - 1 && (
              <span aria-hidden className="absolute top-7 bottom-0 left-[13px] w-0.5 bg-line">
                {i < last && (
                  <span
                    className="block h-full origin-top animate-grow-y bg-action"
                    style={{ animationDelay: `${i * 90}ms` }}
                  />
                )}
              </span>
            )}
            <span
              className={`relative grid size-7 shrink-0 place-items-center rounded-full ${DOT[step.state]} ${reached ? 'animate-pop' : ''}`}
              style={reached ? { animationDelay: `${i * 90}ms` } : undefined}
            >
              {reached && <Icon className="size-4" aria-hidden />}
              <span className="sr-only">{SAID[step.state]}:</span>
            </span>
            <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-0.5">
              <div className="min-w-0">
                <p className={reached ? 'font-medium' : 'text-fg-secondary'}>{step.label}</p>
                {(step.at || step.note) && (
                  <p className="text-[13px] text-fg-tertiary">{step.at ? dateTime(step.at) : step.note}</p>
                )}
              </div>
              {action && (
                <Button variant="primary" className="h-9 px-3.5 text-[13px]" onClick={() => onNext(step.id)}>
                  {action}
                </Button>
              )}
            </div>
          </li>
        )
      })}
    </ol>
  )
}

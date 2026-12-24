import { useEffect, useRef } from 'react'
import { useToaster } from 'react-hot-toast'
import { Link } from 'react-router-dom'
import { BellFilled, CheckCircleFilled, CloseCircleFilled, CloseOutlined, ExclamationCircleFilled } from '@ant-design/icons'
import { setRead } from '../lib/notifications'
import { dismiss } from '../lib/notify'
import { IconButton } from './ui'

const TONES = {
  success: [CheckCircleFilled, 'text-success', 'bg-success'],
  warning: [ExclamationCircleFilled, 'text-warning', 'bg-warning'],
  error: [CloseCircleFilled, 'text-danger', 'bg-danger'],
  info: [BellFilled, 'text-info', 'bg-info'],
}

/** Shows what `notify` sends: top right, or across the top on a phone. */
export function Notifications() {
  const { toasts, handlers } = useToaster()
  const layer = useRef(null)
  const notice = toasts[0]
  const shownAt = notice?.createdAt

  // A popover sits in the browser's top layer. Opening it again puts it above a dialog that opened later.
  useEffect(() => {
    const el = layer.current
    if (!el.showPopover) return
    if (el.matches(':popover-open')) el.hidePopover()
    el.showPopover()
  }, [shownAt])

  const [Icon, colour, bar] = TONES[notice?.tone] ?? TONES.success
  return (
    <div
      ref={layer}
      popover="manual"
      role="status"
      className="pointer-events-none fixed inset-x-4 top-20 xl:top-26 bottom-auto m-0 block w-auto overflow-visible border-0 bg-transparent p-0 text-fg sm:left-auto sm:w-96"
    >
      {notice && (
        <div
          key={shownAt}
          onMouseEnter={handlers.startPause}
          onMouseLeave={handlers.endPause}
          onFocus={handlers.startPause}
          onBlur={handlers.endPause}
          className={`group relative flex animate-notice items-start gap-3 overflow-hidden rounded-lg border border-line bg-surface-raised py-3.5 pr-2 pl-4 shadow-dialog transition duration-240 ${
            notice.visible ? 'pointer-events-auto' : 'translate-x-6 opacity-0'
          }`}
        >
          <Icon className={`mt-0.5 size-5 shrink-0 ${colour}`} aria-hidden />
          <div className="min-w-0 flex-1">
            <p className="font-semibold break-words">{notice.message}</p>
            {notice.text && <p className="mt-0.5 text-[13px]/5 break-words text-fg-secondary">{notice.text}</p>}
            {notice.news?.actionUrl && notice.news.app !== 'shop' && (
              <Link
                to={notice.news.actionUrl}
                onClick={() => {
                  setRead(notice.news, true)
                  dismiss()
                }}
                className="mt-1.5 inline-block font-medium text-link hover:underline"
              >
                Open
              </Link>
            )}
          </div>
          <IconButton icon={CloseOutlined} label="Close notification" onClick={dismiss} className="-my-1.5" />
          <span
            aria-hidden
            style={{ animationDuration: `${notice.duration}ms` }}
            className={`absolute inset-x-0 bottom-0 h-0.5 origin-left animate-countdown group-focus-within:[animation-play-state:paused] group-hover:[animation-play-state:paused] motion-reduce:hidden ${bar}`}
          />
        </div>
      )}
    </div>
  )
}

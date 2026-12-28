import {
  ArrowDownOutlined,
  ArrowUpOutlined,
  CloseOutlined,
  LeftOutlined,
  PictureOutlined,
  RightOutlined,
  StarFilled,
  WarningFilled,
} from '@ant-design/icons'
import { useContext, useEffect, useId, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'
import { count, initials } from '../lib/format'
import { useMarker } from '../lib/motion'
import { photo } from '../lib/photo'
import { TitleSlot } from '../lib/titleSlot'

const cx = (...names) => names.filter(Boolean).join(' ')

const BUTTONS = {
  primary: 'bg-action text-on-action hover:bg-action-pressed',
  secondary: 'border border-line-strong bg-surface text-fg hover:bg-surface-muted',
  danger: 'border border-danger bg-surface text-danger hover:bg-danger-surface',
  quiet: 'text-fg-secondary hover:bg-surface-muted hover:text-fg',
  pill: 'h-9 rounded-full! border border-link px-5 text-link hover:bg-info-surface',
}

export function Button({ variant = 'secondary', icon: Icon, busy, to, className, children, ...props }) {
  const classes = cx(
    'inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-md px-4 text-sm font-medium whitespace-nowrap transition active:scale-[.965] disabled:opacity-50 disabled:active:scale-100',
    BUTTONS[variant],
    className,
  )
  const content = (
    <>
      {Icon && <Icon className="size-4.5" aria-hidden />}
      {children}
    </>
  )
  if (to) {
    return (
      <Link to={to} className={classes} {...props}>
        {content}
      </Link>
    )
  }
  return (
    <button type="button" className={classes} {...props} disabled={busy || props.disabled} aria-busy={busy || undefined}>
      {content}
    </button>
  )
}

export function IconButton({ icon: Icon, label, to, danger, className, ...props }) {
  const classes = cx(
    'inline-flex size-10 shrink-0 items-center justify-center rounded-md transition hover:bg-surface-muted active:scale-[.88] disabled:opacity-40 md:size-9',
    danger ? 'text-danger' : 'text-fg-secondary hover:text-fg',
    className,
  )
  const icon = <Icon className="size-5" aria-hidden />
  return to ? (
    <Link to={to} className={classes} aria-label={label} title={label} {...props}>
      {icon}
    </Link>
  ) : (
    <button type="button" className={classes} aria-label={label} title={label} {...props}>
      {icon}
    </button>
  )
}

const TONES = {
  neutral: ['text-fg-secondary', 'bg-dot-neutral'],
  success: ['text-success', 'bg-dot-success'],
  warning: ['text-warning', 'bg-dot-warning'],
  danger: ['text-danger', 'bg-dot-danger'],
  info: ['text-info', 'bg-dot-info'],
}

/** A state in words, with a coloured dot, or with its own icon and the words in that colour. */
export function Badge({ tone = 'neutral', icon: Icon, children }) {
  const [text, dot] = TONES[tone]
  return (
    <span className={cx('inline-flex min-h-6 items-center gap-2 text-sm whitespace-nowrap', Icon ? text : 'text-fg')}>
      {Icon ? (
        <Icon className="size-4.5" aria-hidden />
      ) : (
        <span className={cx('size-2 shrink-0 rounded-full', dot)} aria-hidden />
      )}
      {children}
    </span>
  )
}

/** `heading` names what follows, like "Order list"; the page's own title goes to the top bar. */
export function PageHeader({ title, heading, crumbs = [], actions, children }) {
  const slot = useContext(TitleSlot)
  useEffect(() => {
    document.title = `${title} · eco admin`
  }, [title])
  const name = (
    <h1
      title={title}
      className="line-clamp-2 text-base/5 font-semibold min-[360px]:text-xl/6 sm:line-clamp-1 sm:text-2xl/8 sm:break-all"
    >
      {title}
    </h1>
  )
  return (
    <>
      {slot ? createPortal(name, slot) : name}
      {(heading || crumbs.length > 0 || actions || children) && (
        <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            {heading && <h2 className="text-xl/7 font-semibold">{heading}</h2>}
            {crumbs.length > 0 && (
              <nav aria-label="Breadcrumb" className="text-fg-tertiary">
                <ol className="flex flex-wrap items-center gap-1.5">
                  {crumbs.map(([label, to]) => (
                    <li key={label} className="flex items-center gap-1.5">
                      <Link to={to} className="hover:text-fg hover:underline">
                        {label}
                      </Link>
                      <span aria-hidden>/</span>
                    </li>
                  ))}
                  <li aria-current="page" className="font-medium break-words text-fg">
                    {title}
                  </li>
                </ol>
              </nav>
            )}
            {children}
          </div>
          {actions && <div className="ml-auto flex flex-wrap items-center gap-2">{actions}</div>}
        </header>
      )}
    </>
  )
}

/** One number with its name, what it covers and, when there is one, the number before it. */
export function StatCard({ title, period, value, change, note, action, className }) {
  return (
    <section className={cx('card flex min-w-0 flex-col p-4 sm:p-5', className)}>
      <h2 className="text-base/6 font-semibold">{title}</h2>
      {period && <p className="text-[13px] text-fg-tertiary">{period}</p>}
      <p className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-2xl/9 font-semibold break-words tabular-nums sm:text-[28px]/9">{value}</span>
        {change}
      </p>
      {(note || action) && (
        <div className="mt-auto flex flex-wrap items-end justify-between gap-3 pt-3">
          <div className="text-[13px] text-fg-secondary">{note}</div>
          {action}
        </div>
      )}
    </section>
  )
}

/** Figures in a row. With `onChange` each one is a button that shows its own chart below. */
export function Figures({ label, items, value, onChange }) {
  return (
    <div
      role="group"
      aria-label={label}
      className="mb-4 grid grid-cols-2 gap-x-4 gap-y-3 sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none"
    >
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          aria-pressed={item.id === value}
          onClick={() => onChange(item.id)}
          className={cx(
            'min-w-0 rounded-t-md border-b-2 px-2 pt-1.5 pb-2.5 text-left transition-colors hover:bg-surface-muted',
            item.id === value ? 'border-action' : 'border-line',
          )}
        >
          <span className="block truncate text-xl/7 font-semibold tabular-nums">{item.text}</span>
          <span className="block text-[13px] text-fg-secondary">{item.label}</span>
        </button>
      ))}
    </div>
  )
}

export function Card({ title, action, className, children, padded = true }) {
  return (
    <section className={cx('card min-w-0', padded && 'p-4 sm:p-5', className)}>
      {title && (
        <div className={cx('flex items-center justify-between gap-3', padded ? 'mb-3' : 'px-4 pt-4 sm:px-5')}>
          <h2 className="text-lg/7 font-semibold">{title}</h2>
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

export function Field({ label, error, hint, className, children }) {
  const id = useId()
  const note = error || hint
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium">
        {label}
      </label>
      {children({
        id,
        'aria-invalid': Boolean(error),
        'aria-describedby': note ? `${id}-note` : undefined,
      })}
      {note && (
        <p id={`${id}-note`} className={cx('mt-1 text-xs', error ? 'text-danger' : 'text-fg-tertiary')}>
          {note}
        </p>
      )}
    </div>
  )
}

/** The arrow says up or down; the colour only repeats it. Nothing to compare with: no figure. */
export function Change({ value, before }) {
  const [now, then] = [Number(value), Number(before)]
  if (!then) return null
  const percent = Math.round(((now - then) / then) * 100)
  const Arrow = percent < 0 ? ArrowDownOutlined : ArrowUpOutlined
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 text-sm font-medium tabular-nums',
        percent > 0 ? 'text-success' : percent < 0 ? 'text-danger' : 'text-fg-secondary',
      )}
    >
      <span className="sr-only">{percent < 0 ? 'Down' : percent > 0 ? 'Up' : 'No change,'}</span>
      {count(Math.abs(percent))}%{percent !== 0 && <Arrow className="size-3.5" aria-hidden />}
    </span>
  )
}

export function TextField({ label, error, hint, className, ...props }) {
  return (
    <Field label={label} error={error} hint={hint} className={className}>
      {(a11y) =>
        props.rows ? <textarea className="field" {...a11y} {...props} /> : <input className="field" {...a11y} {...props} />
      }
    </Field>
  )
}

export function SelectField({ label, error, hint, className, children, ...props }) {
  return (
    <Field label={label} error={error} hint={hint} className={className}>
      {(a11y) => (
        <select className="field" {...a11y} {...props}>
          {children}
        </select>
      )}
    </Field>
  )
}

export function Switch({ label, hint, checked, onChange, disabled }) {
  const id = useId()
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <span id={id} className="text-sm font-medium">
          {label}
        </span>
        {hint && <p className="text-xs text-fg-tertiary">{hint}</p>}
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={id}
        disabled={disabled}
        onClick={(event) => onChange(!checked, event.currentTarget)}
        className={cx(
          'relative h-6 w-11 shrink-0 rounded-full border transition-colors active:after:scale-90 after:absolute after:top-1/2 after:left-0.5 after:size-4.5 after:-translate-y-1/2 after:rounded-full after:transition after:duration-240 disabled:opacity-50',
          checked
            ? 'border-action bg-action after:translate-x-5 after:bg-on-action'
            : 'border-line-control bg-surface-muted after:bg-line-control',
        )}
      />
    </div>
  )
}

/** Tabs that filter a list. `value` is the chosen tab's id. */
export function FilterTabs({ label, tabs, value, onChange }) {
  const { box, marker } = useMarker()
  return (
    <div
      ref={box}
      role="group"
      aria-label={label}
      className="relative flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg bg-mint p-1"
    >
      <span ref={marker} aria-hidden className="marker bg-surface shadow-sm dark:bg-line-strong" />
      {tabs.map((tab) => (
        <button
          key={tab.id}
          type="button"
          aria-pressed={tab.id === value}
          data-chosen={tab.id === value}
          onClick={() => onChange(tab.id)}
          className={cx(
            'relative h-8 shrink-0 rounded-md px-3.5 text-[13px] font-medium whitespace-nowrap transition-colors',
            tab.id === value ? 'text-fg' : 'text-fg-secondary hover:text-fg',
          )}
        >
          {tab.label}
          {'count' in tab && (
            // Until the number is known, its place is kept: the row does not move when it comes.
            <span aria-hidden={tab.count == null} className={cx('ml-1.5 text-fg-accent', tab.count == null && 'invisible')}>
              ({count(tab.count ?? 10)})
            </span>
          )}
        </button>
      ))}
    </div>
  )
}

export function Thumb({ src, alt = '', className = 'size-10', width = 160 }) {
  return (
    <span
      className={cx(
        'flex shrink-0 items-center justify-center overflow-hidden rounded-thumb bg-surface-muted text-fg-tertiary',
        className,
      )}
    >
      {src ? (
        <img src={photo(src, width)} alt={alt} loading="lazy" className="size-full object-cover" />
      ) : (
        <PictureOutlined className="size-5" aria-hidden />
      )}
    </span>
  )
}

export function Avatar({ user, className = 'size-10 text-sm' }) {
  return (
    <span
      className={cx(
        'flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-mint font-semibold text-fg-accent',
        className,
      )}
    >
      {user?.avatarUrl ? (
        <img src={photo(user.avatarUrl, 160)} alt="" loading="lazy" className="size-full object-cover" />
      ) : (
        initials(user?.fullName)
      )}
    </span>
  )
}

export function Stars({ rating }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="flex" aria-hidden>
        {[1, 2, 3, 4, 5].map((n) => (
          <StarFilled key={n} className={cx('size-4', n <= rating ? 'text-rating' : 'text-line-strong')} />
        ))}
      </span>
      <span className="text-[13px] text-fg-secondary">
        {rating}
        <span className="sr-only"> out of 5 stars</span>
      </span>
    </span>
  )
}

export function Empty({ title, children }) {
  return (
    <div className="px-6 py-14 text-center">
      <p className="text-base font-semibold">{title}</p>
      {children && <div className="mx-auto mt-1 max-w-sm text-fg-secondary">{children}</div>}
    </div>
  )
}

export function LoadError({ error, onRetry }) {
  return (
    <div role="alert" className="px-6 py-14 text-center">
      <WarningFilled className="mx-auto size-6 text-danger" aria-hidden />
      <p className="mt-2 text-base font-semibold">This could not be loaded</p>
      <p className="mx-auto mt-1 mb-4 max-w-sm text-fg-secondary">{error.message}</p>
      {onRetry && <Button onClick={onRetry}>Try again</Button>}
    </div>
  )
}

export const Skeleton = ({ className }) => <div className={cx('animate-pulse rounded-thumb bg-surface-muted', className)} />

/** Grey cards where the real ones will be: the grid they stand in, and the height of each. */
export const Blocks = ({ className, heights }) => (
  <div className={cx('grid', className)}>
    {heights.map((height, i) => (
      <Skeleton key={i} className={cx('rounded-card', height)} />
    ))}
  </div>
)

/** What stands in for something that is still loading: read out as one word, shown as its outline. */
export const Outline = ({ children }) => (
  <>
    <p role="status" className="sr-only">
      Loading
    </p>
    {children ?? <Blocks className="gap-4 md:grid-cols-2" heights={['h-40', 'h-40', 'h-72 md:col-span-2']} />}
  </>
)

/** Shows the page once its data is in; until then its `outline` or the error. */
export function Loaded({ state, outline, children }) {
  if (state.error)
    return (
      <div className="card">
        <LoadError error={state.error} onRetry={state.reload} />
      </div>
    )
  return state.data ? children(state.data) : <Outline>{outline}</Outline>
}

/** The first, the last and the pages around this one; null is a gap. */
function pagesAround(page, last) {
  const near = [1, page - 1, page, page + 1, last].filter((n, i, all) => n >= 1 && n <= last && all.indexOf(n) === i)
  return near.flatMap((n, i) => (i && n - near[i - 1] > 1 ? [null, n] : [n]))
}

export function Pager({ pagination, onPage, noun }) {
  const { page, limit, total, totalPages, hasNext, hasPrev } = pagination
  if (!total) return null
  return (
    <nav aria-label="Pages" className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-5">
      <Button icon={LeftOutlined} aria-label="Previous page" disabled={!hasPrev} onClick={() => onPage(page - 1)}>
        <span className="max-sm:hidden">Previous</span>
      </Button>
      <span className="flex flex-col items-center gap-1.5">
        {totalPages > 1 && (
          <span className="flex items-center gap-1">
            {pagesAround(page, totalPages).map((n, i) =>
              n ? (
                <button
                  key={n}
                  type="button"
                  aria-label={`Page ${n}`}
                  aria-current={n === page ? 'page' : undefined}
                  onClick={() => n !== page && onPage(n)}
                  className={cx(
                    'h-9 min-w-9 rounded-md px-2 font-medium tabular-nums transition-colors',
                    n === page ? 'bg-mint text-fg-accent' : 'text-fg-secondary hover:bg-surface-muted',
                  )}
                >
                  {count(n)}
                </button>
              ) : (
                <span key={`gap-${i}`} aria-hidden className="px-1 text-fg-tertiary">
                  …
                </span>
              ),
            )}
          </span>
        )}
        <span className="text-[13px] text-fg-secondary">
          {count((page - 1) * limit + 1)}–{count(Math.min(page * limit, total))} of {count(total)} {noun}
        </span>
      </span>
      <Button aria-label="Next page" disabled={!hasNext} onClick={() => onPage(page + 1)}>
        <span className="max-sm:hidden">Next</span>
        <RightOutlined className="size-4.5" aria-hidden />
      </Button>
    </nav>
  )
}

export function Dialog({ title, onClose, children, wide }) {
  const ref = useRef(null)
  const id = useId()
  useEffect(() => {
    const dialog = ref.current
    dialog.showModal()
    return () => dialog.close()
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      className={cx(
        'm-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] overflow-y-auto rounded-xl bg-surface-raised p-5 text-fg shadow-dialog sm:p-6',
        wide ? 'max-w-2xl' : 'max-w-md',
      )}
    >
      <div className="mb-3 flex items-start justify-between gap-4">
        <h2 id={id} className="text-lg/7 font-semibold">
          {title}
        </h2>
        <IconButton icon={CloseOutlined} label="Close" onClick={onClose} className="-mt-1.5 -mr-1.5" />
      </div>
      {children}
    </dialog>
  )
}

/** Says what will happen, then waits for a clear yes. */
export function ConfirmDialog({ title, children, confirm, danger, busy, onConfirm, onClose }) {
  return (
    <Dialog title={title} onClose={onClose}>
      <div className="text-fg-secondary">{children}</div>
      <div className="mt-6 flex flex-wrap justify-end gap-2">
        <Button onClick={onClose}>Go back</Button>
        <Button variant={danger ? 'danger' : 'primary'} busy={busy} onClick={onConfirm}>
          {confirm}
        </Button>
      </div>
    </Dialog>
  )
}

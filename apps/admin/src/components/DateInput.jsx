import { CalendarOutlined, LeftOutlined, RightOutlined } from '@ant-design/icons'
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { today } from '../lib/format'
import { clampDay, dayName, moveDays, moveMonths, MONTHS, WEEKDAYS, weeksOf } from '../lib/calendar'
import { Field, IconButton } from './ui'

const STEPS = {
  ArrowLeft: (day) => moveDays(day, -1),
  ArrowRight: (day) => moveDays(day, 1),
  ArrowUp: (day) => moveDays(day, -7),
  ArrowDown: (day) => moveDays(day, 7),
  PageUp: (day) => moveMonths(day, -1),
  PageDown: (day) => moveMonths(day, 1),
}

function Calendar({ field, label, value, min, max, range, onPick, onClear, onClose }) {
  const now = today()
  const [day, setDay] = useState(() => clampDay(value || now, min, max))
  const box = useRef(null)
  const moved = useRef(true) // the keyboard's place moved, so the focus follows
  const year = Number(day.slice(0, 4))
  const years = []
  const lastYear = max ? Number(max.slice(0, 4)) : Math.max(year, Number(now.slice(0, 4))) + 5
  const firstYear = min ? Number(min.slice(0, 4)) : Math.min(year, lastYear - 10)
  for (let y = lastYear; y >= firstYear; y -= 1) years.push(y)

  // Below the field, or above it when there is no room below.
  useLayoutEffect(() => {
    const el = box.current
    const place = () => {
      const at = field.current.getBoundingClientRect()
      const below = at.bottom + 4
      const above = at.top - el.offsetHeight - 4
      el.style.top = `${below + el.offsetHeight > window.innerHeight - 8 && above >= 8 ? above : below}px`
      el.style.left = `${Math.max(8, Math.min(at.left, window.innerWidth - el.offsetWidth - 8))}px`
    }
    el.showPopover?.()
    place()
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [field])

  useEffect(() => {
    if (moved.current) box.current.querySelector('[data-day][tabindex="0"]')?.focus({ preventScroll: true })
    moved.current = false
  }, [day])

  const go = (next, follow) => {
    moved.current = follow
    setDay(clampDay(next, min, max))
  }
  const onKeyDown = (event) => {
    const step = event.target.closest('[data-day]') && STEPS[event.key]
    if (!step) return
    event.preventDefault()
    go(step(day), true)
  }
  const outside = (d) => (min && d < min) || (max && d > max)
  const month = day.slice(0, 7)
  const link = 'h-9 rounded-md px-3 font-medium text-link transition-colors hover:bg-info-surface'

  return (
    <div
      ref={box}
      popover="auto"
      role="dialog"
      aria-label={label}
      onKeyDown={onKeyDown}
      onToggle={(event) => event.newState === 'closed' && onClose()}
      className="fixed inset-auto m-0 w-76 rounded-lg border border-line bg-surface-raised p-3 text-sm text-fg shadow-dialog"
    >
      <div className="mb-2 flex items-center gap-1">
        <IconButton
          icon={LeftOutlined}
          label="Previous month"
          disabled={Boolean(min) && month <= min.slice(0, 7)}
          onClick={() => go(moveMonths(day, -1), false)}
        />
        <div className="flex min-w-0 flex-1 justify-center gap-1.5">
          <select
            aria-label="Month"
            className="field h-9 w-30 font-medium"
            value={Number(day.slice(5, 7)) - 1}
            onChange={(event) => go(moveMonths(day, event.target.value - (day.slice(5, 7) - 1)), false)}
          >
            {MONTHS.map((name, i) => {
              const own = `${day.slice(0, 4)}-${String(i + 1).padStart(2, '0')}`
              return (
                <option key={name} value={i} disabled={(min && own < min.slice(0, 7)) || (max && own > max.slice(0, 7))}>
                  {name}
                </option>
              )
            })}
          </select>
          <select
            aria-label="Year"
            className="field h-9 w-21 font-medium"
            value={year}
            onChange={(event) => go(moveMonths(day, (event.target.value - year) * 12), false)}
          >
            {years.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </div>
        <IconButton
          icon={RightOutlined}
          label="Next month"
          disabled={Boolean(max) && month >= max.slice(0, 7)}
          onClick={() => go(moveMonths(day, 1), false)}
        />
      </div>
      <table className="w-full table-fixed border-separate border-spacing-x-0 border-spacing-y-0.5 text-center tabular-nums">
        <thead>
          <tr>
            {WEEKDAYS.map((name) => (
              <th key={name} scope="col" abbr={name} className="h-8 text-xs font-medium text-fg-tertiary">
                {name.slice(0, 2)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {weeksOf(day).map((week) => (
            <tr key={week[0]}>
              {week.map((d) => {
                const chosen = d === value
                const between = range?.from && range?.to && d >= range.from && d <= range.to
                const ends = between && [d === range.from && 'rounded-l-full', d === range.to && 'rounded-r-full']
                return (
                  <td key={d} className={`p-0 ${between ? `bg-mint ${ends.filter(Boolean).join(' ')}` : ''}`}>
                    <button
                      type="button"
                      data-day={d}
                      tabIndex={d === day ? 0 : -1}
                      disabled={outside(d)}
                      aria-label={dayName(d)}
                      aria-pressed={chosen}
                      aria-current={d === now ? 'date' : undefined}
                      onClick={() => onPick(d)}
                      className={`mx-auto grid size-9 place-items-center rounded-full transition-colors disabled:text-fg-tertiary disabled:opacity-50 ${
                        chosen
                          ? 'bg-action font-bold text-on-action'
                          : `enabled:hover:bg-surface-muted ${d === now ? 'font-bold text-fg-accent inset-ring inset-ring-action' : ''} ${
                              d.slice(0, 7) === month ? '' : 'text-fg-tertiary'
                            }`
                      }`}
                    >
                      {Number(d.slice(8))}
                    </button>
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-1.5 flex justify-between border-t border-line pt-1.5">
        {onClear ? (
          <button type="button" className={link} onClick={onClear}>
            Clear
          </button>
        ) : (
          <span />
        )}
        {!outside(now) && (
          <button type="button" className={link} onClick={() => onPick(now)}>
            Today
          </button>
        )}
      </div>
    </div>
  )
}

/**
 * A date field with the admin's own calendar. It is still the browser's field, so
 * typing, forms and checks work as always; a phone shows its own picker. `time`
 * makes it a date and time field, and is the time a picked day starts with.
 * `range` ({ from, to }) shades the days of a period.
 */
export function DateInput({ className = '', range, time, ...props }) {
  const box = useRef(null)
  const input = useRef(null)
  const wasOpen = useRef(false)
  const [open, setOpen] = useState(null) // the field's value while the calendar is open
  const day = (value) => value?.slice(0, 10)

  // As if it was typed, so onChange runs whether or not React holds the value.
  const write = (value) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input.current, value)
    input.current.dispatchEvent(new Event('input', { bubbles: true }))
    setOpen(null)
    input.current.focus()
  }
  const show = () => setOpen(input.current.value)
  const own = () => window.matchMedia?.('(pointer: fine)').matches ?? true

  return (
    <span ref={box} className={`relative inline-block w-full ${className}`}>
      <input
        {...props}
        ref={input}
        type={time ? 'datetime-local' : 'date'}
        className="field date-field"
        // Some browsers open their own calendar on a click or on these keys.
        onClick={(event) => own() && event.preventDefault()}
        onKeyDown={(event) => {
          if (event.key !== ' ' && event.key !== 'F4' && !(event.altKey && event.key === 'ArrowDown')) return
          if (!own()) return
          event.preventDefault()
          show()
        }}
      />
      <button
        type="button"
        aria-label="Open the calendar"
        title="Open the calendar"
        aria-haspopup="dialog"
        aria-expanded={open !== null}
        disabled={props.disabled}
        // Pressing it while the calendar is open closes it, before the click arrives.
        onPointerDown={() => {
          wasOpen.current = open !== null
        }}
        onClick={() => {
          if (open !== null || wasOpen.current) setOpen(null)
          else show()
          wasOpen.current = false
        }}
        className="absolute inset-y-px right-px grid w-9 not-pointer-fine:hidden place-items-center rounded-r-input text-fg-secondary transition-colors hover:text-fg"
      >
        <CalendarOutlined className="size-4.5" aria-hidden />
      </button>
      {open !== null && (
        <Calendar
          field={box}
          label="Choose a date"
          value={day(open)}
          min={day(props.min)}
          max={day(props.max)}
          range={range}
          onPick={(d) => write(time ? `${d}T${open.slice(11, 16) || time}` : d)}
          onClear={!props.required && open ? () => write('') : undefined}
          onClose={() => setOpen(null)}
        />
      )}
    </span>
  )
}

/** A date field with its name beside it, for a row of filters. */
export function DateFilter({ label, value, onChange, className = 'w-full sm:w-auto', ...props }) {
  const id = useId()
  return (
    <span className={`flex items-center gap-2 text-[13px] text-fg-secondary ${className}`}>
      <label htmlFor={id} className="w-9 sm:w-auto">
        {label}
      </label>
      <DateInput id={id} className="sm:w-38" value={value ?? ''} onChange={(e) => onChange(e.target.value)} {...props} />
    </span>
  )
}

/** A date with the admin's calendar; with `time` also the time (see DateInput). */
export function DateField({ label, error, hint, className, ...props }) {
  return (
    <Field label={label} error={error} hint={hint} className={className}>
      {(a11y) => <DateInput {...a11y} {...props} />}
    </Field>
  )
}

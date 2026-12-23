import { useLayoutEffect, useRef } from 'react'
import { isStill } from '../lib/motion'

const COUNT_MS = 520

/**
 * A number that counts to its value, and on from the old value when it changes.
 * Screen readers get the final number only. `format` must be a stable function.
 */
export function CountUp({ value, format }) {
  const node = useRef(null)
  const shown = useRef(null)
  useLayoutEffect(() => {
    // On a page seen before, the number is simply there.
    shown.current ??= node.current.closest('[data-seen]') ? value : 0
    const from = shown.current
    const finish = () => {
      shown.current = value
      node.current.textContent = format(value)
    }
    if (isStill() || from === value) return finish()
    let frame
    const start = performance.now()
    const step = (now) => {
      const t = Math.min((now - start) / COUNT_MS, 1)
      if (t === 1) return finish()
      shown.current = Math.round(from + (value - from) * (1 - (1 - t) ** 4))
      node.current.textContent = format(shown.current)
      frame = requestAnimationFrame(step)
    }
    step(start)
    return () => cancelAnimationFrame(frame)
  }, [value, format])
  return (
    <>
      <span className="sr-only">{format(value)}</span>
      <span ref={node} aria-hidden className="tabular-nums" />
    </>
  )
}

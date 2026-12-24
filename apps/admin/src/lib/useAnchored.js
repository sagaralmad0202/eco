import { useLayoutEffect, useRef } from 'react'

/**
 * Opens a popover next to `anchor` (a ref) and keeps it there: below, or above
 * when there is no room below. `end` lines up the right edges.
 */
export function useAnchored(anchor, { end = false } = {}) {
  const box = useRef(null)
  useLayoutEffect(() => {
    const el = box.current
    const place = () => {
      const at = anchor.current.getBoundingClientRect()
      const below = at.bottom + 4
      const above = at.top - el.offsetHeight - 4
      const left = end ? at.right - el.offsetWidth : at.left
      el.style.top = `${below + el.offsetHeight > window.innerHeight - 8 && above >= 8 ? above : below}px`
      el.style.left = `${Math.max(8, Math.min(left, window.innerWidth - el.offsetWidth - 8))}px`
    }
    el.showPopover?.()
    place()
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [anchor, end])
  return box
}

import { useLayoutEffect, useRef } from 'react'

/** True when nothing should move: the system asks for it, or there is no screen (tests). */
export const isStill = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true

/**
 * One highlight that slides to the chosen item. Put `box` on a positioned
 * container, `marker` on an empty span in it, and data-chosen on the item.
 */
export function useMarker() {
  const box = useRef(null)
  const marker = useRef(null)
  useLayoutEffect(() => {
    const place = () => {
      const chosen = box.current?.querySelector('[data-chosen="true"]')
      const style = marker.current?.style
      if (!style) return
      style.opacity = chosen?.offsetWidth ? 1 : 0
      if (!chosen?.offsetWidth) return
      style.width = `${chosen.offsetWidth}px`
      style.height = `${chosen.offsetHeight}px`
      style.transform = `translate(${chosen.offsetLeft}px, ${chosen.offsetTop}px)`
    }
    place()
    if (!window.ResizeObserver) return undefined
    const observer = new ResizeObserver(place)
    observer.observe(box.current)
    return () => observer.disconnect()
  })
  return { box, marker }
}

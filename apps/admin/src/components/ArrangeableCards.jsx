import { ArrowLeftOutlined, ArrowRightOutlined, HolderOutlined } from '@ant-design/icons'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { moveTo } from '../lib/cardOrder'

// How much of the 12 columns a card takes. Names, so every card stays legible on a phone.
const SIZE = {
  small: 'col-span-12 md:col-span-4',
  third: 'col-span-12 md:col-span-6 xl:col-span-4',
  side: 'col-span-12 xl:col-span-4',
  half: 'col-span-12 xl:col-span-6',
  wide: 'col-span-12 xl:col-span-8',
  full: 'col-span-12',
}
const EDGE = 90 // px from the top or bottom of the window where the page starts to scroll along
const SETTLE = 24 // px the pointer must travel before the cards make way again

const stillness = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const slide = (el, from) => {
  if (!stillness()) {
    el.animate([{ transform: from }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(0.2, 0, 0, 1)' })
  }
}

const Tool = ({ label, icon: Icon, className = '', ...props }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    className={`grid size-9 place-items-center rounded-full transition-colors hover:bg-surface-muted disabled:opacity-35 ${className}`}
    {...props}
  >
    <Icon className="size-4.5" aria-hidden />
  </button>
)

/**
 * Cards in the order the admin likes. `cards` is [{ id, name, size, content }].
 * While `arranging`, a mouse picks a card up anywhere and a finger by its
 * handle (the rest of the card still scrolls the page). The arrows and the
 * arrow keys do the same without dragging.
 */
export function ArrangeableCards({ cards, order, onOrder, arranging }) {
  const grid = useRef(null)
  const drag = useRef(null)
  const places = useRef(new Map())
  const [held, setHeld] = useState(null)
  const [said, setSaid] = useState('')
  const byId = new Map(cards.map((card) => [card.id, card]))
  // While arranging only the CSS order changes: moving the elements themselves
  // would restart their charts and lose the keyboard focus.
  const shown = arranging ? cards : order.map((id) => byId.get(id))

  /** Keeps the held card under the pointer, wherever its own place in the grid is. */
  const follow = () => {
    const { el, x, y, grabX, grabY } = drag.current
    const box = grid.current.getBoundingClientRect()
    el.style.transform = `translate(${x - box.left - grabX - el.offsetLeft}px, ${y - box.top - grabY - el.offsetTop}px)`
  }

  useLayoutEffect(() => {
    if (!arranging) {
      places.current.clear()
      return
    }
    for (const el of grid.current.children) {
      const before = places.current.get(el.dataset.card)
      const now = { x: el.offsetLeft, y: el.offsetTop }
      places.current.set(el.dataset.card, now)
      if (drag.current?.el === el) follow()
      else if (before && (before.x !== now.x || before.y !== now.y)) {
        slide(el, `translate(${before.x - now.x}px, ${before.y - now.y}px)`)
      }
    }
  })
  useEffect(() => () => cancelAnimationFrame(drag.current?.frame), [])

  const makeWay = () => {
    const d = drag.current
    if (Math.hypot(d.x - d.movedX, d.y - d.movedY) < SETTLE) return
    const box = grid.current.getBoundingClientRect()
    const x = d.x - box.left
    const y = d.y - box.top
    const over = [...grid.current.children].find(
      (el) =>
        el !== d.el &&
        x >= el.offsetLeft &&
        x <= el.offsetLeft + el.offsetWidth &&
        y >= el.offsetTop &&
        y <= el.offsetTop + el.offsetHeight,
    )
    if (!over) return
    d.movedX = d.x
    d.movedY = d.y
    onOrder((current) => moveTo(current, d.id, current.indexOf(over.dataset.card)))
  }

  const tick = () => {
    const d = drag.current
    if (!d) return
    const near = d.y < EDGE ? d.y - EDGE : Math.max(0, d.y - (window.innerHeight - EDGE))
    if (near) {
      const before = window.scrollY
      window.scrollBy({ top: Math.max(-EDGE, Math.min(EDGE, near)) / 5, behavior: 'instant' })
      if (window.scrollY !== before) {
        d.movedY -= window.scrollY - before
        follow()
        makeWay()
      }
    }
    d.frame = requestAnimationFrame(tick)
  }

  const pickUp = (event) => {
    if (!arranging || event.button !== 0 || drag.current) return
    const el = event.target.closest('[data-card]')
    const handle = event.target.closest('[data-handle]')
    if (!el || (!handle && (event.pointerType !== 'mouse' || event.target.closest('button')))) return
    const box = el.getBoundingClientRect()
    const { clientX: x, clientY: y } = event
    drag.current = { id: el.dataset.card, el, x, y, movedX: x, movedY: y, grabX: x - box.left, grabY: y - box.top }
    grid.current.setPointerCapture(event.pointerId)
    drag.current.frame = requestAnimationFrame(tick)
    setHeld(el.dataset.card)
  }
  const carry = (event) => {
    if (!drag.current) return
    drag.current.x = event.clientX
    drag.current.y = event.clientY
    follow()
    makeWay()
  }
  const putDown = () => {
    const d = drag.current
    if (!d) return
    cancelAnimationFrame(d.frame)
    drag.current = null
    const from = d.el.style.transform
    d.el.style.transform = ''
    if (from) slide(d.el, from)
    setHeld(null)
    setSaid(`${byId.get(d.id).name}: place ${order.indexOf(d.id) + 1} of ${order.length}`)
  }

  const step = (id, by) => {
    const next = moveTo(order, id, order.indexOf(id) + by)
    onOrder(next)
    setSaid(`${byId.get(id).name}: place ${next.indexOf(id) + 1} of ${next.length}`)
  }

  return (
    <>
      <div
        ref={grid}
        className={`relative grid grid-flow-dense grid-cols-12 gap-3 sm:gap-4 ${arranging ? 'select-none' : 'stagger'}`}
        onPointerDown={pickUp}
        onPointerMove={carry}
        onPointerUp={putDown}
        onPointerCancel={putDown}
      >
        {shown.map(({ id, name, size, content }) => {
          const place = order.indexOf(id)
          return (
            <div
              key={id}
              data-card={id}
              style={arranging ? { order: place } : undefined}
              className={`relative grid min-w-0 ${SIZE[size]} ${arranging ? 'rounded-card outline-2 outline-offset-2 outline-line-control outline-dashed' : ''} ${
                held === id ? 'z-20 cursor-grabbing shadow-dialog' : arranging ? 'cursor-grab' : ''
              }`}
            >
              <div inert={arranging} className={`grid min-w-0 ${arranging && held !== id ? 'opacity-60' : ''}`}>
                {content}
              </div>
              {arranging && (
                <div
                  role="group"
                  aria-label={name}
                  className="absolute top-2 right-2 flex animate-pop items-center rounded-full border border-line bg-surface-raised p-0.5 shadow-popover"
                >
                  <Tool
                    label={`Move ${name} back`}
                    icon={ArrowLeftOutlined}
                    disabled={place === 0}
                    onClick={() => step(id, -1)}
                  />
                  <Tool
                    data-handle
                    label={`Drag ${name}, or use the arrow keys`}
                    icon={HolderOutlined}
                    className="cursor-grab touch-none"
                    onKeyDown={(event) => {
                      const by = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key]
                      if (!by) return
                      event.preventDefault()
                      step(id, by)
                    }}
                  />
                  <Tool
                    label={`Move ${name} forward`}
                    icon={ArrowRightOutlined}
                    disabled={place === order.length - 1}
                    onClick={() => step(id, 1)}
                  />
                </div>
              )}
            </div>
          )
        })}
      </div>
      <p role="status" className="sr-only">
        {said}
      </p>
    </>
  )
}

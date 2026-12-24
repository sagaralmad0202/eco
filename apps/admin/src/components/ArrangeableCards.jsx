import { HolderOutlined } from '@ant-design/icons'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { arrange, moveTo } from '../lib/cardOrder'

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

const START = 6 // px the mouse must travel before a press becomes a drag
// Pressing one of these does what it always does. Text in tables can still be selected.
const BUSY =
  'a, button, input, select, textarea, label, summary, table, [role="button"], [role="tab"], [role="slider"], [contenteditable]'

const stillness = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const slide = (el, from) => {
  if (!stillness()) {
    el.animate([{ transform: from }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(0.2, 0, 0, 1)' })
  }
}

/**
 * Cards in the order the admin likes. `cards` is [{ id, name, size, content }].
 * A mouse picks a card up anywhere that is not a link, a button or a table. A
 * finger uses the handle on the card's top edge, so the rest still scrolls the
 * page. With the handle focused, the arrow keys move the card.
 */
export function ArrangeableCards({ cards, order, onOrder }) {
  const grid = useRef(null)
  const drag = useRef(null)
  const places = useRef(new Map())
  const [held, setHeld] = useState(null)
  const [said, setSaid] = useState('')
  // The elements keep the order they had when the page opened and only the CSS
  // order changes: moving them would restart their charts and lose the focus.
  const [first] = useState(order)
  const byId = new Map(cards.map((card) => [card.id, card]))
  const elements = arrange(
    first,
    cards.map((card) => card.id),
  )

  /** Changes the order. The cards that make way slide there from where they are now. */
  const reorder = (change) => {
    for (const el of grid.current.children) places.current.set(el.dataset.card, { x: el.offsetLeft, y: el.offsetTop })
    onOrder(change)
  }

  /** Keeps the held card under the pointer, wherever its own place in the grid is. */
  const follow = () => {
    const { el, x, y, grabX, grabY } = drag.current
    const box = grid.current.getBoundingClientRect()
    el.style.transform = `translate(${x - box.left - grabX - el.offsetLeft}px, ${y - box.top - grabY - el.offsetTop}px)`
  }

  useLayoutEffect(() => {
    if (drag.current?.moving) follow()
    if (!places.current.size) return
    for (const el of grid.current.children) {
      const before = places.current.get(el.dataset.card)
      if (!before || drag.current?.el === el) continue
      const x = before.x - el.offsetLeft
      const y = before.y - el.offsetTop
      if (x || y) slide(el, `translate(${x}px, ${y}px)`)
    }
    places.current.clear()
  })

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
    reorder((current) => moveTo(current, d.id, current.indexOf(over.dataset.card)))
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
    if (event.button !== 0 || drag.current?.moving) return
    const el = event.target.closest('[data-card]')
    const handle = event.target.closest('[data-handle]')
    if (!el || (!handle && (event.pointerType !== 'mouse' || event.target.closest(BUSY)))) return
    const box = el.getBoundingClientRect()
    const { clientX: x, clientY: y, pointerId } = event
    const id = el.dataset.card
    drag.current = { id, el, pointerId, x, y, movedX: x, movedY: y, grabX: x - box.left, grabY: y - box.top, order }
  }
  const carry = (event) => {
    const d = drag.current
    if (!d || d.pointerId !== event.pointerId) return
    if (!d.moving) {
      if (!event.buttons) drag.current = null // let go outside the cards
      if (!event.buttons || Math.hypot(event.clientX - d.x, event.clientY - d.y) < START) return
      d.moving = true
      grid.current.setPointerCapture(event.pointerId)
      d.frame = requestAnimationFrame(tick)
      setHeld(d.id)
    }
    d.x = event.clientX
    d.y = event.clientY
    follow()
    makeWay()
  }
  const putDown = () => {
    const d = drag.current
    drag.current = null
    if (!d?.moving) return
    cancelAnimationFrame(d.frame)
    const from = d.el.style.transform
    d.el.style.transform = ''
    if (from) slide(d.el, from)
    setHeld(null)
    setSaid(`${byId.get(d.id).name}: place ${order.indexOf(d.id) + 1} of ${order.length}`)
  }

  // Escape puts the card back where it was picked up.
  useEffect(() => {
    if (!held) return
    const cancel = (event) => {
      const d = drag.current
      if (event.key !== 'Escape' || !d) return
      cancelAnimationFrame(d.frame)
      d.el.style.transform = ''
      drag.current = null
      setHeld(null)
      onOrder(d.order)
    }
    window.addEventListener('keydown', cancel)
    return () => window.removeEventListener('keydown', cancel)
  }, [held, onOrder])
  useEffect(() => () => cancelAnimationFrame(drag.current?.frame), [])

  const step = (id, by) => {
    const next = moveTo(order, id, order.indexOf(id) + by)
    reorder(next)
    setSaid(`${byId.get(id).name}: place ${next.indexOf(id) + 1} of ${next.length}`)
  }

  return (
    <>
      <div
        ref={grid}
        className={`stagger relative grid grid-flow-dense grid-cols-12 gap-3 select-none sm:gap-4 [&_table]:select-text ${held ? 'cursor-grabbing' : ''}`}
        onPointerDown={pickUp}
        onPointerMove={carry}
        onPointerUp={putDown}
        onPointerCancel={putDown}
        onDragStart={(event) => event.preventDefault()}
      >
        {elements.map((id) => {
          const { name, size, content } = byId.get(id)
          return (
            <div
              key={id}
              data-card={id}
              style={{ order: order.indexOf(id) }}
              className={`group/card relative grid min-w-0 ${SIZE[size]} ${held === id ? 'z-20 rounded-card shadow-dialog' : ''}`}
            >
              {content}
              <button
                type="button"
                data-handle
                aria-label={`Move ${name}: drag, or use the arrow keys`}
                title="Drag to move"
                onKeyDown={(event) => {
                  const by = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key]
                  if (!by) return
                  event.preventDefault()
                  step(id, by)
                }}
                className={`absolute -top-3 left-1/2 grid h-6 w-11 -translate-x-1/2 cursor-grab touch-none place-items-center rounded-full border border-line bg-surface-raised text-fg-secondary shadow-popover transition-opacity before:absolute before:-inset-2 focus-visible:opacity-100 pointer-fine:opacity-0 pointer-fine:group-hover/card:opacity-100 ${held === id ? 'pointer-fine:opacity-100' : ''}`}
              >
                <HolderOutlined className="size-4 rotate-90" aria-hidden />
              </button>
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

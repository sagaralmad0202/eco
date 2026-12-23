import { useEffect, useRef } from 'react'
import { isStill } from '../lib/motion'

const MAX = 24 // degrees

/**
 * A clothing tag on a string. It swings when the pointer brushes past and turns
 * over to its care label while the password is typed. `nudge` pushes it once
 * whenever the number changes. Only decoration: it is hidden from screen readers.
 */
export function SwingTag({ turned, nudge }) {
  const node = useRef(null)
  const push = useRef(() => {})

  useEffect(() => {
    if (isStill()) return undefined
    let angle = 0
    let speed = 0
    let frame = null
    let before = 0
    const step = (now) => {
      const dt = Math.min((now - before) / 1000, 0.032)
      before = now
      speed += (-38 * angle - 1.9 * speed) * dt // gravity, then the air
      angle += speed * dt
      if (Math.abs(angle) > MAX) {
        angle = Math.sign(angle) * MAX
        speed *= -0.3
      }
      const resting = Math.abs(angle) < 0.05 && Math.abs(speed) < 0.05
      node.current.style.transform = `rotate(${resting ? 0 : angle}deg)`
      frame = resting ? null : requestAnimationFrame(step)
    }
    push.current = (force) => {
      speed += force
      if (frame) return
      before = performance.now()
      frame = requestAnimationFrame(step)
    }
    const area = node.current.parentElement
    const onMove = (event) => {
      const box = node.current.getBoundingClientRect()
      const near = event.clientX > box.left - 20 && event.clientX < box.right + 20 && event.clientY < box.bottom + 20
      if (near) push.current(Math.max(Math.min(-event.movementX * 0.9, 24), -24))
    }
    area.addEventListener('pointermove', onMove)
    push.current(70) // it has just been hung up
    return () => {
      area.removeEventListener('pointermove', onMove)
      cancelAnimationFrame(frame)
    }
  }, [])

  useEffect(() => {
    if (nudge) push.current(110)
  }, [nudge])

  const side =
    'absolute inset-0 flex flex-col rounded-[22px] bg-tag px-7 pt-14 pb-7 text-on-tag shadow-dialog backface-hidden'
  const hole = <span className="absolute top-5 left-1/2 size-4 -translate-x-1/2 rounded-full bg-showcase" />
  return (
    <div ref={node} aria-hidden className="flex origin-top flex-col items-center select-none max-lg:[zoom:0.6]">
      <span className="h-14 w-px bg-on-showcase/60 lg:h-[18vh]" />
      <div className="-mt-7 h-84 w-58 perspective-distant">
        <div
          className={`relative size-full transition-transform duration-520 ease-standard transform-3d ${turned ? 'rotate-y-180' : ''}`}
        >
          <div className={side}>
            {hole}
            <p className="text-6xl font-bold tracking-tighter">eco</p>
            <p className="mt-1 text-lg">Admin</p>
            <dl className="mt-auto space-y-1.5 border-t border-on-tag/20 pt-4 text-[13px]">
              {[
                ['For', 'Running the shop'],
                ['Fit', 'One admin'],
              ].map(([name, value]) => (
                <div key={name} className="flex justify-between gap-3">
                  <dt className="opacity-70">{name}</dt>
                  <dd className="font-medium">{value}</dd>
                </div>
              ))}
            </dl>
            <span className="mt-4 h-9 bg-[repeating-linear-gradient(90deg,currentColor_0_2px,transparent_2px_5px,currentColor_5px_6px,transparent_6px_9px,currentColor_9px_12px,transparent_12px_14px)]" />
          </div>
          <div className={`${side} rotate-y-180`}>
            {hole}
            <p className="text-2xl/7 font-semibold tracking-tight">Password care</p>
            <ul className="mt-5 space-y-3 text-[15px]/5">
              <li>Do not share.</li>
              <li>Do not write it down.</li>
              <li>Sign out on shared computers.</li>
            </ul>
            <p className="mt-auto text-3xl font-bold tracking-tighter">eco</p>
          </div>
        </div>
      </div>
    </div>
  )
}

import { useSyncExternalStore } from 'react'

const KEY = 'eco-admin-theme'
const media = window.matchMedia?.('(prefers-color-scheme: dark)')
const listeners = new Set()

function read() {
  try {
    return localStorage.getItem(KEY)
  } catch {
    return null
  }
}
let choice = read()
const isDark = () => (choice ? choice === 'dark' : Boolean(media?.matches))

function apply() {
  document.documentElement.classList.toggle('dark', isDark())
  listeners.forEach((listener) => listener())
}
apply()
media?.addEventListener('change', apply)

/** `from` is the switch that was used: the new colours open as a circle from there. */
export function setDark(dark, from) {
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true
  if (still || !from || !document.startViewTransition) return change(dark)
  const box = from.getBoundingClientRect()
  const { style } = document.documentElement
  style.setProperty('--theme-x', `${box.x + box.width / 2}px`)
  style.setProperty('--theme-y', `${box.y + box.height / 2}px`)
  document.startViewTransition(() => change(dark))
}

function change(dark) {
  choice = dark ? 'dark' : 'light'
  try {
    localStorage.setItem(KEY, choice)
  } catch {
    // Private window: the choice lasts until the tab closes.
  }
  apply()
}

const subscribe = (listener) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}
export const useDark = () => useSyncExternalStore(subscribe, isDark)

const wide = window.matchMedia?.('(min-width: 768px)')
const subscribeWide = (listener) => {
  wide?.addEventListener('change', listener)
  return () => wide?.removeEventListener('change', listener)
}
/** Tables from 768 px, stacked rows below. */
export const useIsWide = () => useSyncExternalStore(subscribeWide, () => wide?.matches ?? true)

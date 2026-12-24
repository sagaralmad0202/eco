import { useState } from 'react'

/** A choice this browser remembers, one of `allowed`. The first one counts until something is chosen. */
export function useSaved(key, allowed) {
  const [value, setValue] = useState(() => {
    try {
      const saved = localStorage.getItem(key)
      return allowed.includes(saved) ? saved : allowed[0]
    } catch {
      return allowed[0]
    }
  })
  const save = (next) => {
    setValue(next)
    try {
      localStorage.setItem(key, next)
    } catch {
      // Private window: the choice lasts until the page is left.
    }
  }
  return [value, save]
}

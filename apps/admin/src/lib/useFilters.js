import { useSearchParams } from 'react-router-dom'

/**
 * List filters kept in the address, so Back, reload and shared links keep
 * them. Any change except the page goes back to page 1.
 */
export function useFilters() {
  const [search, setSearch] = useSearchParams()
  const filters = Object.fromEntries(search)
  const set = (changes) =>
    setSearch(
      (current) => {
        const next = new URLSearchParams(current)
        if (!('page' in changes)) next.delete('page')
        for (const [name, value] of Object.entries(changes)) {
          if (value === '' || value == null) next.delete(name)
          else next.set(name, value)
        }
        return next
      },
      { replace: !('page' in changes) },
    )
  return [filters, set]
}

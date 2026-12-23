/**
 * Options for a category select, with the path as the label: "Women › Dresses".
 * `items` is the list from /admin/categories: each category right after its parent.
 * Only the lowest level can hold products, unless `withParents`; `keep` is one
 * that stays in the list anyway, because it is already chosen.
 */
export function CategoryOptions({ items, valueKey = 'id', withParents = false, keep }) {
  const path = []
  return items.map((c, i) => {
    path.length = c.depth
    path.push(c.name)
    const isParent = items[i + 1]?.depth > c.depth
    if (isParent && !withParents && c.id !== keep) return null
    return (
      <option key={c.id} value={c[valueKey]}>
        {path.join(' › ')}
        {!c.shown && ' (hidden)'}
      </option>
    )
  })
}

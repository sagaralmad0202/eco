const KEY = 'eco-admin-dashboard-cards'

/** The saved order, made to fit the cards there are now: unknown ones go, new ones join at their usual place. */
export function arrange(saved, ids) {
  const order = (Array.isArray(saved) ? saved : []).filter((id, i, all) => ids.includes(id) && all.indexOf(id) === i)
  ids.forEach((id, i) => {
    if (!order.includes(id)) order.splice(i, 0, id)
  })
  return order
}

/** Moves a card to a position; the others close up around it. */
export function moveTo(order, id, position) {
  const rest = order.filter((other) => other !== id)
  rest.splice(Math.max(0, Math.min(position, rest.length)), 0, id)
  return rest
}

export function readOrder() {
  try {
    return JSON.parse(localStorage.getItem(KEY))
  } catch {
    return null
  }
}

export function saveOrder(order) {
  try {
    if (order) localStorage.setItem(KEY, JSON.stringify(order))
    else localStorage.removeItem(KEY)
  } catch {
    // Private window: the order lasts until the page is closed.
  }
}

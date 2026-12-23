import api from './api'

// A cell starting with = + - @ can run as a formula in a spreadsheet, and names
// and addresses are typed by customers. A leading ' keeps such text as text.
const cell = (value) => {
  let text = value == null ? '' : String(value)
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

export const toCsv = (rows) => rows.map((row) => row.map(cell).join(',')).join('\r\n')

export function downloadCsv(name, rows) {
  // The mark at the start makes Excel read ₹ and Indian names correctly.
  const url = URL.createObjectURL(new Blob(['\ufeff', toCsv(rows)], { type: 'text/csv;charset=utf-8' }))
  const link = Object.assign(document.createElement('a'), {
    href: url,
    download: name,
  })
  link.click()
  URL.revokeObjectURL(url)
}

/** Every row that matches the filters, not only the page on screen. */
export async function fetchAll(path, params) {
  const items = []
  for (let page = 1; ; page += 1) {
    const data = await api.get(path, {
      params: { ...params, page, limit: 100 },
    })
    items.push(...data.items)
    if (!data.pagination.hasNext) return items
  }
}

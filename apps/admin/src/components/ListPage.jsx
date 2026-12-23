import { DownloadOutlined, SearchOutlined } from '@ant-design/icons'
import { useEffect, useRef, useState } from 'react'
import { notify } from '../lib/notify'
import { downloadCsv, fetchAll } from '../lib/csv'
import { count, today } from '../lib/format'
import { useIsWide } from '../lib/theme'
import { Button, Empty, LoadError, Pager, Skeleton } from './ui'

/** Searches a moment after typing stops. */
export function SearchBox({ value = '', onChange, label }) {
  const [text, setText] = useState(value)
  const [sent, setSent] = useState(value)
  const timer = useRef(null)
  // The address changed elsewhere (Back, the search in the top bar).
  if (value !== sent) {
    setSent(value)
    setText(value)
  }
  useEffect(() => () => clearTimeout(timer.current), [])
  const send = (next) => {
    clearTimeout(timer.current)
    setSent(next)
    if (next !== value) onChange(next)
  }
  return (
    <form
      role="search"
      className="relative w-full sm:w-64"
      onSubmit={(event) => {
        event.preventDefault()
        send(text.trim())
      }}
    >
      <SearchOutlined
        className="pointer-events-none absolute top-1/2 left-3 size-4.5 -translate-y-1/2 text-fg-tertiary"
        aria-hidden
      />
      <input
        type="search"
        value={text}
        aria-label={label}
        placeholder={label}
        maxLength={100}
        className="field pl-9"
        onChange={(event) => {
          const next = event.target.value
          setText(next)
          clearTimeout(timer.current)
          timer.current = setTimeout(() => send(next.trim()), 350)
        }}
      />
    </form>
  )
}

/** Saves every matching row as a spreadsheet file. `columns` is [[heading, row → value]]. */
export function ExportButton({ path, params, name, columns }) {
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true)
    try {
      const items = await fetchAll(path, params)
      downloadCsv(`eco-${name}-${today()}.csv`, [
        columns.map(([heading]) => heading),
        ...items.map((item) => columns.map(([, value]) => value(item))),
      ])
    } catch (error) {
      notify.error('Could not export', error.message)
    }
    setBusy(false)
  }
  return (
    <Button icon={DownloadOutlined} busy={busy} onClick={run}>
      {busy ? 'Exporting…' : 'Export'}
    </Button>
  )
}

/**
 * A table on wide screens, stacked rows on a phone. The first column is the
 * row's title; `actions` stays last. `start` is the number of the first row.
 */
export function Table({ items, columns, actions, label, start = 1 }) {
  const wide = useIsWide()
  const [first, ...rest] = columns
  if (!wide) {
    return (
      <ul aria-label={label} className="divide-y divide-line border-t border-line">
        {items.map((item) => (
          <li key={item.id} className="px-4 py-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">{first.cell(item)}</div>
              {actions && <div className="-mt-1 -mr-2 flex shrink-0">{actions(item)}</div>}
            </div>
            <dl className="mt-3 space-y-1.5">
              {rest.map((c) => (
                <div key={c.header} className="flex items-start justify-between gap-4">
                  <dt className="shrink-0 text-[13px] text-fg-tertiary">{c.header}</dt>
                  <dd className="min-w-0 text-right break-words">{c.cell(item)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    )
  }
  const head = 'h-12 px-3 font-medium whitespace-nowrap first:rounded-l-lg last:rounded-r-lg'
  return (
    <div className="overflow-x-auto px-4 sm:px-5">
      <table className="w-full border-separate border-spacing-0 text-center tabular-nums" aria-label={label}>
        <thead>
          <tr className="bg-mint text-fg-secondary">
            <th scope="col" className={`${head} w-12`}>
              No.
            </th>
            {columns.map((c, i) => (
              <th key={c.header} scope="col" className={`${head} ${i ? '' : 'min-w-52 text-left'}`}>
                {c.header}
              </th>
            ))}
            {actions && (
              <th scope="col" className={head}>
                Action
              </th>
            )}
          </tr>
        </thead>
        <tbody className="animate-fade">
          {items.map((item, row) => (
            <tr
              key={item.id}
              className="transition-colors hover:bg-canvas *:border-b *:border-line *:px-3 *:py-2.5 last:*:border-0"
            >
              <td className="text-fg-secondary">{count(start + row)}</td>
              {columns.map((c, i) => (
                <td key={c.header} className={`h-16 ${i ? '' : 'min-w-52 text-left'} ${c.className ?? ''}`}>
                  {c.cell(item)}
                </td>
              ))}
              {actions && (
                <td>
                  <div className="flex justify-center">{actions(item)}</div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** A page of a list from the server: the table, its pages, and what to say while there is nothing to show. */
export function DataList({ state, columns, actions, onPage, noun, empty, label }) {
  const { data, error, loading, reload } = state
  // The last row of the last page was deleted: show the page before it.
  const pages = Math.max(1, data?.pagination.totalPages ?? 1)
  const beyond = !loading && data?.pagination.page > pages
  useEffect(() => {
    if (beyond) onPage(pages)
  }, [beyond, pages]) // eslint-disable-line react-hooks/exhaustive-deps
  if (error) return <LoadError error={error} onRetry={reload} />
  if (!data) {
    return (
      <div role="status" className="space-y-3 p-5">
        <span className="sr-only">Loading</span>
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <Skeleton key={n} className="h-12" />
        ))}
      </div>
    )
  }
  if (!data.items.length) return empty ?? <Empty title={`No ${noun} found`}>Try another search or filter.</Empty>
  const { page, limit } = data.pagination
  return (
    <div aria-busy={loading} className={loading ? 'opacity-60 transition-opacity' : ''}>
      <Table items={data.items} columns={columns} actions={actions} label={label} start={(page - 1) * limit + 1} />
      <Pager pagination={data.pagination} onPage={onPage} noun={noun} />
    </div>
  )
}

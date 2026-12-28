import { useState } from 'react'
import { Link } from 'react-router-dom'
import { notify } from '../lib/notify'
import { DataList, ExportButton, SearchBox } from '../components/ListPage'
import { Badge, Button, FilterTabs, PageHeader, Thumb } from '../components/ui'
import api from '../lib/api'
import { useApi } from '../lib/useApi'
import { useFilters } from '../lib/useFilters'

const LEVELS = {
  out: ['Sold out', 'danger'],
  low: ['Running out', 'warning'],
  ok: ['In stock', 'success'],
}

const EXPORT = [
  ['Product', (v) => v.product.name],
  ['Size and colour', (v) => v.title],
  ['SKU', (v) => v.sku],
  ['Stock', (v) => v.stock],
  ['Price', (v) => Number(v.price)],
]

/** The number is edited in place. Save appears once it differs. */
function StockField({ variant, onSaved }) {
  const [text, setText] = useState(String(variant.stock))
  const [seen, setSeen] = useState(variant.stock)
  const [busy, setBusy] = useState(false)
  if (seen !== variant.stock) {
    setSeen(variant.stock)
    setText(String(variant.stock))
  }
  const changed = text !== '' && Number(text) !== variant.stock
  const save = async (event) => {
    event.preventDefault()
    if (!changed) return
    setBusy(true)
    try {
      await api.patch(`/admin/stock/${variant.id}`, {
        stock: Number(text),
        previousStock: variant.stock,
      })
      notify.success('Stock saved', `${variant.product.name}, ${variant.title}: ${text} in stock`)
    } catch (error) {
      notify.error('Could not save the stock', error.message)
    }
    setBusy(false)
    onSaved()
  }
  return (
    <form onSubmit={save} className="flex items-center gap-2 max-md:justify-end md:justify-center">
      {changed && (
        <Button type="submit" variant="primary" busy={busy} className="h-9 animate-pop px-3.5 text-[13px]">
          Save
        </Button>
      )}
      <input
        type="number"
        min="0"
        max="1000000"
        step="1"
        required
        aria-label={`Stock of ${variant.product.name}, ${variant.title}`}
        className="field w-20 text-right tabular-nums"
        value={text}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={(event) => event.key === 'Escape' && setText(String(variant.stock))}
      />
    </form>
  )
}

export default function Stock() {
  const [filters, setFilters] = useFilters()
  const state = useApi('/admin/stock', filters)
  const counts = state.data?.counts
  const columns = [
    {
      header: 'Product',
      picture: true,
      cell: (v) => (
        <div className="flex items-center gap-3">
          <Thumb src={v.image} />
          <div className="min-w-0">
            <Link to={`/products/${v.product.id}`} className="font-medium hover:underline">
              {v.product.name}
            </Link>
            <p className="text-xs break-all text-fg-tertiary">{v.sku}</p>
          </div>
        </div>
      ),
    },
    { header: 'Colour', cell: (v) => v.colorName ?? '–' },
    { header: 'Size', cell: (v) => v.size ?? '–' },
    {
      header: 'Level',
      cell: (v) => <Badge tone={LEVELS[v.level][1]}>{LEVELS[v.level][0]}</Badge>,
    },
    {
      header: 'In stock',
      cell: (v) => <StockField variant={v} onSaved={state.reload} />,
    },
  ]
  return (
    <>
      <PageHeader
        title="Stock"
        actions={<ExportButton path="/admin/stock" params={filters} name="stock" columns={EXPORT} />}
      >
        <p className="mt-1 text-[13px] text-fg-secondary">Every size on sale. Five or fewer counts as running out.</p>
      </PageHeader>
      <section className="card overflow-hidden">
        <div className="space-y-3 p-4 sm:p-5">
          <FilterTabs
            label="Stock level"
            value={filters.level ?? ''}
            onChange={(level) => setFilters({ level })}
            tabs={[
              {
                id: '',
                label: 'All',
                count: counts && counts.out + counts.low + counts.ok,
              },
              ...Object.entries(LEVELS).map(([id, [label]]) => ({
                id,
                label,
                count: counts?.[id],
              })),
            ]}
          />
          <div className="flex flex-wrap items-center gap-2">
            <SearchBox label="Search product or SKU" value={filters.q} onChange={(q) => setFilters({ q })} />
            <select
              aria-label="Sort stock"
              className="field sm:w-44"
              value={filters.sort ?? 'stock_asc'}
              onChange={(e) => setFilters({ sort: e.target.value })}
            >
              <option value="stock_asc">Least stock first</option>
              <option value="stock_desc">Most stock first</option>
              <option value="name_asc">Product name</option>
            </select>
          </div>
        </div>
        <DataList state={state} label="Stock" noun="sizes" columns={columns} onPage={(page) => setFilters({ page })} />
      </section>
    </>
  )
}

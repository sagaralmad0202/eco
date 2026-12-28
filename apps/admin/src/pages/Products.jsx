import { DeleteOutlined, EditOutlined, EyeInvisibleOutlined, EyeOutlined, PlusOutlined } from '@ant-design/icons'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { notify } from '../lib/notify'
import { CategoryOptions } from '../components/CategoryOptions'
import { ConfirmDelete } from '../components/ConfirmDelete'
import { DataList, ExportButton, SearchBox, ViewSwitch } from '../components/ListPage'
import { Badge, Button, ConfirmDialog, FilterTabs, IconButton, PageHeader, Thumb } from '../components/ui'
import api from '../lib/api'
import { count, date, money, plural } from '../lib/format'
import { useApi } from '../lib/useApi'
import { useFilters } from '../lib/useFilters'
import { useSaved } from '../lib/useSaved'

const STOCK = {
  in: ['In stock', 'success'],
  low: ['Some sizes low', 'warning'],
  out: ['Out of stock', 'danger'],
}

const price = (p) =>
  !p.priceFrom ? '–' : p.priceFrom === p.priceTo ? money(p.priceFrom) : `${money(p.priceFrom)} – ${money(p.priceTo)}`

const EXPORT = [
  ['Product', (p) => p.name],
  ['Brand', (p) => p.brand],
  ['Category', (p) => p.category?.name],
  ['Lowest price', (p) => (p.priceFrom ? Number(p.priceFrom) : '')],
  ['Highest price', (p) => (p.priceTo ? Number(p.priceTo) : '')],
  ['Stock', (p) => p.stock],
  ['In the shop', (p) => (p.isActive ? 'Yes' : 'No')],
  ['SKUs', (p) => p.variants.map((v) => v.sku).join('; ')],
]

function Status({ product: p }) {
  if (!p.isActive) return <Badge>Hidden</Badge>
  const [label, tone] = STOCK[p.stockStatus]
  return <Badge tone={tone}>{label}</Badge>
}
const sizes = (p) => p.variants.filter((v) => v.isActive).length

const COLUMNS = [
  {
    header: 'Product',
    picture: true,
    cell: (p) => (
      <div className="flex items-center gap-3">
        <Thumb src={p.image} />
        <div className="min-w-0">
          <Link to={`/products/${p.id}`} className="font-medium hover:underline">
            {p.name}
          </Link>
          <p className="text-xs text-fg-tertiary">{p.category?.name ?? 'No category'}</p>
        </div>
      </div>
    ),
  },
  {
    header: 'Price',
    className: 'whitespace-nowrap',
    cell: price,
  },
  {
    header: 'Sizes',
    cell: (p) => count(sizes(p)),
  },
  { header: 'Stock', cell: (p) => count(p.stock) },
  {
    header: 'Status',
    cell: (p) => <Status product={p} />,
  },
  {
    header: 'Added',
    className: 'whitespace-nowrap',
    cell: (p) => date(p.createdAt),
  },
]

// One line a product: no photo, the category in a column of its own.
const COMPACT = [
  {
    header: 'Product',
    cell: (p) => (
      <Link to={`/products/${p.id}`} className="font-medium hover:underline">
        {p.name}
      </Link>
    ),
  },
  { header: 'Category', className: 'whitespace-nowrap', cell: (p) => p.category?.name ?? '–' },
  ...COLUMNS.slice(1),
]

const card = (p, actions) => (
  <article className="flex w-full flex-col overflow-hidden rounded-card border border-line bg-surface transition-shadow hover:shadow-popover">
    <Link to={`/products/${p.id}`} tabIndex={-1} aria-hidden className="block">
      <Thumb src={p.image} width={480} className={`aspect-4/5 w-full rounded-none ${p.isActive ? '' : 'opacity-50'}`} />
    </Link>
    <div className="flex flex-1 flex-col p-3">
      <Link to={`/products/${p.id}`} className="line-clamp-2 font-medium hover:underline">
        {p.name}
      </Link>
      <p className="truncate text-xs text-fg-tertiary">{p.category?.name ?? 'No category'}</p>
      <p className="mt-1.5 font-semibold tabular-nums">{price(p)}</p>
      <div className="mt-auto pt-1.5">
        <Status product={p} />
        <p className="text-xs text-fg-secondary">
          {count(p.stock)} in stock · {plural(sizes(p), 'size')}
        </p>
      </div>
      <div className="mt-2 -mb-1.5 flex justify-between border-t border-line pt-1.5">{actions}</div>
    </div>
  </article>
)

export default function Products() {
  const [view, setView] = useSaved('eco-admin-products-view', ['list', 'grid', 'compact'])
  const [filters, setFilters] = useFilters()
  const state = useApi('/admin/products', filters)
  const categories = useApi('/admin/categories')
  const [changing, setChanging] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [busy, setBusy] = useState(false)

  const toggle = async () => {
    setBusy(true)
    try {
      await api.patch(`/admin/products/${changing.id}/active`, {
        isActive: !changing.isActive,
      })
      notify.success(changing.isActive ? 'Product hidden' : 'Product is in the shop', changing.name)
      state.reload()
    } catch (error) {
      notify.error('Could not change the product', error.message)
    }
    setBusy(false)
    setChanging(null)
  }

  return (
    <>
      <PageHeader
        title="Products"
        actions={
          <>
            <ExportButton path="/admin/products" params={filters} name="products" columns={EXPORT} />
            <Button to="/products/new" variant="primary" icon={PlusOutlined}>
              Add product
            </Button>
          </>
        }
      />
      <section className="card overflow-hidden">
        <div className="space-y-3 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <FilterTabs
              label="In the shop"
              value={filters.status ?? ''}
              onChange={(status) => setFilters({ status })}
              tabs={[
                { id: '', label: 'All' },
                { id: 'active', label: 'In the shop' },
                { id: 'inactive', label: 'Hidden' },
              ]}
            />
            <ViewSwitch value={view} onChange={setView} />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SearchBox label="Search name or SKU" value={filters.q} onChange={(q) => setFilters({ q })} />
            <select
              aria-label="Category"
              className="field sm:w-52"
              value={filters.category ?? ''}
              onChange={(e) => setFilters({ category: e.target.value })}
            >
              <option value="">All categories</option>
              <CategoryOptions items={categories.data?.items ?? []} valueKey="slug" withParents />
            </select>
            <select
              aria-label="Stock"
              className="field sm:w-40"
              value={filters.stock ?? ''}
              onChange={(e) => setFilters({ stock: e.target.value })}
            >
              <option value="">Any stock</option>
              <option value="low">Some sizes low</option>
              <option value="out">Out of stock</option>
            </select>
            <select
              aria-label="Sort products"
              className="field sm:w-44"
              value={filters.sort ?? 'newest'}
              onChange={(e) => setFilters({ sort: e.target.value })}
            >
              <option value="newest">Newest first</option>
              <option value="updated">Last changed</option>
              <option value="name_asc">Name A–Z</option>
              <option value="name_desc">Name Z–A</option>
            </select>
          </div>
        </div>
        <DataList
          state={state}
          label="Products"
          noun="products"
          columns={view === 'compact' ? COMPACT : COLUMNS}
          view={view}
          card={card}
          onPage={(page) => setFilters({ page })}
          actions={(p) => (
            <>
              <IconButton to={`/products/${p.id}`} icon={EditOutlined} label={`Edit ${p.name}`} />
              <IconButton
                icon={p.isActive ? EyeInvisibleOutlined : EyeOutlined}
                label={p.isActive ? `Hide ${p.name}` : `Show ${p.name} in the shop`}
                onClick={() => setChanging(p)}
              />
              <IconButton danger icon={DeleteOutlined} label={`Delete ${p.name}`} onClick={() => setDeleting(p)} />
            </>
          )}
        />
      </section>
      {deleting && (
        <ConfirmDelete
          title={`Delete ${deleting.name}?`}
          confirm="Delete product"
          done="Product deleted"
          path={`/admin/products/${deleting.id}`}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            setDeleting(null)
            state.reload()
          }}
        >
          Its sizes, photos and reviews go too, and it leaves every bag and wishlist. This cannot be undone. To take it out
          of the shop for a while, hide it instead.
        </ConfirmDelete>
      )}
      {changing && (
        <ConfirmDialog
          title={changing.isActive ? `Hide ${changing.name}?` : `Show ${changing.name} in the shop?`}
          confirm={changing.isActive ? 'Hide product' : 'Show in the shop'}
          busy={busy}
          onConfirm={toggle}
          onClose={() => setChanging(null)}
        >
          {changing.isActive
            ? 'Customers can no longer find or buy it. Past orders keep it, and you can show it again at any time.'
            : 'Customers can find and buy it straight away.'}
        </ConfirmDialog>
      )}
    </>
  )
}

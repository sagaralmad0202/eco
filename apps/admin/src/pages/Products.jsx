import { DeleteOutlined, EditOutlined, EyeInvisibleOutlined, EyeOutlined, PlusOutlined } from '@ant-design/icons'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { notify } from '../lib/notify'
import { CategoryOptions } from '../components/CategoryOptions'
import { ConfirmDelete } from '../components/ConfirmDelete'
import { DataList, ExportButton, SearchBox } from '../components/ListPage'
import { Badge, Button, ConfirmDialog, FilterTabs, IconButton, PageHeader, Thumb } from '../components/ui'
import api from '../lib/api'
import { count, date, money } from '../lib/format'
import { useApi } from '../lib/useApi'
import { useFilters } from '../lib/useFilters'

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

const COLUMNS = [
  {
    header: 'Product',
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
    cell: (p) => count(p.variants.filter((v) => v.isActive).length),
  },
  { header: 'Stock', cell: (p) => count(p.stock) },
  {
    header: 'Status',
    cell: (p) => {
      if (!p.isActive) return <Badge>Hidden</Badge>
      const [label, tone] = STOCK[p.stockStatus]
      return <Badge tone={tone}>{label}</Badge>
    },
  },
  {
    header: 'Added',
    className: 'whitespace-nowrap',
    cell: (p) => date(p.createdAt),
  },
]

export default function Products() {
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
          columns={COLUMNS}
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

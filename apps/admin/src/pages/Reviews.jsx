import { DeleteOutlined } from '@ant-design/icons'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ConfirmDelete } from '../components/ConfirmDelete'
import { DataList, SearchBox } from '../components/ListPage'
import { FilterTabs, IconButton, PageHeader, Stars, Thumb } from '../components/ui'
import { date } from '../lib/format'
import { useApi } from '../lib/useApi'
import { useFilters } from '../lib/useFilters'

const COLUMNS = [
  {
    header: 'Product',
    picture: true,
    cell: (r) => (
      <div className="flex items-center gap-3">
        <Thumb src={r.product.image} />
        <Link to={`/products/${r.product.id}`} className="font-medium hover:underline">
          {r.product.name}
        </Link>
      </div>
    ),
  },
  {
    header: 'Rating',
    cell: (r) => <Stars rating={r.rating} />,
  },
  {
    header: 'Review',
    className: 'max-w-md',
    cell: (r) =>
      r.title || r.comment ? (
        <>
          {r.title && <p className="font-medium break-words">{r.title}</p>}
          {r.comment && <p className="break-words whitespace-pre-line text-fg-secondary">{r.comment}</p>}
        </>
      ) : (
        <span className="text-fg-tertiary">Stars only</span>
      ),
  },
  {
    header: 'Customer',
    cell: (r) => (
      <Link to={`/customers/${r.user.id}`} className="hover:underline">
        {r.user.fullName}
      </Link>
    ),
  },
  {
    header: 'Written',
    className: 'whitespace-nowrap',
    cell: (r) => date(r.createdAt),
  },
]

export default function Reviews() {
  const [filters, setFilters] = useFilters()
  const state = useApi('/admin/reviews', filters)
  const [deleting, setDeleting] = useState(null)
  const counts = state.data?.counts

  return (
    <>
      <PageHeader title="Reviews" />
      <section className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 p-4 sm:p-5">
          <FilterTabs
            label="Stars"
            value={filters.rating ?? ''}
            onChange={(rating) => setFilters({ rating })}
            tabs={[
              {
                id: '',
                label: 'All',
                count: counts && Object.values(counts).reduce((a, b) => a + b, 0),
              },
              ...[5, 4, 3, 2, 1].map((n) => ({
                id: String(n),
                label: n === 1 ? '1 star' : `${n} stars`,
                count: counts && (counts[n] ?? 0),
              })),
            ]}
          />
          <SearchBox label="Search reviews" value={filters.q} onChange={(q) => setFilters({ q })} />
        </div>
        <DataList
          state={state}
          label="Reviews"
          noun="reviews"
          columns={COLUMNS}
          onPage={(page) => setFilters({ page })}
          actions={(r) => (
            <IconButton
              danger
              icon={DeleteOutlined}
              label={`Delete the review by ${r.user.fullName}`}
              onClick={() => setDeleting(r)}
            />
          )}
        />
      </section>
      {deleting && (
        <ConfirmDelete
          title="Delete this review?"
          confirm="Delete review"
          done="Review deleted"
          path={`/admin/reviews/${deleting.id}`}
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            setDeleting(null)
            state.reload()
          }}
        >
          The review by {deleting.user.fullName} on {deleting.product.name} is removed from the shop and no longer counts in
          the product’s rating. This cannot be undone.
        </ConfirmDelete>
      )}
    </>
  )
}

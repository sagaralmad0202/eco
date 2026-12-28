import { DeleteOutlined, EditOutlined, FolderAddOutlined, PlusOutlined, RightOutlined } from '@ant-design/icons'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { notify } from '../lib/notify'
import { CategoryOptions } from '../components/CategoryOptions'
import { ConfirmDelete } from '../components/ConfirmDelete'
import {
  Badge,
  Blocks,
  Button,
  Dialog,
  Empty,
  FilterTabs,
  IconButton,
  Loaded,
  PageHeader,
  SelectField,
  Skeleton,
  Switch,
  TextField,
  Thumb,
} from '../components/ui'
import api from '../lib/api'
import { plural } from '../lib/format'
import { useApi } from '../lib/useApi'

const INDENT = ['pl-4 sm:pl-5', 'pl-8 sm:pl-12', 'pl-12 sm:pl-19']

/** Adds a category, or edits one. A new one starts under `parent`. */
function CategoryDialog({ category, parent, items, onClose, onSaved }) {
  const [isActive, setActive] = useState(category?.isActive ?? true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const save = async (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const name = form.get('name').trim()
    setBusy(true)
    try {
      if (category) await api.patch(`/admin/categories/${category.id}`, { name, isActive })
      else await api.post('/admin/categories', { name, isActive, parentId: form.get('parentId') || null })
      notify.success(category ? 'Category saved' : 'Category added', name)
      onSaved()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  return (
    <Dialog title={category ? `Edit ${category.name}` : 'Add category'} onClose={onClose}>
      <form onSubmit={save} className="space-y-5">
        <TextField
          label="Name"
          name="name"
          required
          maxLength={80}
          defaultValue={category?.name}
          error={error}
          hint={category && `The address stays /shop?category=${category.slug}, so old links keep working.`}
        />
        {!category && (
          <SelectField
            label="Inside"
            name="parentId"
            defaultValue={parent?.id ?? ''}
            hint="It gets the same sizes and filters as the category it is in."
          >
            <option value="">Nothing: a new department</option>
            <CategoryOptions items={items.filter((c) => c.depth < 2)} withParents />
          </SelectField>
        )}
        <Switch
          label="Show in the shop"
          hint={
            category
              ? 'Hiding a category also hides everything under it from the menu. Products are not deleted.'
              : 'It appears in the menu once it has a product on sale.'
          }
          checked={isActive}
          onChange={setActive}
        />
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>Go back</Button>
          <Button type="submit" variant="primary" busy={busy}>
            {busy ? 'Saving…' : category ? 'Save category' : 'Add category'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

const TABS = [
  ['', 'All', () => true],
  ['shown', 'Shown', (c) => c.shown && c.active > 0],
  ['empty', 'Nothing on sale', (c) => c.shown && !c.active],
  ['hidden', 'Hidden', (c) => !c.shown],
]

/** The departments as cards. A photo of the newest product stands for each one. */
const Discover = ({ items }) => (
  <ul className="stagger mb-5 grid gap-3 sm:grid-cols-2 sm:gap-5 xl:grid-cols-4">
    {items.map((c) => (
      <li key={c.id}>
        <Link
          to={`/products?category=${c.slug}`}
          className="card flex items-center gap-4 p-3 transition hover:-translate-y-0.5 hover:shadow-popover"
        >
          <Thumb src={c.image} className="size-16" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-base font-semibold">{c.name}</span>
            <span className="text-[13px] text-fg-secondary">{plural(c.products, 'product')}</span>
          </span>
          <RightOutlined className="mr-1 size-4 text-fg-tertiary" aria-hidden />
        </Link>
      </li>
    ))}
  </ul>
)

/** Says what a shopper sees, and why not. */
function Visibility({ category }) {
  if (!category.isActive) return <Badge>Hidden</Badge>
  if (!category.shown) return <Badge>Hidden with its parent</Badge>
  if (!category.active) return <Badge tone="warning">Nothing on sale</Badge>
  return <Badge tone="success">Shown</Badge>
}

export default function Categories() {
  const state = useApi('/admin/categories')
  const [q, setQ] = useState('')
  const [tab, setTab] = useState('')
  const [editing, setEditing] = useState(null) // { category }, or { parent } for a new one
  const [deleting, setDeleting] = useState(null)
  return (
    <>
      <PageHeader
        title="Categories"
        heading="Discover"
        actions={
          <Button variant="primary" icon={PlusOutlined} disabled={!state.data} onClick={() => setEditing({})}>
            Add category
          </Button>
        }
      >
        <p className="mt-1 text-[13px] text-fg-secondary">
          The shop menu. A category appears there once it has a product on sale.
        </p>
      </PageHeader>
      <Loaded
        state={state}
        outline={
          <>
            <Blocks
              className="mb-5 gap-3 sm:grid-cols-2 sm:gap-5 xl:grid-cols-4"
              heights={['h-22', 'h-22', 'h-22', 'h-22']}
            />
            <Skeleton className="h-200 rounded-card" />
          </>
        }
      >
        {({ items }) => {
          const fits = TABS.find(([id]) => id === tab)[2]
          const found = items.filter((c) => fits(c) && c.name.toLowerCase().includes(q.trim().toLowerCase()))
          const flat = q || tab // parents may be missing, so no indent
          return (
            <>
              <Discover items={items.filter((c) => !c.depth && c.products > 0)} />
              <section className="card animate-rise overflow-hidden pb-4">
                <div className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
                  <FilterTabs
                    label="Categories shown"
                    value={tab}
                    onChange={setTab}
                    tabs={TABS.map(([id, label, test]) => ({ id, label, count: items.filter(test).length }))}
                  />
                  <input
                    type="search"
                    aria-label="Search categories"
                    placeholder="Search categories"
                    className="field sm:w-64"
                    value={q}
                    onChange={(event) => setQ(event.target.value)}
                  />
                </div>
                {found.length ? (
                  <div className="px-4 sm:px-5">
                    <div
                      aria-hidden
                      className="flex h-12 items-center gap-4 rounded-lg bg-mint pr-3 pl-5 font-medium text-fg-secondary max-sm:hidden"
                    >
                      <span className="flex-1">Category</span>
                      <span className="w-24 text-right">Products</span>
                      <span className="w-44">In the shop</span>
                      <span className="w-27 text-center">Action</span>
                    </div>
                    <ul aria-label="Categories" className="divide-y divide-line">
                      {found.map((c) => (
                        <li
                          key={c.id}
                          className={`flex min-h-14 flex-wrap items-center gap-x-4 gap-y-1 py-1.5 pr-3 transition-colors hover:bg-canvas ${flat ? INDENT[0] : INDENT[Math.min(c.depth, 2)]}`}
                        >
                          <span className={`min-w-0 flex-1 basis-32 break-words ${c.depth ? '' : 'font-semibold'}`}>
                            {c.name}
                          </span>
                          <Link
                            to={`/products?category=${c.slug}`}
                            className="text-[13px] text-fg-secondary hover:text-fg hover:underline sm:w-24 sm:text-right"
                          >
                            {plural(c.products, 'product')}
                          </Link>
                          <span className="sm:w-44">
                            <Visibility category={c} />
                          </span>
                          <span className="flex">
                            {c.depth < 2 ? (
                              <IconButton
                                icon={FolderAddOutlined}
                                label={`Add a category inside ${c.name}`}
                                onClick={() => setEditing({ parent: c })}
                              />
                            ) : (
                              <span className="w-9 max-sm:hidden" />
                            )}
                            <IconButton
                              icon={EditOutlined}
                              label={`Edit ${c.name}`}
                              onClick={() => setEditing({ category: c })}
                            />
                            <IconButton
                              danger
                              icon={DeleteOutlined}
                              label={`Delete ${c.name}`}
                              onClick={() => setDeleting(c)}
                            />
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : (
                  <Empty title="No categories found">Try another word.</Empty>
                )}
              </section>
            </>
          )
        }}
      </Loaded>
      {deleting && (
        <ConfirmDelete
          title={`Delete ${deleting.name}?`}
          confirm="Delete category"
          done="Category deleted"
          path={`/admin/categories/${deleting.id}`}
          blocked={
            (deleting.products > 0 || state.data.items.some((c) => c.parentId === deleting.id)) &&
            'This category still has products or categories in it. Move those first, or hide it instead.'
          }
          onClose={() => setDeleting(null)}
          onDeleted={() => {
            setDeleting(null)
            state.reload()
          }}
        >
          It is empty, so no product changes. Old links to it stop working. This cannot be undone.
        </ConfirmDelete>
      )}
      {editing && (
        <CategoryDialog
          {...editing}
          items={state.data.items}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            state.reload()
          }}
        />
      )}
    </>
  )
}

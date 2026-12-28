import { DeleteOutlined, PlusOutlined } from '@ant-design/icons'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { notify } from '../lib/notify'
import { CategoryOptions } from '../components/CategoryOptions'
import { ConfirmDelete } from '../components/ConfirmDelete'
import { ProductPhotos } from '../components/ProductPhotos'
import {
  Blocks,
  Button,
  Card,
  Dialog,
  IconButton,
  Loaded,
  PageHeader,
  SelectField,
  Skeleton,
  Switch,
  TextField,
} from '../components/ui'
import api from '../lib/api'
import { SIZE_SYSTEMS, describeErrors, emptyVariant, rowsForColour, toBody, toForm } from '../lib/productForm'
import { useApi } from '../lib/useApi'

const SizeOptions = () =>
  SIZE_SYSTEMS.map(([value, label]) => (
    <option key={value} value={value}>
      {label}
    </option>
  ))

function AddColour({ productName, onAdd, onClose }) {
  const submit = (event) => {
    event.preventDefault()
    onAdd(rowsForColour(productName, Object.fromEntries(new FormData(event.currentTarget))))
    onClose()
  }
  return (
    <Dialog title="Add a colour with sizes" onClose={onClose}>
      <form onSubmit={submit} className="grid grid-cols-2 gap-4">
        <TextField className="col-span-2" label="Colour" name="colorName" maxLength={60} placeholder="Blue" required />
        <TextField
          className="col-span-2"
          label="Sizes, with commas between"
          name="sizes"
          placeholder="S, M, L, XL"
          hint="Empty: the product has no sizes"
        />
        <SelectField className="col-span-2" label="Size type" name="sizeSystem">
          <SizeOptions />
        </SelectField>
        <TextField label="Price (₹)" name="price" type="number" min="0.01" step="0.01" required />
        <TextField label="MRP (₹)" name="compareAtPrice" type="number" min="0.01" step="0.01" hint="Only if on offer" />
        <TextField label="Stock of each size" name="stock" type="number" min="0" step="1" defaultValue="0" required />
        <div className="col-span-2 flex justify-end gap-2">
          <Button onClick={onClose}>Go back</Button>
          <Button type="submit" variant="primary">
            Add sizes
          </Button>
        </div>
      </form>
    </Dialog>
  )
}

function Variants({ variants, onChange, isNew }) {
  const edit = (key, changes) => onChange(variants.map((v) => (v.key === key ? { ...v, ...changes } : v)))
  const input = (v, i, name, label, props) => (
    <label className="block">
      <span className="mb-1 block text-xs text-fg-secondary xl:sr-only">
        {label}
        <span className="sr-only">, row {i + 1}</span>
      </span>
      <input className="field" value={v[name]} onChange={(e) => edit(v.key, { [name]: e.target.value })} {...props} />
    </label>
  )
  const amount = { type: 'number', min: '0.01', step: '0.01' }
  const columns =
    'xl:grid xl:grid-cols-[minmax(0,2fr)_5rem_7.5rem_minmax(0,3fr)_5.5rem_5.5rem_5rem_5.5rem] xl:items-center xl:gap-2'
  return (
    <div>
      <div aria-hidden className={`hidden pb-2 text-[13px] text-fg-secondary ${columns}`}>
        {['Colour', 'Size', 'Size type', 'SKU', 'Price ₹', 'MRP ₹', 'Stock', isNew ? '' : 'On sale'].map((heading, i) => (
          <span key={i}>{heading}</span>
        ))}
      </div>
      <ul className="divide-y divide-line border-t border-line">
        {variants.map((v, i) => (
          <li key={v.key} className={`grid grid-cols-2 gap-3 py-3 xl:py-2 ${columns} ${v.isActive ? '' : 'opacity-70'}`}>
            {input(v, i, 'colorName', 'Colour', { maxLength: 60 })}
            {input(v, i, 'size', 'Size', { maxLength: 40 })}
            <label className="block">
              <span className="mb-1 block text-xs text-fg-secondary xl:sr-only">Size type</span>
              <select className="field" value={v.sizeSystem} onChange={(e) => edit(v.key, { sizeSystem: e.target.value })}>
                <SizeOptions />
              </select>
            </label>
            {input(v, i, 'sku', 'SKU', { required: true, maxLength: 64 })}
            {input(v, i, 'price', 'Price ₹', { ...amount, required: true })}
            {input(v, i, 'compareAtPrice', 'MRP ₹', amount)}
            {input(v, i, 'stock', 'Stock', {
              type: 'number',
              min: '0',
              step: '1',
              required: true,
            })}
            <div className="flex items-end justify-end xl:items-center">
              {v.id ? (
                <label className="flex h-10 items-center gap-2 text-[13px]">
                  <input
                    type="checkbox"
                    className="size-4.5 accent-action"
                    checked={v.isActive}
                    onChange={(e) => edit(v.key, { isActive: e.target.checked })}
                  />
                  On sale<span className="sr-only">, row {i + 1}</span>
                </label>
              ) : (
                <IconButton
                  danger
                  icon={DeleteOutlined}
                  label={`Remove row ${i + 1}`}
                  onClick={() => onChange(variants.filter((x) => x.key !== v.key))}
                />
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Editor({ product, categories, reload }) {
  const isNew = !product
  const navigate = useNavigate()
  const [form, setForm] = useState(() => toForm(product))
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [errors, setErrors] = useState([])
  const [adding, setAdding] = useState(false)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    if (!dirty) return undefined
    const warn = (event) => event.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  const set = (changes) => {
    setForm((current) => ({
      ...current,
      ...(typeof changes === 'function' ? changes(current) : changes),
    }))
    setDirty(true)
  }
  const text = (name) => ({
    name,
    value: form[name],
    onChange: (e) => set({ [name]: e.target.value }),
  })

  const submit = async (event) => {
    event.preventDefault()
    const problems = []
    if (!form.variants.length) problems.push('Add at least one size.')
    if (form.isActive && !form.images.length) problems.push('Add a photo, or hide the product until it has one.')
    if (problems.length) {
      setErrors(problems)
      window.scrollTo(0, 0)
      return
    }
    setBusy(true)
    setErrors([])
    try {
      if (isNew) {
        const created = await api.post('/products', toBody(form, true))
        notify.success('Product added', form.name)
        navigate(`/products/${(created.product ?? created).id}`, {
          replace: true,
        })
      } else {
        await api.put(`/admin/products/${product.id}`, toBody(form, false))
        notify.success('Product saved', form.name)
        await reload()
        setBusy(false)
      }
      return
    } catch (error) {
      setErrors(error.fields?.length ? describeErrors(error.fields) : [error.message])
      window.scrollTo(0, 0)
    }
    setBusy(false)
  }

  const colours = [...new Set(form.variants.map((v) => v.colorName.trim()).filter(Boolean))]
  const retired = product?.category && !categories.some((c) => c.id === product.category.id)

  const save = (
    <Button type="submit" variant="primary" busy={busy}>
      {busy ? 'Saving…' : isNew ? 'Add product' : 'Save product'}
    </Button>
  )

  return (
    <>
      <form onSubmit={submit}>
        <PageHeader
          title={isNew ? 'Add product' : product.name}
          crumbs={[['Products', '/products']]}
          actions={
            <>
              {!isNew && (
                <Button variant="danger" onClick={() => setDeleting(true)}>
                  Delete
                </Button>
              )}
              {save}
            </>
          }
        />
        {errors.length > 0 && (
          <div role="alert" className="mb-4 rounded-input bg-danger-surface px-4 py-3 text-danger">
            <p className="font-medium">The product was not saved.</p>
            <ul className="mt-1 list-disc pl-5">
              {errors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <div className="grid min-w-0 content-start gap-5">
            <Card title="Basic details">
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField className="sm:col-span-2" label="Name" required maxLength={160} {...text('name')} />
                <TextField className="sm:col-span-2" label="Brand" maxLength={80} {...text('brand')} />
                <TextField
                  className="sm:col-span-2"
                  label="Description"
                  rows={5}
                  maxLength={5000}
                  {...text('description')}
                />
                <TextField label="Fabric" maxLength={40} placeholder="cotton" {...text('fabric')} />
                <TextField
                  label="Fabric mix"
                  maxLength={200}
                  placeholder="95% cotton, 5% elastane"
                  {...text('fibreComposition')}
                />
                <TextField
                  className="sm:col-span-2"
                  label="Care"
                  maxLength={1000}
                  placeholder="Machine wash cold"
                  {...text('careInstructions')}
                />
              </div>
            </Card>
            <Card title="Shop">
              <div className="space-y-4">
                <Switch
                  label="Show in the shop"
                  hint="Off: customers cannot find or buy it."
                  checked={form.isActive}
                  onChange={(isActive) => set({ isActive })}
                />
                <Switch
                  label="Featured"
                  hint="Marks it as a featured product."
                  checked={form.isFeatured}
                  onChange={(isFeatured) => set({ isFeatured })}
                />
              </div>
            </Card>
          </div>
          <div className="grid min-w-0 content-start gap-5">
            <Card title="Product photos">
              <ProductPhotos
                images={form.images}
                colours={colours}
                onAdd={(photo) => set((current) => ({ images: [...current.images, photo] }))}
                onChange={(images) => set({ images })}
              />
            </Card>
            <Card title="Category">
              <SelectField label="Category" required {...text('categoryId')}>
                <option value="">Choose a category</option>
                {retired && <option value={product.category.id}>{product.category.name} (no longer in the shop)</option>}
                <CategoryOptions items={categories} keep={product?.category?.id} />
              </SelectField>
            </Card>
          </div>
          <Card title="Pricing and inventory" className="lg:col-span-2">
            {form.variants.length > 0 && (
              <Variants variants={form.variants} isNew={isNew} onChange={(variants) => set({ variants })} />
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button icon={PlusOutlined} disabled={!form.name.trim()} onClick={() => setAdding(true)}>
                Add a colour with sizes
              </Button>
              <Button
                variant="quiet"
                icon={PlusOutlined}
                onClick={() => set({ variants: [...form.variants, emptyVariant()] })}
              >
                Add one row
              </Button>
            </div>
            {!form.name.trim() && (
              <p className="mt-2 text-xs text-fg-tertiary">Fill in the name first: it is used for the SKUs.</p>
            )}
          </Card>
        </div>
        <div className="mt-4 flex justify-end">{save}</div>
      </form>
      {deleting && (
        <ConfirmDelete
          title={`Delete ${product.name}?`}
          confirm="Delete product"
          done="Product deleted"
          path={`/admin/products/${product.id}`}
          onClose={() => setDeleting(false)}
          onDeleted={() => navigate('/products', { replace: true })}
        >
          Its sizes, photos and reviews go too, and it leaves every bag and wishlist. This cannot be undone. To take it out
          of the shop for a while, hide it instead.
        </ConfirmDelete>
      )}
      {adding && (
        <AddColour
          productName={form.name}
          onClose={() => setAdding(false)}
          onAdd={(rows) => set((current) => ({ variants: [...current.variants, ...rows] }))}
        />
      )}
    </>
  )
}

const outlineOf = (title) => (
  <>
    <PageHeader title={title} crumbs={[['Products', '/products']]} actions={<Skeleton className="h-10 w-32" />} />
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <Blocks className="content-start gap-5" heights={['h-139', 'h-42']} />
      <Blocks className="content-start gap-5" heights={['h-162', 'h-36']} />
    </div>
  </>
)

export default function ProductEditor() {
  const { id } = useParams()
  return id ? (
    <Existing key={id} id={id} />
  ) : (
    <WithCategories title="Add product">{(categories) => <Editor key="new" categories={categories} />}</WithCategories>
  )
}

function WithCategories({ title, children }) {
  const state = useApi('/admin/categories')
  return (
    <Loaded state={state} outline={outlineOf(title)}>
      {({ items }) => children(items)}
    </Loaded>
  )
}

function Existing({ id }) {
  const product = useApi(`/admin/products/${id}`, undefined, { form: true })
  return (
    <Loaded state={product} outline={outlineOf('Product')}>
      {(data) => (
        <WithCategories title={data.name}>
          {(categories) => <Editor key={data.updatedAt} product={data} categories={categories} reload={product.reload} />}
        </WithCategories>
      )}
    </Loaded>
  )
}

import {
  ArrowLeftOutlined,
  ArrowRightOutlined,
  DeleteOutlined,
  PictureOutlined,
  PlusCircleFilled,
  PlusOutlined,
} from '@ant-design/icons'
import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { notify } from '../lib/notify'
import { CategoryOptions } from '../components/CategoryOptions'
import { ConfirmDelete } from '../components/ConfirmDelete'
import { Button, Card, Dialog, IconButton, Loaded, PageHeader, SelectField, Switch, TextField } from '../components/ui'
import api from '../lib/api'
import { SIZE_SYSTEMS, describeErrors, emptyVariant, newPhoto, rowsForColour, toBody, toForm } from '../lib/productForm'
import { photo } from '../lib/photo'
import { useApi } from '../lib/useApi'

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_PHOTOS = 20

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

function Photos({ images, colours, onAdd, onChange }) {
  const [uploading, setUploading] = useState(0)
  const [chosen, setChosen] = useState(null)
  const upload = async (event) => {
    const files = [...event.target.files]
    event.target.value = ''
    const good = files.filter((f) => PHOTO_TYPES.includes(f.type) && f.size <= 10 * 1024 * 1024)
    const problems = []
    if (good.length < files.length) problems.push('Photos must be JPEG, PNG or WebP, up to 10 MB.')
    const batch = good.slice(0, MAX_PHOTOS - images.length)
    if (batch.length < good.length) problems.push(`A product can have ${MAX_PHOTOS} photos.`)
    setUploading(batch.length)
    for (const file of batch) {
      const body = new FormData()
      body.append('image', file)
      try {
        const { url } = await api.post('/upload/image', body, {
          timeout: 60_000,
        })
        onAdd(newPhoto(url))
      } catch (error) {
        problems.push(`${file.name}: ${error.message}`)
      }
      setUploading((n) => n - 1)
    }
    setUploading(0)
    if (problems.length) notify.warning('Some photos were not added', problems.join(' '))
  }
  const move = (i, by) => {
    const next = [...images]
    ;[next[i], next[i + by]] = [next[i + by], next[i]]
    onChange(next)
  }
  // The large one: the photo that was clicked, else the main photo.
  const at = Math.max(
    images.findIndex((x) => x.key === chosen),
    0,
  )
  const shown = images[at]
  const add = (large) => (
    <label
      className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line-control p-2 text-center text-[13px] text-fg-secondary focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-focus hover:bg-surface-muted ${large ? 'h-72' : 'aspect-square'}`}
    >
      {large ? (
        <PictureOutlined className="size-8" aria-hidden />
      ) : (
        <PlusCircleFilled className="size-5 text-action" aria-hidden />
      )}
      {uploading ? `Uploading ${uploading}…` : 'Add photos'}
      <input
        type="file"
        multiple
        accept={PHOTO_TYPES.join()}
        className="sr-only"
        disabled={uploading > 0}
        onChange={upload}
      />
    </label>
  )
  return (
    <>
      {shown ? (
        <>
          <div className="relative h-72 overflow-hidden rounded-lg border border-line bg-canvas">
            <img src={photo(shown.url, 700)} alt={`Photo ${at + 1}`} className="size-full object-contain" />
            {at === 0 && (
              <span className="absolute top-2 left-2 rounded-md bg-surface px-2 py-0.5 text-xs font-medium shadow-card">
                Main photo
              </span>
            )}
            <div className="absolute right-2 bottom-2 flex rounded-md bg-surface shadow-card">
              <IconButton
                icon={ArrowLeftOutlined}
                label={`Move photo ${at + 1} earlier`}
                disabled={at === 0}
                onClick={() => move(at, -1)}
              />
              <IconButton
                icon={ArrowRightOutlined}
                label={`Move photo ${at + 1} later`}
                disabled={at === images.length - 1}
                onClick={() => move(at, 1)}
              />
              <IconButton
                danger
                icon={DeleteOutlined}
                label={`Remove photo ${at + 1}`}
                onClick={() => onChange(images.filter((x) => x.key !== shown.key))}
              />
            </div>
          </div>
          <SelectField
            className="mt-3"
            label={`Colour in photo ${at + 1}`}
            value={shown.colorName}
            onChange={(e) => onChange(images.map((x) => (x.key === shown.key ? { ...x, colorName: e.target.value } : x)))}
          >
            <option value="">Any colour</option>
            {[...new Set([...colours, shown.colorName])].filter(Boolean).map((colour) => (
              <option key={colour}>{colour}</option>
            ))}
          </SelectField>
          <ul className="mt-4 grid grid-cols-5 gap-2">
            {images.map((image, i) => (
              <li key={image.key}>
                <button
                  type="button"
                  aria-label={`Show photo ${i + 1}`}
                  aria-pressed={i === at}
                  onClick={() => setChosen(image.key)}
                  className={`block aspect-square w-full overflow-hidden rounded-lg border-2 bg-canvas transition-colors ${i === at ? 'border-action' : 'border-line hover:border-line-control'}`}
                >
                  <img src={photo(image.url, 160)} alt="" className="size-full object-cover" />
                </button>
              </li>
            ))}
            {images.length < MAX_PHOTOS && <li>{add(false)}</li>}
          </ul>
        </>
      ) : (
        add(true)
      )}
      <p className="mt-3 text-xs text-fg-tertiary">
        JPEG, PNG or WebP, up to 10 MB. The first photo is the one on listing pages.
      </p>
    </>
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
              <Photos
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

export default function ProductEditor() {
  const { id } = useParams()
  return id ? (
    <Existing key={id} id={id} />
  ) : (
    <WithCategories>{(categories) => <Editor key="new" categories={categories} />}</WithCategories>
  )
}

function WithCategories({ children }) {
  const state = useApi('/admin/categories')
  return <Loaded state={state}>{({ items }) => children(items)}</Loaded>
}

function Existing({ id }) {
  const product = useApi(`/admin/products/${id}`, undefined, { form: true })
  return (
    <Loaded state={product}>
      {(data) => (
        <WithCategories>
          {(categories) => <Editor key={data.updatedAt} product={data} categories={categories} reload={product.reload} />}
        </WithCategories>
      )}
    </Loaded>
  )
}

import { slugify } from './format'

export const SIZE_SYSTEMS = [
  ['', 'Work it out'],
  ['ALPHA', 'S, M, L'],
  ['CHEST', 'Chest (in)'],
  ['COLLAR', 'Collar (cm)'],
  ['WAIST', 'Waist (in)'],
  ['WAIST_INSEAM', 'Waist / length'],
  ['DRESS_UK', 'UK size'],
  ['DRESS_EU', 'EU size'],
  ['BRAND_NUMERIC', 'Brand size'],
  ['AGE_MONTHS', 'Age (months)'],
  ['AGE_YEARS', 'Age (years)'],
  ['ONE_SIZE', 'One size'],
  ['LENGTH', 'Length'],
]

let nextKey = 0
const key = () => `new-${(nextKey += 1)}`

export const emptyVariant = () => ({
  key: key(),
  sku: '',
  size: '',
  sizeSystem: '',
  colorName: '',
  price: '',
  compareAtPrice: '',
  stock: '0',
  isActive: true,
})

export const newPhoto = (url) => ({ key: key(), url, colorName: '' })

/** One row per size for a colour, with SKUs like LINEN-SHIRT-BLUE-M. */
export function rowsForColour(productName, { colorName, sizes, sizeSystem, price, compareAtPrice, stock }) {
  const code = (text) => slugify(text).toUpperCase()
  const list = sizes
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)
  return (list.length ? list : ['']).map((size) => ({
    ...emptyVariant(),
    size,
    sizeSystem,
    colorName: colorName.trim(),
    price,
    compareAtPrice,
    stock: stock || '0',
    sku: [productName, colorName, size].map(code).filter(Boolean).join('-').slice(0, 64),
  }))
}

export function toForm(product) {
  const text = (name) => product?.[name] ?? ''
  return {
    name: text('name'),
    description: text('description'),
    brand: product ? text('brand') : 'Eco',
    fabric: text('fabric'),
    fibreComposition: text('fibreComposition'),
    careInstructions: text('careInstructions'),
    categoryId: product?.category?.id ?? '',
    isActive: product?.isActive ?? true,
    isFeatured: product?.isFeatured ?? false,
    variants:
      product?.variants.map((v) => ({
        key: v.id,
        id: v.id,
        sku: v.sku,
        size: v.size ?? '',
        sizeSystem: v.sizeSystem ?? '',
        colorName: v.colorName ?? '',
        colorFamily: v.colorFamily,
        savedColorName: v.colorName ?? '',
        price: String(Number(v.price)),
        compareAtPrice: v.compareAtPrice ? String(Number(v.compareAtPrice)) : '',
        stock: String(v.stock),
        previousStock: v.stock,
        isActive: v.isActive,
      })) ?? [],
    images:
      product?.images.map((i) => ({
        key: i.id,
        id: i.id,
        url: i.url,
        colorName: i.colorName ?? '',
      })) ?? [],
  }
}

const clean = (object) => Object.fromEntries(Object.entries(object).filter(([, value]) => value !== '' && value != null))

/** What the API expects. A new product and an edit take slightly different bodies. */
export function toBody(form, isNew) {
  const { variants, images, ...fields } = form
  const rows = variants.map((v) => ({
    ...clean({
      sku: v.sku.trim(),
      size: v.size.trim(),
      sizeSystem: v.sizeSystem,
      colorName: v.colorName.trim(),
      // A renamed colour gets its filter colour worked out again.
      colorFamily: v.colorName.trim() === v.savedColorName ? v.colorFamily : null,
      compareAtPrice: v.compareAtPrice === '' ? null : Number(v.compareAtPrice),
    }),
    price: Number(v.price),
    stock: Number(v.stock),
    ...(!isNew && {
      isActive: v.isActive,
      ...(v.id && { id: v.id, previousStock: v.previousStock }),
    }),
  }))
  if (isNew) {
    return {
      ...clean(fields),
      slug: slugify(form.name),
      variants: rows,
      images: images.map((i, position) => clean({ url: i.url, alt: form.name, colorName: i.colorName, position })),
    }
  }
  return {
    ...fields,
    variants: rows,
    images: images.map((i) => ({
      ...(i.id ? { id: i.id } : { url: i.url }),
      colorName: i.colorName || null,
    })),
  }
}

const FIELD_NAMES = {
  sku: 'SKU',
  size: 'size',
  sizeSystem: 'size type',
  price: 'price',
  compareAtPrice: 'MRP',
  stock: 'stock',
  colorName: 'colour',
}

/** "variants.2.price" → "Size row 3, price: …" */
export function describeErrors(fields) {
  return fields.map(({ field, message }) => {
    const [list, index, name] = field.split('.')
    if (list === 'variants' && index) return `Size row ${Number(index) + 1}, ${FIELD_NAMES[name] ?? name}: ${message}`
    if (list === 'images' && index) return `Photo ${Number(index) + 1}: ${message}`
    return message
  })
}

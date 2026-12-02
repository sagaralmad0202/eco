import type { CatalogueQuery, Facets } from '@/services/products-api';

/** What the shopper has chosen in the filter sheet. */
export type FilterSelection = {
  /** Size keys from the facets, e.g. "ALPHA:M". */
  sizes: string[];
  /** Colour family ids. */
  colors: string[];
  /** Price bucket id from the facets. */
  price: string | null;
  minDiscount: number | null;
  inStock: boolean;
};

export const EMPTY_SELECTION: FilterSelection = {
  sizes: [],
  colors: [],
  price: null,
  minDiscount: null,
  inStock: false,
};

/** Price buckets offered by the store, matching the backend's PRICE_BUCKETS. */
export const PRICE_BUCKETS: { id: string; label: string; min: number; max: number | null }[] = [
  { id: 'under-500', label: 'Under ₹500', min: 0, max: 500 },
  { id: '500-1000', label: '₹500 – ₹999', min: 500, max: 1000 },
  { id: '1000-2000', label: '₹1,000 – ₹1,999', min: 1000, max: 2000 },
  { id: '2000-plus', label: '₹2,000+', min: 2000, max: null },
];

export function selectionCount(s: FilterSelection) {
  return s.sizes.length + s.colors.length + (s.price ? 1 : 0) + (s.minDiscount ? 1 : 0) + (s.inStock ? 1 : 0);
}

/** Query parameters for a selection. A bucket's upper bound is exclusive. */
export function selectionQuery(s: FilterSelection): CatalogueQuery {
  const bucket = PRICE_BUCKETS.find((b) => b.id === s.price);
  return {
    sizes: s.sizes.length ? s.sizes.join(',') : undefined,
    colors: s.colors.length ? s.colors.join(',') : undefined,
    minPrice: bucket && bucket.min > 0 ? bucket.min : undefined,
    maxPrice: bucket?.max != null ? bucket.max - 0.01 : undefined,
    minDiscount: s.minDiscount ?? undefined,
    inStock: s.inStock || undefined,
  };
}

/** One removable chip per applied value, labelled the way the sheet shows it. */
export function appliedChips(s: FilterSelection, facets: Facets | null) {
  const chips: { key: string; label: string; remove: (s: FilterSelection) => FilterSelection }[] = [];
  const sizeLabel = (key: string) => {
    for (const group of facets?.sizes ?? []) {
      const hit = group.values.find((v) => v.value === key);
      if (hit) return group.system === 'ALPHA' ? `Size ${hit.label}` : hit.label;
    }
    return key.split(':').pop() ?? key;
  };
  for (const size of s.sizes) {
    chips.push({ key: `size:${size}`, label: sizeLabel(size), remove: (x) => ({ ...x, sizes: x.sizes.filter((v) => v !== size) }) });
  }
  for (const color of s.colors) {
    const label = facets?.colors.find((c) => c.id === color)?.label ?? color;
    chips.push({ key: `color:${color}`, label, remove: (x) => ({ ...x, colors: x.colors.filter((v) => v !== color) }) });
  }
  if (s.price) {
    const label = PRICE_BUCKETS.find((b) => b.id === s.price)?.label ?? s.price;
    chips.push({ key: 'price', label, remove: (x) => ({ ...x, price: null }) });
  }
  if (s.minDiscount) {
    chips.push({ key: 'discount', label: `${s.minDiscount}% off or more`, remove: (x) => ({ ...x, minDiscount: null }) });
  }
  if (s.inStock) {
    chips.push({ key: 'stock', label: 'In stock', remove: (x) => ({ ...x, inStock: false }) });
  }
  return chips;
}

export function toggle(list: string[], value: string) {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

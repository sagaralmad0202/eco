// Shop filter state lives in the URL, so a filtered listing can be shared,
// bookmarked and survives a reload. These helpers translate between the URL,
// the API query and the labels shown on screen.

/** Price shortcuts, matching the backend's PRICE_BUCKETS. `max` is exclusive. */
export const PRICE_BUCKETS = [
  { id: "under-500", label: "Under ₹500", min: 0, max: 500 },
  { id: "500-1000", label: "₹500 – ₹999", min: 500, max: 1000 },
  { id: "1000-2000", label: "₹1,000 – ₹1,999", min: 1000, max: 2000 },
  { id: "2000-plus", label: "₹2,000 and above", min: 2000, max: null },
];

export const DISCOUNT_STEPS = [10, 20, 30, 40, 50];

export const SORTS = [
  { id: "newest", label: "Newest" },
  { id: "price_asc", label: "Price: low to high" },
  { id: "price_desc", label: "Price: high to low" },
  { id: "discount_desc", label: "Biggest discount" },
];
export const RELEVANCE = { id: "relevance", label: "Best match" };

export const COLLECTION_LABELS = {
  "new-arrivals": "New arrivals",
  festive: "Festive",
  wedding: "Wedding",
  "office-wear": "Office wear",
};

const list = (value) => (value ? value.split(",").filter(Boolean) : []);

/** Filter selection from the URL's search params. */
export function readSelection(params) {
  const discount = Number(params.get("discount"));
  return {
    sizes: list(params.get("sizes")),
    colors: list(params.get("colors")),
    price: PRICE_BUCKETS.some((b) => b.id === params.get("price")) ? params.get("price") : null,
    minDiscount: DISCOUNT_STEPS.includes(discount) ? discount : null,
    inStock: params.get("inStock") === "1",
  };
}

/** Writes a selection back into search params; page resets to 1. */
export function writeSelection(params, selection) {
  const next = new URLSearchParams(params);
  const set = (key, value) => (value ? next.set(key, value) : next.delete(key));
  set("sizes", selection.sizes.join(","));
  set("colors", selection.colors.join(","));
  set("price", selection.price);
  set("discount", selection.minDiscount ? String(selection.minDiscount) : "");
  set("inStock", selection.inStock ? "1" : "");
  next.delete("page");
  return next;
}

export function selectionCount(s) {
  return s.sizes.length + s.colors.length + (s.price ? 1 : 0) + (s.minDiscount ? 1 : 0) + (s.inStock ? 1 : 0);
}

export const EMPTY_SELECTION = { sizes: [], colors: [], price: null, minDiscount: null, inStock: false };

/** API query parameters for a selection. */
export function selectionQuery(s) {
  const bucket = PRICE_BUCKETS.find((b) => b.id === s.price);
  return {
    sizes: s.sizes.length ? s.sizes.join(",") : undefined,
    colors: s.colors.length ? s.colors.join(",") : undefined,
    minPrice: bucket && bucket.min > 0 ? bucket.min : undefined,
    // The API's maxPrice is inclusive; the bucket's upper bound is not.
    maxPrice: bucket?.max != null ? bucket.max - 0.01 : undefined,
    minDiscount: s.minDiscount ?? undefined,
    inStock: s.inStock || undefined,
  };
}

/** One removable chip per applied value, labelled the way the filters show it. */
export function appliedChips(s, facets) {
  const chips = [];
  const sizeLabel = (key) => {
    for (const group of facets?.sizes ?? []) {
      const hit = group.values.find((v) => v.value === key);
      if (hit) return group.system === "ALPHA" ? `Size ${hit.label}` : `${group.label} ${hit.label}`;
    }
    return key.split(":").pop();
  };
  for (const size of s.sizes) {
    chips.push({ key: `size:${size}`, label: sizeLabel(size), remove: (x) => ({ ...x, sizes: x.sizes.filter((v) => v !== size) }) });
  }
  for (const color of s.colors) {
    const label = facets?.colors?.find((c) => c.id === color)?.label ?? color;
    chips.push({ key: `color:${color}`, label, remove: (x) => ({ ...x, colors: x.colors.filter((v) => v !== color) }) });
  }
  if (s.price) {
    const label = PRICE_BUCKETS.find((b) => b.id === s.price)?.label ?? s.price;
    chips.push({ key: "price", label, remove: (x) => ({ ...x, price: null }) });
  }
  if (s.minDiscount) {
    chips.push({ key: "discount", label: `${s.minDiscount}% off or more`, remove: (x) => ({ ...x, minDiscount: null }) });
  }
  if (s.inStock) {
    chips.push({ key: "stock", label: "In stock", remove: (x) => ({ ...x, inStock: false }) });
  }
  return chips;
}

export function toggle(values, value) {
  return values.includes(value) ? values.filter((v) => v !== value) : [...values, value];
}

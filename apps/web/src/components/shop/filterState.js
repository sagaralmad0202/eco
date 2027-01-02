// Shop filter state lives in the URL, so a filtered listing can be shared,
// bookmarked and survives a reload. These helpers translate between the URL,
// the API query and the labels shown on screen.

/** Legacy price shortcuts accepted during the move to an editable price range. */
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

// Category-specific attribute filters, such as the bag filters (bag type,
// size, material, closure, strap type, laptop fit). The backend only returns
// facets for the attributes the requested categories filter on. In the URL
// each one is "attr.<key>=a,b"; the API takes "<key>=a,b".
const ATTR_PREFIX = "attr.";

const ATTRIBUTE_LABELS = {
  bagType: "Bag type",
  bagSize: "Bag size",
  material: "Material",
  closure: "Closure",
  strapType: "Strap type",
  laptopFit: "Laptop fit",
  lensType: "Lens type",
  uvProtection: "UV protection",
  frameMaterial: "Frame material",
  frameShape: "Frame shape",
  kurtaShape: "Kurta shape",
  work: "Work",
  setContents: "Set includes",
  stitching: "Stitching",
  drape: "Drape",
  blousePiece: "Blouse piece",
  fastening: "Fastening",
  packCount: "Items in pack",
};

// Values whose display form is not simply the hyphens turned into spaces.
const ATTRIBUTE_VALUE_LABELS = {
  uv400: "UV400",
  "blue-light-filter": "Blue-light filter",
  "a-line": "A-line",
  "v-neck": "V-neck",
  "pull-on": "Pull-on",
  "tie-up": "Tie-up",
};

const ATTRIBUTE_VALUE_ORDER = {
  bagSize: ["mini", "small", "medium", "large"],
  laptopFit: ["13-inch", "14-inch", "15.6-inch", "no-laptop-sleeve"],
};

/** "strapType" → "Strap type". */
export function attributeLabel(key) {
  if (ATTRIBUTE_LABELS[key]) return ATTRIBUTE_LABELS[key];
  const words = key.replace(/([A-Z])/g, " $1").toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** "faux-leather" → "Faux leather"; measurements such as "15.6-inch" stay as they are. */
export function attributeValueLabel(value) {
  const text = String(value);
  if (ATTRIBUTE_VALUE_LABELS[text]) return ATTRIBUTE_VALUE_LABELS[text];
  if (/^\d/.test(text)) return text;
  const words = text.replace(/-/g, " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** Facet values in their natural order where there is one (mini → large), else as counted. */
export function orderedAttributeValues(key, values = []) {
  const order = ATTRIBUTE_VALUE_ORDER[key];
  if (!order) return values;
  const rank = (v) => (order.includes(v.value) ? order.indexOf(v.value) : order.length);
  return [...values].sort((a, b) => rank(a) - rank(b));
}

export function toggleAttribute(attrs = {}, key, value) {
  const values = toggle(attrs[key] ?? [], value);
  const next = { ...attrs };
  if (values.length) next[key] = values;
  else delete next[key];
  return next;
}

const attributeCount = (attrs = {}) => Object.values(attrs).reduce((n, values) => n + values.length, 0);

const list = (value) => (value ? value.split(",").filter(Boolean) : []);

function readAttributes(params) {
  const attrs = {};
  for (const [name, value] of params) {
    const key = name.startsWith(ATTR_PREFIX) ? name.slice(ATTR_PREFIX.length) : "";
    const values = list(value);
    if (/^[a-zA-Z]+$/.test(key) && values.length) attrs[key] = values;
  }
  return attrs;
}

/** Filter selection from the URL's search params. */
export function readSelection(params) {
  const discount = Number(params.get("discount"));
  const legacyPrice = PRICE_BUCKETS.find((bucket) => bucket.id === params.get("price"));
  const numberParam = (key) => {
    const value = params.get(key);
    return value != null && value !== "" && Number.isFinite(Number(value)) ? Number(value) : null;
  };
  return {
    categories: list(params.get("categories")),
    sizes: list(params.get("sizes")),
    colors: list(params.get("colors")),
    minPrice: numberParam("minPrice") ?? (legacyPrice ? legacyPrice.min : null),
    maxPrice: numberParam("maxPrice") ?? (legacyPrice?.max != null ? legacyPrice.max - 0.01 : null),
    minDiscount: DISCOUNT_STEPS.includes(discount) ? discount : null,
    attrs: readAttributes(params),
  };
}

/** Writes a selection back into search params; page resets to 1. */
export function writeSelection(params, selection) {
  const next = new URLSearchParams(params);
  const set = (key, value) => (value != null && value !== "" ? next.set(key, value) : next.delete(key));
  set("categories", selection.categories.join(","));
  set("sizes", selection.sizes.join(","));
  set("colors", selection.colors.join(","));
  set("minPrice", selection.minPrice);
  set("maxPrice", selection.maxPrice);
  next.delete("price");
  set("discount", selection.minDiscount ? String(selection.minDiscount) : "");
  for (const name of [...next.keys()]) if (name.startsWith(ATTR_PREFIX)) next.delete(name);
  for (const [key, values] of Object.entries(selection.attrs ?? {})) {
    if (values.length) next.set(`${ATTR_PREFIX}${key}`, values.join(","));
  }
  next.delete("inStock");
  next.delete("page");
  return next;
}

export function selectionCount(s, categoryItems) {
  const categories = categoryItems
    ? categoryItems.filter((item) => (item.slugs ?? [item.slug]).some((slug) => s.categories.includes(slug))).length
    : s.categories.length;
  return (
    categories +
    s.sizes.length +
    s.colors.length +
    (s.minPrice != null || s.maxPrice != null ? 1 : 0) +
    (s.minDiscount ? 1 : 0) +
    attributeCount(s.attrs)
  );
}

export const EMPTY_SELECTION = { categories: [], sizes: [], colors: [], minPrice: null, maxPrice: null, minDiscount: null, attrs: {} };

/** API query parameters for a selection. */
export function selectionQuery(s) {
  const attributes = Object.entries(s.attrs ?? {})
    .filter(([, values]) => values.length)
    .map(([key, values]) => [key, values.join(",")]);
  return {
    ...Object.fromEntries(attributes),
    categories: s.categories.length ? s.categories.join(",") : undefined,
    sizes: s.sizes.length ? s.sizes.join(",") : undefined,
    colors: s.colors.length ? s.colors.join(",") : undefined,
    minPrice: s.minPrice ?? undefined,
    maxPrice: s.maxPrice ?? undefined,
    minDiscount: s.minDiscount ?? undefined,
  };
}

/** One removable chip per applied value, labelled the way the filters show it. */
export function appliedChips(s, facets, categoryItems = []) {
  const chips = [];
  const sizeLabel = (key) => {
    for (const group of facets?.sizes ?? []) {
      const hit = group.values.find((v) => v.value === key);
      if (hit) return group.system === "ALPHA" ? `Size ${hit.label}` : `${group.label} ${hit.label}`;
    }
    return key.split(":").pop();
  };
  const categorized = new Set();
  for (const item of categoryItems) {
    const slugs = item.slugs ?? [item.slug];
    const selected = slugs.filter((slug) => s.categories.includes(slug));
    if (!selected.length) continue;
    selected.forEach((slug) => categorized.add(slug));
    chips.push({
      key: `category:${item.key ?? item.slug ?? item.name}`,
      label: item.name,
      remove: (x) => ({ ...x, categories: x.categories.filter((slug) => !slugs.includes(slug)) }),
    });
  }
  for (const category of s.categories) {
    if (categorized.has(category)) continue;
    chips.push({ key: `category:${category}`, label: category, remove: (x) => ({ ...x, categories: x.categories.filter((v) => v !== category) }) });
  }
  for (const size of s.sizes) {
    chips.push({ key: `size:${size}`, label: sizeLabel(size), remove: (x) => ({ ...x, sizes: x.sizes.filter((v) => v !== size) }) });
  }
  for (const color of s.colors) {
    const label = facets?.colors?.find((c) => c.id === color)?.label ?? color;
    chips.push({ key: `color:${color}`, label, remove: (x) => ({ ...x, colors: x.colors.filter((v) => v !== color) }) });
  }
  if (s.minPrice != null || s.maxPrice != null) {
    const min = s.minPrice ?? 0;
    const max = s.maxPrice ?? facets?.price?.max;
    const label = max == null ? `From ₹${min}` : `₹${min.toLocaleString("en-IN")} – ₹${max.toLocaleString("en-IN")}`;
    chips.push({ key: "price", label, remove: (x) => ({ ...x, minPrice: null, maxPrice: null }) });
  }
  if (s.minDiscount) {
    chips.push({ key: "discount", label: `${s.minDiscount}% off or more`, remove: (x) => ({ ...x, minDiscount: null }) });
  }
  for (const [key, values] of Object.entries(s.attrs ?? {})) {
    for (const value of values) {
      chips.push({
        key: `attr:${key}:${value}`,
        label: `${attributeLabel(key)}: ${attributeValueLabel(value)}`,
        remove: (x) => ({ ...x, attrs: toggleAttribute(x.attrs, key, value) }),
      });
    }
  }
  return chips;
}

export function toggle(values, value) {
  return values.includes(value) ? values.filter((v) => v !== value) : [...values, value];
}

// Backend product -> the shape the cards, quick view and product page use.
//
// The backend owns the clothing catalogue: colours come from `options.colors`
// (merchant shade + filter family + hex), sizes from `options.sizes` grouped
// by size system, ratings from real reviews. Nothing here invents a rating,
// a badge or a swatch; when the data is missing the UI shows less.

import { discountPercent, isHotDeal } from "./pricing";

/** Swatch for a colourway whose family the merchant hasn't set. */
const UNKNOWN_SWATCH = "#B8B8B8";
/** Multicolour has no single hex; swatches render it as a split. */
export const MULTICOLOUR_SWATCH = "multicolour";

export function swatchColor(option) {
  if (!option) return UNKNOWN_SWATCH;
  if (option.family === "multicolour") return MULTICOLOUR_SWATCH;
  return option.hex || UNKNOWN_SWATCH;
}

/** Inline style for a swatch: a solid colour, or a split for multicolour. */
export function swatchStyle(color) {
  if (color === MULTICOLOUR_SWATCH) {
    return {
      background:
        "conic-gradient(#D9534F 0 25%, #F0AD4E 0 50%, #5CB85C 0 75%, #428BCA 0)",
    };
  }
  return { backgroundColor: color };
}

function isMisassignedFallbackImage(product, url) {
  if (product?.slug !== "womens-high-rise-cropped-linen-culottes") return false;
  const filename = String(url ?? "").split(/[?#]/, 1)[0].split("/").pop();
  return filename?.toLowerCase() === "p1.webp";
}

function normalizeImages(product) {
  if (Array.isArray(product.imageItems) && product.imageItems.length > 0) {
    const imageItems = product.imageItems.filter(
      (item) => !isMisassignedFallbackImage(product, item?.url),
    );
    if (imageItems.length > 0) return imageItems;
  }
  const items = [];
  const seen = new Set();
  for (const img of Array.isArray(product.images) ? product.images : []) {
    const url = typeof img === "string" ? img : img?.url;
    if (!url || seen.has(url) || isMisassignedFallbackImage(product, url)) continue;
    seen.add(url);
    items.push({
      url,
      colorName: typeof img === "object" ? (img.colorName ?? null) : null,
    });
  }
  if (
    product.image &&
    !seen.has(product.image) &&
    !isMisassignedFallbackImage(product, product.image)
  ) {
    items.unshift({ url: product.image, colorName: null });
  }
  return items;
}

const modelViewKeysByProduct = {
  "ivory-cotton-crew-neck-t-shirt": "tee",
  "navy-cotton-pique-polo": "polo",
  "sage-ribbed-tank-top": "tank",
  "terracotta-boxy-crop-top": "crop",
  "plum-tie-neck-blouse": "blouse",
  "sky-blue-cotton-shirt": "shirt",
  "mustard-cotton-tunic": "tunic",
};

// The mustard side photo for this tank is a charcoal image despite its filename.
// Keep it out of the mustard gallery until the correct source photo is available.
const incorrectColorImages = {
  "sage-ribbed-tank-top": {
    Mustard: ["tank-side-model-mustard.jpg"],
  },
};

function isIncorrectColorImage(product, colorName, url) {
  const filename = String(url ?? "").split(/[?#]/, 1)[0].split("/").pop();
  return incorrectColorImages[product?.slug]?.[colorName]?.includes(filename) ?? false;
}

// The `v` (content hash) and `w` (width) query params describe the ORIGINAL
// file. Once the filename is swapped for a model-worn view they are wrong, and
// productImageSources() would build WebP variant URLs that don't exist (404).
// Drop them so the swapped photo loads as its plain original.
function withoutStaleVersion(url, original) {
  if (url === original) return url;
  try {
    const parsed = new URL(url);
    parsed.searchParams.delete("v");
    parsed.searchParams.delete("w");
    return parsed.toString();
  } catch {
    return url.replace(/([?&])(v|w)=[^&#]*&?/g, "$1").replace(/[?&]+(?=#|$)/, "");
  }
}

function modelWornViewUrl(product, url, colorName) {
  const styleKey = modelViewKeysByProduct[product?.slug];
  if (!styleKey || typeof url !== "string") {
    return url;
  }
  return withoutStaleVersion(rewriteModelWornView(product, url, colorName, styleKey), url);
}

function rewriteModelWornView(product, url, colorName, styleKey) {

  let galleryUrl = url.replace(
    new RegExp(`/${styleKey}-(back|side|detail)\\.jpg(?=[?#]|$)`, "i"),
    `/${styleKey}-$1-model.jpg`,
  );

  const optionImage = product.colorOptions?.find((option) => option.name === colorName)?.image;
  const colorKey = optionImage?.match(
    new RegExp(`/${styleKey}-model-([a-z0-9-]+)\\.jpg(?=[?#]|$)`, "i"),
  )?.[1];

  if (!colorKey) return galleryUrl;

  return galleryUrl.replace(
    new RegExp(`/${styleKey}-(back|side|detail)(?:-model)?\\.jpg(?=[?#]|$)`, "i"),
    `/${styleKey}-$1-model-${colorKey}.jpg`,
  );
}

/**
 * Returns gallery URLs ordered so the selected colourway's photo appears first,
 * followed by shared multi-angle views (back/side/detail).
 */
export function imagesForColor(product, colorName) {
  if (!product) return [];
  const base = (Array.isArray(product.images)
    ? product.images
    : product.image
      ? [product.image]
        : []).filter((url) => !isMisassignedFallbackImage(product, url));
  if (!colorName) return base.map((url) => modelWornViewUrl(product, url)).slice(0, 4);

  const optionImage =
    product.colorOptions?.find((c) => c.name === colorName)?.image ?? null;
  const optionImg = isMisassignedFallbackImage(product, optionImage)
    ? null
    : optionImage;
  const items = Array.isArray(product.imageItems) ? product.imageItems : [];
  const matching = items
    .filter(
      (item) =>
        item.colorName === colorName &&
        !isMisassignedFallbackImage(product, item.url),
    )
    .map((item) => item.url);
  if (optionImg && !matching.includes(optionImg)) matching.unshift(optionImg);

  const shared = items
    .filter(
      (item) =>
        !item.colorName &&
        !isMisassignedFallbackImage(product, item.url),
    )
    .map((item) => item.url);
  const tail = matching.length > 0 ? shared : base;

  const ordered = [];
  for (const url of [...matching, ...tail]) {
    const galleryUrl = modelWornViewUrl(product, url, colorName);
    if (isIncorrectColorImage(product, colorName, galleryUrl)) continue;
    if (galleryUrl && !ordered.includes(galleryUrl)) ordered.push(galleryUrl);
  }
  return (ordered.length > 0 ? ordered : base).slice(0, 4);
}

/**
 * Picks the signature colourway matching the product's primary hero photo first,
 * falling back to the first colour option.
 */
export function defaultColorName(product) {
  if (!product) return null;
  const hero = product.image || product.mainImage || null;
  const options = Array.isArray(product.colorOptions) ? product.colorOptions : [];
  const heroMatch = hero ? options.find((opt) => opt.image === hero) : null;
  return heroMatch?.name ?? options[0]?.name ?? null;
}

const buyable = (v) => v.isActive !== false && (v.inStock ?? v.stock > 0);

/** The variant the listing price comes from: cheapest, preferring buyable. */
function priceVariant(product, variants) {
  const active = variants.filter((v) => v.isActive !== false);
  if (!active.length) return null;
  const from = product.priceFrom != null ? Number(product.priceFrom) : null;
  const atFrom = active.filter((v) => from !== null && Number(v.price) === from);
  const pool = atFrom.length ? atFrom : active;
  return (
    pool.find((v) => v.compareAtPrice && buyable(v)) ??
    pool.find(buyable) ??
    pool.reduce((a, b) => (Number(b.price) < Number(a.price) ? b : a), pool[0])
  );
}

function ratingOf(product) {
  const r = product.rating;
  if (r && typeof r === "object") {
    return { average: Number(r.average) || 0, count: Number(r.count) || 0 };
  }
  if (typeof r === "number") return { average: r, count: Number(product.reviews) || 0 };
  return { average: 0, count: 0 };
}

/**
 * Backend product -> card product.
 *
 * @param {Object} product - a row from GET /products or GET /products/:slug
 * @returns {Object|null}
 */
export function toCardProduct(product) {
  if (!product) return null;

  const variants = Array.isArray(product.variants) ? product.variants : [];
  const chosen = priceVariant(product, variants);
  const imageItems = normalizeImages(product);
  const images = imageItems.map((item) => item.url);
  const { average, count } = ratingOf(product);

  const price = product.priceFrom ?? chosen?.price ?? product.price ?? "0";
  // The original price (MRP) belongs to the variant the price comes from. A
  // wishlist row has no variants; the server put both prices on the product.
  const original = chosen ? chosen.compareAtPrice : product.compareAtPrice;
  const saving = discountPercent(price, original);
  const mrp = saving ? String(Number(original)) : null;

  const colorOptions = product.options?.colors ?? [];
  const category =
    product.category && typeof product.category === "object"
      ? product.category
      : { name: product.category || "", slug: String(product.category || "").toLowerCase() };

  return {
    id: product.id,
    productId: product.id,
    slug: product.slug,
    handle: product.slug,
    name: product.name,

    description: product.description || "",
    // Cards show the shade under the name when there is only one.
    desc: colorOptions.length === 1 ? colorOptions[0].name : "",
    brand: product.brand ?? null,

    price,
    compareAtPrice: mrp,
    oldPrice: mrp,
    discountPercent: saving,
    priceFrom: product.priceFrom ?? null,

    image: images[0] || "",
    mainImage: images[0] || "",
    images,
    thumbs: images,
    imageItems,

    colors: colorOptions.map(swatchColor).slice(0, 5),
    colorOptions,
    sizeGroups: product.options?.sizes ?? [],

    rating: average,
    reviews: count,

    // The saving shows in the price row (PriceTag). A deep enough one also
    // earns the "Hot Deal" label on the photo; no other badge comes from data.
    hotDeal: isHotDeal(saving),
    badge: null,
    liked: typeof product.liked === "boolean" ? product.liked : false,

    // Quick add from a card buys the listing-price variant.
    variantId: chosen?.id ?? null,
    variants,
    inStock: product.inStock ?? variants.some(buyable),

    category: category.name,
    categorySlug: category.slug,
    rawCategory: product.category,
    listedIn: product.listedIn ?? [],

    fabric: product.fabric ?? null,
    fibreComposition: product.fibreComposition ?? null,
    careInstructions: product.careInstructions ?? null,
    attributes: product.attributes ?? {},
    patterns: product.patterns ?? [],
    occasions: product.occasions ?? [],
    sizeChart: product.sizeChart ?? null,
    rawReviews: product.reviews,
  };
}

/** Maps a list response's `items` array. */
export function toCardProducts(items) {
  if (!Array.isArray(items)) return [];
  return items.map(toCardProduct).filter(Boolean);
}

/**
 * Wishlist rows carry a flattened product, not the full catalogue shape.
 */
export function wishlistRowToCardProduct(row) {
  if (!row?.product) return null;
  const adapted = toCardProduct(row.product);
  return {
    ...adapted,
    liked: true,
    addedAt: row.addedAt,
  };
}

/**
 * The browse tree without empty branches. The API already prunes nodes with
 * no stock; this guards menus against a backend that reports them with
 * productCount 0. A node with no count at all is kept.
 */
export function stockedCategoryTree(nodes) {
  if (!Array.isArray(nodes)) return [];
  return nodes
    .filter((node) => node && node.productCount !== 0)
    .map((node) => (node.children ? { ...node, children: stockedCategoryTree(node.children) } : node));
}

/** The node with this slug and the path of nodes leading to it. */
export function findCategoryPath(nodes, slug) {
  for (const node of nodes ?? []) {
    if (node.slug === slug) return [node];
    const below = findCategoryPath(node.children, slug);
    if (below.length) return [node, ...below];
  }
  return [];
}

export default toCardProduct;

// Pure catalogue logic: reading size/colour from merchant labels, and the
// shopping filters, sort and facet counts from requirement.md §4.
//
// Everything here works on plain "index" objects (see product.service.js
// loadCatalogueIndex) so it can be unit-tested without a database.
//
// Filter semantics, in one place:
//   * Values within one filter are OR'd; different filters are AND'd.
//   * Size, colour, price, stock and discount must all hold for the SAME
//     variant (SKU) — "Black + M + In stock" needs a purchasable black M.
//   * A style is counted once, and counts are computed before pagination.
//   * The card price is the lowest price among the variants that matched,
//     and price sorting uses that same number across the whole result.

const {
  SHADE_TO_FAMILY,
  COLOR_FAMILY_IDS,
  ALPHA_ORDER,
  ALPHA_EQUIVALENTS,
  SIZE_SYSTEMS,
  NEW_ARRIVAL_DAYS,
  OCCASION_COLLECTIONS,
  PRICE_BUCKETS,
  DISCOUNT_THRESHOLDS,
  ATTRIBUTE_FILTER_KEYS,
} = require("../config/catalogue.constants");

// ---------------------------------------------------------------------------
// Colour
// ---------------------------------------------------------------------------

/**
 * Maps a merchant shade ("Emerald Green") to a colour family. Returns
 * { family, confident }. An unknown shade returns family null: the merchant
 * must confirm it rather than the store guessing (requirement §3).
 */
function colorFamilyForShade(shade) {
  if (!shade) return { family: null, confident: false };
  const key = shade.trim().toLowerCase();
  if (SHADE_TO_FAMILY[key]) return { family: SHADE_TO_FAMILY[key], confident: true };

  // "Light Blue", "Deep Navy": exactly one word naming a family is a safe
  // match. Two ("Blue Green") or none ("Terracotta") needs a person.
  const words = key.split(/[\s/-]+/);
  const families = [...new Set(words.map((w) => SHADE_TO_FAMILY[w]).filter(Boolean))];
  if (families.length === 1) return { family: families[0], confident: true };
  return { family: null, confident: false };
}

// ---------------------------------------------------------------------------
// Size
// ---------------------------------------------------------------------------

const AGE_MONTHS_RE = /^(newborn|nb|\d+\s*[-–]\s*\d+\s*m(onths)?)$/i;
const AGE_YEARS_RE = /^\d+\s*[-–]\s*\d+\s*(y|yrs|years)?$/i;
const WAIST_INSEAM_RE = /^W\s*(\d{2})\s*\/\s*L\s*(\d{2})$/i;

/**
 * Reads a supplier size label into { size, sizeSystem, waist, inseam }.
 * `systemHint` wins when the supplier states the system. Returns
 * sizeSystem null when the label cannot be classified with confidence.
 */
function parseSize(label, systemHint) {
  if (!label) return { size: null, sizeSystem: null, waist: null, inseam: null };
  const size = String(label).trim();
  const upper = size.toUpperCase();
  const result = { size, sizeSystem: systemHint || null, waist: null, inseam: null };

  const wl = WAIST_INSEAM_RE.exec(size);
  if (wl) {
    result.sizeSystem = systemHint || "WAIST_INSEAM";
    result.waist = Number(wl[1]);
    result.inseam = Number(wl[2]);
    return result;
  }
  if (systemHint) {
    if (systemHint === "WAIST" && /^\d{2}$/.test(size)) result.waist = Number(size);
    return result;
  }
  if (ALPHA_ORDER.includes(upper) || ALPHA_EQUIVALENTS[upper]) result.sizeSystem = "ALPHA";
  else if (/^(one size|os|free size)$/i.test(size)) result.sizeSystem = "ONE_SIZE";
  else if (/^UK\s*\d+$/i.test(size)) result.sizeSystem = "DRESS_UK";
  else if (/^EU\s*\d+$/i.test(size)) result.sizeSystem = "DRESS_EU";
  else if (AGE_MONTHS_RE.test(size)) result.sizeSystem = "AGE_MONTHS";
  else if (AGE_YEARS_RE.test(size)) result.sizeSystem = "AGE_YEARS";
  // A bare number ("32", "40") could be waist, chest or a brand size: unknown
  // until the supplier says which.
  return result;
}

/** Sort key so sizes list in measurement order (XS < S < M, 28 < 30). */
function sizeSortKey({ size, sizeSystem, waist, inseam }) {
  if (!size) return null;
  const upper = size.toUpperCase();
  if (sizeSystem === "ALPHA") {
    const index = ALPHA_ORDER.indexOf(ALPHA_EQUIVALENTS[upper] || upper);
    return index === -1 ? 1000 : index * 10;
  }
  if (sizeSystem === "WAIST_INSEAM" && waist && inseam) return waist * 100 + inseam;
  if (sizeSystem === "AGE_MONTHS" && /^(newborn|nb)$/i.test(size)) return 0;
  const firstNumber = /(\d+)/.exec(size);
  if (!firstNumber) return null;
  const n = Number(firstNumber[1]);
  return sizeSystem === "AGE_YEARS" ? n * 12 : n;
}

/**
 * Splits a legacy variant title "Shade / Size" into structured fields, and
 * says whether a person should confirm the result.
 */
function parseVariantTitle(title) {
  const parts = String(title || "").split("/").map((p) => p.trim()).filter(Boolean);
  // "W32 / L30" style titles carry no colour.
  const [colorName, ...sizeParts] = parts.length >= 2 ? parts : [null, ...parts];
  const sizeLabel = sizeParts.join(" / ") || null;
  const sizeInfo = parseSize(sizeLabel);
  const { family, confident } = colorFamilyForShade(colorName);
  const needsReview = !confident || (sizeLabel !== null && !sizeInfo.sizeSystem);
  return {
    colorName: colorName || null,
    colorFamily: family,
    ...sizeInfo,
    sizeSort: sizeSortKey(sizeInfo),
    needsReview,
  };
}

/** Size key used in filters: "ALPHA:M", "WAIST_INSEAM:W32/L30". */
function sizeKey(sizeSystem, size) {
  return `${sizeSystem}:${String(size).toUpperCase().replace(/\s+/g, "")}`;
}

// ---------------------------------------------------------------------------
// Prices
// ---------------------------------------------------------------------------

/**
 * Whole-percent saving from the original price (MRP), rounded down so a claim
 * is never overstated. Worked in whole paise so 100 -> 71 is exactly 29%, not
 * 28.999…%. Null when the MRP is missing, not above the price, or the saving
 * is under 1%. The web and app use the same rule (src/utils/pricing.js,
 * eco-mobile/src/constants/pricing.ts).
 */
function discountPercent(price, compareAtPrice) {
  if (compareAtPrice == null) return null;
  const now = Math.round(Number(price) * 100);
  const was = Math.round(Number(compareAtPrice) * 100);
  if (!(now >= 0) || !(was > now)) return null;
  const percent = Math.floor(((was - now) * 100) / was);
  return percent >= 1 ? percent : null;
}

// ---------------------------------------------------------------------------
// Query → predicates
// ---------------------------------------------------------------------------

function list(value) {
  if (value == null || value === "") return [];
  const raw = Array.isArray(value) ? value : String(value).split(",");
  return raw.map((v) => String(v).trim()).filter(Boolean);
}

/**
 * Normalises the listing query into filter sets. `resolveCategories(slugs)`
 * returns the category IDs those slugs cover (subtrees included).
 */
/** The lower-case words of a search box entry, as the shop and typeahead both match them. */
function searchTokens(text) {
  return String(text ?? "").toLowerCase().split(/\s+/).filter(Boolean);
}

const escapeRegExp = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Matches a search word at the start of a word, as shoppers expect: "men"
 * finds "Men's" but not "Women", and "sung" finds "Sunglasses" but not "Unsung".
 */
function wordStartPattern(token) {
  return new RegExp(`(^|[^a-z0-9])${escapeRegExp(token)}`);
}

/** True when `token` starts a word of the lower-case `text`. */
function startsWord(text, token) {
  return wordStartPattern(token).test(text);
}

function buildFilters(query, { resolveCategories, now = new Date() } = {}) {
  const lower = (v) => list(v).map((s) => s.toLowerCase());

  const categorySlugs = lower(query.categories || query.category);
  const virtual = new Set(["all", "new-arrivals", "new arrivals", "sale"]);
  const collections = new Set(lower(query.collection));
  if (categorySlugs.includes("new-arrivals") || categorySlugs.includes("new arrivals")) {
    collections.add("new-arrivals");
  }
  if (categorySlugs.includes("sale")) collections.add("sale");
  const realSlugs = categorySlugs.filter((s) => !virtual.has(s));
  const departments = lower(query.department);

  // Sizes: "ALPHA:M" matches exactly that system; a bare "M" matches the label
  // M in any system — never a substring, so "M" can't match "Emerald".
  const sizes = list(query.sizes || query.size).map((s) => {
    const [maybeSystem, ...rest] = s.split(":");
    if (rest.length && SIZE_SYSTEMS[maybeSystem.toUpperCase()]) {
      return { system: maybeSystem.toUpperCase(), label: rest.join(":").toUpperCase().replace(/\s+/g, "") };
    }
    return { system: null, label: s.toUpperCase().replace(/\s+/g, "") };
  });

  const colorInput = lower(query.colors || query.color);
  // Accept a family id, or a shade the store knows how to map.
  const colorFamilies = colorInput
    .map((c) => (COLOR_FAMILY_IDS.includes(c) ? c : colorFamilyForShade(c).family))
    .filter(Boolean);

  const occasions = lower(query.occasions || query.occasion);
  for (const c of collections) if (OCCASION_COLLECTIONS[c]) occasions.push(OCCASION_COLLECTIONS[c]);

  return {
    categoryIds: realSlugs.length || departments.length
      ? new Set(resolveCategories([...realSlugs, ...departments]))
      : null,
    newArrivalsSince: collections.has("new-arrivals")
      ? new Date(now.getTime() - NEW_ARRIVAL_DAYS * 86400000)
      : null,
    saleOnly: collections.has("sale"),
    maternity: collections.has("maternity"),
    featured: query.featured === true,
    searchTokens: searchTokens(query.search),
    searchPatterns: searchTokens(query.search).map(wordStartPattern),
    brands: lower(query.brands || query.brand),
    fabrics: lower(query.fabrics || query.fabric),
    patterns: lower(query.patterns || query.pattern),
    occasions,
    // Variant (same-SKU) filters
    minPrice: query.minPrice,
    maxPrice: query.maxPrice,
    inStock: query.inStock === true,
    colorFamilies,
    colorRequested: colorInput.length > 0,
    sizes,
    waists: list(query.waist).map(Number).filter(Number.isFinite),
    inseams: list(query.inseam).map(Number).filter(Number.isFinite),
    minDiscount: query.minDiscount ?? null,
    // Category attribute filters, e.g. { bagType: ["tote", "backpack"] }.
    attributes: Object.fromEntries(
      ATTRIBUTE_FILTER_KEYS.map((key) => [key, lower(query[key])]).filter(([, values]) => values.length),
    ),
  };
}

/**
 * A product's values for one attribute, lower-cased for matching. Strings,
 * numbers and lists of them count; nested objects (dimensions) do not.
 */
function attributeValues(attributes, key) {
  const raw = attributes?.[key];
  const values = Array.isArray(raw) ? raw : [raw];
  return values
    .filter((v) => typeof v === "string" || typeof v === "number")
    .map((v) => String(v).trim().toLowerCase())
    .filter(Boolean);
}

// Each facet is computed with every filter except its own, so choosing "M"
// still shows how many styles come in L. These names identify the facet a
// predicate belongs to.
const PRODUCT_PREDICATES = {
  category: (p, f) => !f.categoryIds || p.categoryIds.some((id) => f.categoryIds.has(id)),
  collection: (p, f) =>
    (!f.newArrivalsSince || new Date(p.publishedAt) >= f.newArrivalsSince) &&
    (!f.featured || p.isFeatured) &&
    (!f.maternity || p.attributes?.maternity === true),
  search: (p, f) => f.searchPatterns.every((re) => re.test(p.searchText)),
  brand: (p, f) => !f.brands.length || f.brands.includes((p.brand || "").toLowerCase()),
  fabric: (p, f) => !f.fabrics.length || f.fabrics.includes(p.fabric),
  pattern: (p, f) => !f.patterns.length || p.patterns.some((x) => f.patterns.includes(x)),
  occasion: (p, f) => !f.occasions.length || p.occasions.some((x) => f.occasions.includes(x)),
  // One predicate per attribute, so each attribute facet can skip its own.
  ...Object.fromEntries(
    ATTRIBUTE_FILTER_KEYS.map((key) => [
      `attr:${key}`,
      (p, f) => !f.attributes?.[key] || attributeValues(p.attributes, key).some((v) => f.attributes[key].includes(v)),
    ]),
  ),
};

const VARIANT_PREDICATES = {
  price: (v, f) =>
    (f.minPrice === undefined || v.price >= f.minPrice) &&
    (f.maxPrice === undefined || v.price <= f.maxPrice),
  stock: (v, f) => !f.inStock || v.stock > 0,
  color: (v, f) =>
    !f.colorRequested ||
    f.colorFamilies.includes(v.colorFamily) ||
    v.secondaryColorFamilies.some((c) => f.colorFamilies.includes(c)),
  size: (v, f) =>
    !f.sizes.length ||
    (v.size != null &&
      f.sizes.some(
        (s) => s.label === v.size.toUpperCase().replace(/\s+/g, "") && (!s.system || s.system === v.sizeSystem),
      )),
  waist: (v, f) => !f.waists.length || f.waists.includes(v.waist),
  inseam: (v, f) => !f.inseams.length || f.inseams.includes(v.inseam),
  discount: (v, f) =>
    (!f.saleOnly || v.discount !== null) &&
    (f.minDiscount === null || (v.discount !== null && v.discount >= f.minDiscount)),
};

/**
 * Returns [{ product, eligible: variants[] }] for products that pass every
 * predicate except those named in `skip`.
 */
function matchCatalogue(index, filters, skip = []) {
  const out = [];
  for (const product of index) {
    let ok = true;
    for (const [name, test] of Object.entries(PRODUCT_PREDICATES)) {
      if (!skip.includes(name) && !test(product, filters)) { ok = false; break; }
    }
    if (!ok) continue;
    const eligible = product.variants.filter((v) =>
      Object.entries(VARIANT_PREDICATES).every(([name, test]) => skip.includes(name) || test(v, filters)),
    );
    if (eligible.length) out.push({ product, eligible });
  }
  return out;
}

function relevance(product, patterns) {
  let score = 0;
  for (const re of patterns) {
    if (re.test(product.name.toLowerCase())) score += 3;
    if (re.test(product.typeName.toLowerCase())) score += 2;
    if (re.test((product.brand || "").toLowerCase())) score += 2;
    if (re.test(product.colorText)) score += 1;
  }
  return score;
}

/**
 * Filters, sorts and pages the whole catalogue. Returns the page's product
 * IDs with the price shown on each card, plus the total before paging.
 */
function queryCatalogue(index, query, options) {
  const filters = buildFilters(query, options);
  const matches = matchCatalogue(index, filters).map(({ product, eligible }) => ({
    product,
    priceFrom: Math.min(...eligible.map((v) => v.price)),
    maxDiscount: Math.max(-1, ...eligible.map((v) => v.discount ?? -1)),
    score: filters.searchPatterns.length ? relevance(product, filters.searchPatterns) : 0,
  }));

  const sort = query.sort || (filters.searchTokens.length ? "relevance" : "newest");
  const byNewest = (a, b) =>
    new Date(b.product.publishedAt) - new Date(a.product.publishedAt) || a.product.name.localeCompare(b.product.name);
  const comparators = {
    newest: byNewest,
    oldest: (a, b) => -byNewest(a, b),
    price_asc: (a, b) => a.priceFrom - b.priceFrom || byNewest(a, b),
    price_desc: (a, b) => b.priceFrom - a.priceFrom || byNewest(a, b),
    name_asc: (a, b) => a.product.name.localeCompare(b.product.name),
    name_desc: (a, b) => b.product.name.localeCompare(a.product.name),
    discount_desc: (a, b) => b.maxDiscount - a.maxDiscount || byNewest(a, b),
    relevance: (a, b) => b.score - a.score || byNewest(a, b),
  };
  matches.sort(comparators[sort] || byNewest);

  const { page, limit } = query;
  const pageItems = matches.slice((page - 1) * limit, page * limit);
  return {
    filters,
    total: matches.length,
    page: pageItems.map((m) => ({ id: m.product.id, priceFrom: m.priceFrom })),
  };
}

// ---------------------------------------------------------------------------
// Search suggestions (typeahead)
// ---------------------------------------------------------------------------

/**
 * Typeahead for the search box. Products are the first `limit` the shop would
 * list for the same words, matched and ordered the same way, so "See all"
 * carries on where the dropdown stops. `total` is the shop's result count.
 *
 * Categories match when the last word starts a word of the category's name
 * and every other word starts a word of its name or path: "men shirts" finds
 * Men › Shirts but not Women › Shirts. `categories` is a flat list of
 * { slug, name, path: [ancestor names], productCount }.
 */
function suggestCatalogue(index, text, { limit = 6, categoryLimit = 4, categories = [], resolveCategories } = {}) {
  const tokens = searchTokens(text);
  if (!tokens.length) return { total: 0, products: [], categories: [] };

  const result = queryCatalogue(
    index,
    { search: tokens.join(" "), page: 1, limit },
    { resolveCategories: resolveCategories ?? (() => []) },
  );
  const byId = new Map(index.map((p) => [p.id, p]));
  const products = result.page.map(({ id, priceFrom }) => ({ product: byId.get(id), priceFrom }));

  const last = tokens[tokens.length - 1];
  const others = tokens.slice(0, -1);
  const matched = categories
    .filter((c) => {
      if (!(c.productCount > 0)) return false;
      const name = c.name.toLowerCase();
      const context = [...c.path, c.name].join(" ").toLowerCase();
      return startsWord(name, last) && others.every((t) => startsWord(context, t));
    })
    .sort(
      (a, b) =>
        Number(b.name.toLowerCase().startsWith(tokens.join(" "))) - Number(a.name.toLowerCase().startsWith(tokens.join(" "))) ||
        b.productCount - a.productCount ||
        a.path.length - b.path.length ||
        a.name.localeCompare(b.name),
    )
    .slice(0, categoryLimit);

  return { total: result.total, products, categories: matched };
}

// ---------------------------------------------------------------------------
// Facet counts
// ---------------------------------------------------------------------------

function countBy(matches, keysOf) {
  const counts = new Map();
  for (const m of matches) {
    for (const key of new Set(keysOf(m))) {
      if (key == null) continue;
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }
  return counts;
}

/**
 * Distinct style counts for every filter value, each computed with the other
 * filters applied. Only values present in the matching assortment appear.
 * `categoryAncestors(id)` returns a category's ID and all its ancestors' IDs.
 */
function catalogueFacets(
  index,
  query,
  { resolveCategories, categoryAncestors, now, colorFamilies, sizeSystems, attributeKeys = [] },
) {
  const filters = buildFilters(query, { resolveCategories, now });
  const without = (...skip) => matchCatalogue(index, filters, skip);
  const all = matchCatalogue(index, filters);

  const categoryCounts = countBy(without("category"), (m) => m.product.categoryIds.flatMap(categoryAncestors));

  const sizeMatches = without("size");
  const sizeCounts = countBy(sizeMatches, (m) =>
    m.eligible.filter((v) => v.size && v.sizeSystem).map((v) => sizeKey(v.sizeSystem, v.size)),
  );
  const sizeMeta = new Map();
  for (const m of sizeMatches) {
    for (const v of m.eligible) {
      if (v.size && v.sizeSystem) sizeMeta.set(sizeKey(v.sizeSystem, v.size), v);
    }
  }
  const sizeGroups = {};
  for (const [key, count] of sizeCounts) {
    const v = sizeMeta.get(key);
    (sizeGroups[v.sizeSystem] ||= []).push({ value: key, label: v.size, sort: v.sizeSort ?? 0, count });
  }
  const sizes = Object.entries(sizeGroups).map(([system, values]) => ({
    system,
    label: sizeSystems[system]?.label || system,
    group: sizeSystems[system]?.group || "size",
    values: values.sort((a, b) => a.sort - b.sort || a.label.localeCompare(b.label)).map(({ sort, ...rest }) => rest),
  }));

  const numbered = (matches, field) =>
    [...countBy(matches, (m) => m.eligible.map((v) => v[field]))]
      .sort((a, b) => a[0] - b[0])
      .map(([value, count]) => ({ value, count }));

  const colorCounts = countBy(without("color"), (m) =>
    m.eligible.flatMap((v) => [v.colorFamily, ...v.secondaryColorFamilies]),
  );

  const priceMatches = without("price");
  const prices = priceMatches.flatMap((m) => m.eligible.map((v) => v.price));
  const priceBuckets = PRICE_BUCKETS.map((b) => ({
    ...b,
    count: priceMatches.filter((m) =>
      m.eligible.some((v) => v.price >= b.min && (b.max === null || v.price < b.max)),
    ).length,
  })).filter((b) => b.count > 0);

  const discountMatches = without("discount");
  const discounts = DISCOUNT_THRESHOLDS.map((min) => ({
    min,
    count: discountMatches.filter((m) => m.eligible.some((v) => v.discount !== null && v.discount >= min)).length,
  })).filter((d) => d.count > 0);

  const tally = (name, keysOf) =>
    [...countBy(without(name), keysOf)]
      .sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0])))
      .map(([value, count]) => ({ value, count }));

  return {
    total: all.length,
    categories: Object.fromEntries(categoryCounts),
    sizes,
    waists: numbered(without("waist"), "waist"),
    inseams: numbered(without("inseam"), "inseam"),
    colors: colorFamilies
      .filter((f) => colorCounts.has(f.id))
      .map((f) => ({ ...f, count: colorCounts.get(f.id) })),
    price: {
      min: prices.length ? Math.min(...prices) : null,
      max: prices.length ? Math.max(...prices) : null,
      buckets: priceBuckets,
    },
    inStock: without("stock").filter((m) => m.eligible.some((v) => v.stock > 0)).length,
    discounts,
    brands: tally("brand", (m) => [m.product.brand]),
    fabrics: tally("fabric", (m) => [m.product.fabric]),
    patterns: tally("pattern", (m) => m.product.patterns),
    occasions: tally("occasion", (m) => m.product.occasions),
    // Only the attributes the requested categories filter on (bags: bagType,
    // bagSize, material, closure, strapType, laptopFit), and only with values.
    attributes: attributeKeys
      .map((key) => ({ key, values: tally(`attr:${key}`, (m) => attributeValues(m.product.attributes, key)) }))
      .filter((facet) => facet.values.length > 0),
  };
}

module.exports = {
  colorFamilyForShade,
  parseSize,
  sizeSortKey,
  parseVariantTitle,
  sizeKey,
  discountPercent,
  buildFilters,
  attributeValues,
  matchCatalogue,
  queryCatalogue,
  catalogueFacets,
  searchTokens,
  suggestCatalogue,
};

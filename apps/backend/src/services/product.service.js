const prisma = require("../lib/prisma");
const logger = require("../lib/logger");
const ApiError = require("../utils/ApiError");
const publicMediaUrl = require("../utils/publicMediaUrl");
const { toMoneyString } = require("../utils/money");
const { wrap, del, delPattern, versionOf, cacheKeys, hashQuery, CACHE_TTL } = require("../lib/cache");
const {
  COLOR_FAMILIES,
  SIZE_SYSTEMS,
  RETIRED_MESSAGE,
  CATEGORY_ALIASES,
  attributeFiltersForSlugs,
} = require("../config/catalogue.constants");
const {
  queryCatalogue,
  catalogueFacets,
  suggestCatalogue,
  colorFamilyForShade,
  parseSize,
  sizeSortKey,
  discountPercent,
} = require("../utils/catalogue");

const COLOR_BY_ID = new Map(COLOR_FAMILIES.map((f) => [f.id, f]));
const SHOP_PATH = "/shop";

// ---------------------------------------------------------------------------
// Serialisation
// ---------------------------------------------------------------------------

// Prisma returns Decimal objects for money columns. Convert to a fixed
// two-decimal string at the boundary using toMoneyString.
function serialiseVariant(v) {
  const price = Number(v.price);
  const compareAtPrice = v.compareAtPrice == null ? null : Number(v.compareAtPrice);
  return {
    ...v,
    price: toMoneyString(v.price),
    compareAtPrice: v.compareAtPrice ? toMoneyString(v.compareAtPrice) : null,
    discountPercent: discountPercent(price, compareAtPrice),
    inStock: v.stock > 0,
  };
}

// Colour swatches and size selector for the product page: every colourway
// with its photo, and each size system's labels in measurement order. Which
// size is buyable in which colour comes from the variants themselves.
function productOptions(variants, images) {
  const colors = [];
  const seenColors = new Set();
  for (const v of variants) {
    if (!v.colorName || seenColors.has(v.colorName)) continue;
    seenColors.add(v.colorName);
    const family = COLOR_BY_ID.get(v.colorFamily);
    const photo = images.find((img) => img.colorName === v.colorName);
    colors.push({
      name: v.colorName,
      family: v.colorFamily ?? null,
      familyLabel: family?.label ?? null,
      hex: family?.hex ?? null,
      image: photo?.url ?? null,
      inStock: variants.some((x) => x.colorName === v.colorName && x.inStock),
    });
  }

  const bySystem = new Map();
  for (const v of variants) {
    if (!v.size) continue;
    const system = v.sizeSystem || "UNSPECIFIED";
    const values = bySystem.get(system) ?? new Map();
    const existing = values.get(v.size);
    values.set(v.size, {
      label: v.size,
      sort: v.sizeSort ?? Number.MAX_SAFE_INTEGER,
      inStock: Boolean(existing?.inStock || v.inStock),
    });
    bySystem.set(system, values);
  }
  const sizes = [...bySystem].map(([system, values]) => ({
    system,
    label: SIZE_SYSTEMS[system]?.label ?? "Size",
    values: [...values.values()]
      .sort((a, b) => a.sort - b.sort || a.label.localeCompare(b.label))
      .map(({ sort, ...rest }) => rest),
  }));

  return { colors, sizes };
}

function serialiseProduct(p, { priceFrom, colorNames } = {}) {
  const variants = (p.variants ?? []).map(serialiseVariant);
  const images = (p.images ?? []).map((image) => ({
    ...image,
    url: publicMediaUrl(image.url),
  }));
  const { listings, ...rest } = p;

  // Cheapest active variant drives the "from ₹X" label on listing cards —
  // or, on a filtered list, the cheapest variant that matched the filters,
  // the same number the list was sorted by.
  const prices = variants.map((v) => Number(v.price));
  const from = priceFrom ?? (prices.length ? Math.min(...prices) : null);

  // On a colour-filtered list, show the matching colourway's photo.
  const matchingImage = colorNames?.length
    ? images.find((img) => img.colorName && colorNames.includes(img.colorName))
    : null;

  return {
    ...rest,
    image: matchingImage?.url ?? publicMediaUrl(p.image),
    images,
    variants,
    listedIn: (listings ?? []).map((l) => l.categoryId),
    options: productOptions(variants, images),
    priceFrom: from === null ? null : from.toFixed(2),
    inStock: variants.some((v) => v.inStock),
  };
}

// ---------------------------------------------------------------------------
// Category tree
// ---------------------------------------------------------------------------

// A category URL covers products filed directly there and throughout its subtree.
function categoryIdsForSlugs(roots, slugs) {
  const selected = new Set(slugs);
  const ids = [];
  function visit(node, parentSelected) {
    const included = parentSelected || selected.has(node.slug);
    if (included) ids.push(node.id);
    for (const child of node.children ?? []) visit(child, included);
  }
  for (const root of roots) visit(root, false);
  return ids;
}

// Every category row, active and retired.
async function fetchCategoryRows() {
  return prisma.category.findMany({
    orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
  });
}

// Only nodes connected to an active root through active parents are public.
function buildCategoryGraph(rows) {
  const active = rows.filter((c) => c.isActive);
  const childrenByParent = new Map();
  for (const c of active) {
    const siblings = childrenByParent.get(c.parentId ?? null) ?? [];
    siblings.push(c);
    childrenByParent.set(c.parentId ?? null, siblings);
  }
  const byId = new Map();
  function buildNode(c) {
    byId.set(c.id, c);
    return { ...c, children: (childrenByParent.get(c.id) ?? []).map(buildNode) };
  }
  const roots = (childrenByParent.get(null) ?? []).map(buildNode);

  const ancestors = (id) => {
    const chain = [];
    for (let node = byId.get(id); node; node = byId.get(node.parentId)) chain.push(node.id);
    return chain;
  };
  const resolve = (slugs) =>
    categoryIdsForSlugs(roots, slugs.flatMap((s) => CATEGORY_ALIASES[s] ?? [s]));

  const retired = rows.filter((c) => c.retiredAt);
  return { roots, ancestors, resolve, retired, node: (id) => byId.get(id) };
}

// Search reads a product's category names ("Women › Jeans & Bottomwear ›
// Trousers") and its department (the top category of where it is filed), so
// "women trousers" and "bottomwear" find it though its name says neither.
function withCategoryContext(index, graph) {
  for (const product of index) {
    const names = new Set();
    product.categoryIds.forEach((id, i) => {
      const chain = graph.ancestors(id); // the category first, its root last
      for (const ancestorId of chain) {
        const name = graph.node(ancestorId)?.name;
        if (name) names.add(name);
      }
      if (i === 0) product.department = graph.node(chain[chain.length - 1])?.slug ?? null;
    });
    product.categoryPath = [...names];
    product.department ??= null;
  }
  return index;
}

// ---------------------------------------------------------------------------
// Catalogue index
// ---------------------------------------------------------------------------

// The fields the shopping filters need, for every active style. A clothing
// store's catalogue (thousands of SKUs) filters in memory in milliseconds,
// and this keeps "same SKU" matching, facet counts and whole-list price
// sorting in one tested place (utils/catalogue.js). Results are cached.
async function loadCatalogueIndex() {
  const products = await prisma.product.findMany({
    where: { isActive: true },
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      brand: true,
      categoryId: true,
      isFeatured: true,
      image: true,
      fabric: true,
      patterns: true,
      occasions: true,
      attributes: true,
      publishedAt: true,
      createdAt: true,
      category: { select: { name: true } },
      listings: { select: { categoryId: true } },
      variants: {
        where: { isActive: true },
        select: {
          price: true,
          compareAtPrice: true,
          stock: true,
          size: true,
          sizeSystem: true,
          sizeSort: true,
          waist: true,
          inseam: true,
          colorName: true,
          colorFamily: true,
          secondaryColorFamilies: true,
        },
      },
    },
  });

  return products.map((p) => {
    const variants = p.variants.map((v) => {
      const price = Number(v.price);
      const compareAtPrice = v.compareAtPrice == null ? null : Number(v.compareAtPrice);
      return {
        ...v,
        price,
        compareAtPrice,
        discount: discountPercent(price, compareAtPrice),
        secondaryColorFamilies: v.secondaryColorFamilies ?? [],
      };
    });
    const colorText = variants
      .map((v) => `${v.colorName ?? ""} ${v.colorFamily ?? ""}`)
      .join(" ")
      .toLowerCase();
    const typeName = p.category?.name ?? "";
    return {
      id: p.id,
      name: p.name,
      slug: p.slug,
      description: p.description ?? "",
      brand: p.brand,
      isFeatured: p.isFeatured,
      image: p.image ?? null,
      fabric: p.fabric ? p.fabric.toLowerCase() : null,
      patterns: p.patterns ?? [],
      occasions: p.occasions ?? [],
      attributes: p.attributes ?? {},
      publishedAt: p.publishedAt ?? p.createdAt,
      categoryIds: [p.categoryId, ...(p.listings ?? []).map((l) => l.categoryId)].filter(Boolean),
      typeName,
      colorText,
      searchText: [p.name, p.description, p.brand, typeName, colorText, p.fabric, ...(p.patterns ?? [])]
        .filter(Boolean)
        .join(" ")
        .toLowerCase(),
      variants,
    };
  });
}

async function loadCatalogue() {
  const [index, rows] = await Promise.all([loadCatalogueIndex(), fetchCategoryRows()]);
  const graph = buildCategoryGraph(rows);
  return { index: withCategoryContext(index, graph), graph };
}

// Lists, filters, the menu and the search box all need the whole catalogue, so
// it is read once and shared by all of them for a minute. A change drops it at
// once, also one made on another server when they share a Redis: versionOf()
// tells whether anything changed since it was read.
const SNAPSHOT_MS = 60 * 1000;
let snapshot = null; // { version, loadedAt, value }
let loading = null; // { version, promise }: shared by requests at the same time

// Every active category with its ancestors' names and the distinct number of
// active styles in its subtree (the same count the menus show).
function flattenCategories(index, graph) {
  const counts = new Map();
  for (const product of index) {
    for (const id of new Set(product.categoryIds.flatMap(graph.ancestors))) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }
  const flat = [];
  (function walk(nodes, path) {
    for (const node of nodes) {
      flat.push({ slug: node.slug, name: node.name, path, productCount: counts.get(node.id) ?? 0 });
      walk(node.children, [...path, node.name]);
    }
  })(graph.roots, []);
  return flat;
}

function loadSnapshot(version) {
  if (loading?.version === version) return loading.promise;
  const load = { version };
  load.promise = loadCatalogue()
    .then(({ index, graph }) => {
      const value = { index, graph, categories: flattenCategories(index, graph) };
      // Not when something changed meanwhile and a newer load has begun.
      if (loading === load) snapshot = { version, loadedAt: Date.now(), value };
      return value;
    })
    .finally(() => {
      if (loading === load) loading = null;
    });
  loading = load;
  return load.promise;
}

/**
 * The catalogue, at most a minute old. With `orOlder`, an older one is used
 * while a new one loads: the search box must answer while people type.
 */
async function catalogue({ orOlder = false } = {}) {
  const version = await versionOf("products");
  if (snapshot?.version !== version) return loadSnapshot(version);
  if (Date.now() - snapshot.loadedAt <= SNAPSHOT_MS) return snapshot.value;
  if (!orOlder) return loadSnapshot(version);
  loadSnapshot(version).catch((err) =>
    logger.warn({ err: err.message }, "Refreshing the catalogue failed; the search box uses the previous one"),
  );
  return snapshot.value;
}

/** Reads the catalogue ahead of the first visitor, at server start. */
function warmCatalogue() {
  return catalogue().then(
    () => true,
    (err) => {
      logger.warn({ err: err.message }, "Reading the catalogue ahead failed; the first visitor will wait for it");
      return false;
    },
  );
}

function requestedCategorySlugs(query) {
  return String(query.categories || query.category || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}

// A listing that names a retired range explains why it is empty. An alias
// wins over a retired row with the same slug, as in getCategory(): the old
// "bags" root is retired, but /shop?category=bags opens Accessories → Bags.
function retiredNotice(graph, query) {
  const requested = requestedCategorySlugs(query).filter((slug) => !CATEGORY_ALIASES[slug]);
  const hit = graph.retired.find((c) => requested.includes(c.slug));
  return hit
    ? { type: "retired-category", slug: hit.slug, name: hit.name, message: RETIRED_MESSAGE, shopPath: SHOP_PATH }
    : null;
}

const LIST_INCLUDE = {
  images: { orderBy: { position: "asc" } },
  variants: {
    where: { isActive: true },
    orderBy: [{ colorName: "asc" }, { sizeSort: "asc" }, { price: "asc" }],
  },
  category: { select: { id: true, name: true, slug: true } },
  listings: { select: { categoryId: true } },
};

async function fetchListProductsFromDb(query) {
  const { page, limit } = query;
  const { index, graph } = await catalogue();
  const result = queryCatalogue(index, query, { resolveCategories: graph.resolve });
  const pageIds = result.page.map((m) => m.id);

  const [products, ratingAggregates] = pageIds.length
    ? await Promise.all([
        prisma.product.findMany({ where: { id: { in: pageIds } }, include: LIST_INCLUDE }),
        prisma.review.groupBy({
          by: ["productId"],
          where: { productId: { in: pageIds } },
          _avg: { rating: true },
          _count: { rating: true },
        }),
      ])
    : [[], []];
  const byId = new Map(products.map((p) => [p.id, p]));
  const ratingMap = new Map(
    (ratingAggregates ?? []).map((r) => [
      r.productId,
      { average: r._avg.rating ? Number(r._avg.rating.toFixed(2)) : null, count: r._count.rating },
    ]),
  );

  const { colorRequested, colorFamilies } = result.filters;
  const items = result.page
    .filter((m) => byId.has(m.id))
    .map((m) => {
      const product = byId.get(m.id);
      const colorNames = colorRequested
        ? product.variants
            .filter(
              (v) =>
                colorFamilies.includes(v.colorFamily) ||
                (v.secondaryColorFamilies ?? []).some((c) => colorFamilies.includes(c)),
            )
            .map((v) => v.colorName)
        : null;
      return {
        ...serialiseProduct(product, { priceFrom: m.priceFrom, colorNames }),
        rating: ratingMap.get(m.id) || { average: null, count: 0 },
      };
    });

  const total = result.total;
  return {
    items,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasNext: page * limit < total,
      hasPrev: page > 1,
    },
    notice: retiredNotice(graph, query),
    // How the search words were read: spelling fixes, words dropped to find
    // close matches, words to highlight. Null without a search.
    search: result.search,
  };
}

async function listProducts(query) {
  return wrap(cacheKeys.productList(query), CACHE_TTL.PRODUCT_LIST, () =>
    fetchListProductsFromDb(query),
  );
}

// Filter options and distinct style counts for the current selection,
// computed across all matching styles before pagination.
async function fetchFacetsFromDb(query) {
  const { index, graph } = await catalogue();
  const facets = catalogueFacets(index, query, {
    resolveCategories: graph.resolve,
    categoryAncestors: graph.ancestors,
    colorFamilies: COLOR_FAMILIES,
    sizeSystems: SIZE_SYSTEMS,
    attributeKeys: attributeFiltersForSlugs(
      [...requestedCategorySlugs(query), ...String(query.department || "").toLowerCase().split(",").filter(Boolean)],
      CATEGORY_ALIASES,
    ),
  });

  // Category facet as a tree, keeping only nodes with matching styles.
  const counts = facets.categories;
  function prune(node) {
    const count = counts[node.id] ?? 0;
    if (!count) return null;
    return {
      id: node.id,
      slug: node.slug,
      name: node.name,
      count,
      filters: node.filters ?? [],
      children: node.children.map(prune).filter(Boolean),
    };
  }
  return {
    ...facets,
    categories: graph.roots.map(prune).filter(Boolean),
    notice: retiredNotice(graph, query),
  };
}

async function listFacets(query) {
  // Under the product-list prefix so every catalogue change clears it too.
  return wrap(`cache:products:list:facets:${hashQuery(query)}`, CACHE_TTL.PRODUCT_LIST, () =>
    fetchFacetsFromDb(query),
  );
}

// ---------------------------------------------------------------------------
// Search suggestions (typeahead)
// ---------------------------------------------------------------------------

/**
 * Typeahead for the search box: up to `limit` products, in the order the shop
 * lists them for the same words, the categories whose names match, and the
 * shop's total. Each product carries only what a suggestion row shows.
 */
async function suggestProducts({ q, limit = 6 }) {
  const { index, graph, categories } = await catalogue({ orOlder: true });
  const result = suggestCatalogue(index, q, { limit, categories, resolveCategories: graph.resolve });
  return {
    query: q,
    total: result.total,
    products: result.products.map(({ product, priceFrom }) => ({
      id: product.id,
      name: product.name,
      slug: product.slug,
      image: publicMediaUrl(product.image),
      category: product.typeName || null,
      price: priceFrom.toFixed(2),
    })),
    categories: result.categories.map(({ slug, name, path, productCount }) => ({ slug, name, path, productCount })),
    search: result.search,
  };
}

// ---------------------------------------------------------------------------
// Product detail
// ---------------------------------------------------------------------------

const UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

async function fetchProductBySlugFromDb(slugOrId) {
  const where = UUID_RE.test(slugOrId) ? { id: slugOrId } : { slug: slugOrId };

  const [product, ratings] = await Promise.all([
    prisma.product.findUnique({
      where,
      include: {
        ...LIST_INCLUDE,
        reviews: {
          orderBy: { createdAt: "desc" },
          take: 10,
          select: {
            id: true,
            rating: true,
            title: true,
            comment: true,
            createdAt: true,
            updatedAt: true,
            user: { select: { fullName: true } },
          },
        },
      },
    }),
    prisma.review.aggregate({
      where: { product: where },
      _avg: { rating: true },
      _count: { rating: true },
    }),
  ]);

  // A retired style's old links say why it can't be bought. Anything else
  // inactive is simply missing: revealing "this exists but is disabled" tells
  // competitors what you have delisted.
  if (product && !product.isActive && product.retiredAt) {
    throw new ApiError(410, "This item is no longer sold.", {
      retired: true,
      shopPath: SHOP_PATH,
    });
  }
  if (!product || !product.isActive) {
    throw ApiError.notFound("Product not found");
  }

  return {
    ...serialiseProduct(product),
    rating: {
      average: ratings._avg.rating ? Number(ratings._avg.rating.toFixed(2)) : null,
      count: ratings._count.rating,
    },
  };
}

async function getProductBySlug(slugOrId) {
  const cacheKey = UUID_RE.test(slugOrId)
    ? cacheKeys.productById(slugOrId)
    : cacheKeys.productBySlug(slugOrId);
  return wrap(cacheKey, CACHE_TTL.PRODUCT_DETAIL, () => fetchProductBySlugFromDb(slugOrId));
}

// ---------------------------------------------------------------------------
// Categories
// ---------------------------------------------------------------------------

// Which product pictures a collection: in stock beats sold out, featured
// beats not, then the newest, with the id as a stable tie-break.
function isBetterCover(candidate, current) {
  if (!current) return true;
  const stocked = (p) => p.variants.some((v) => v.stock > 0);
  if (stocked(candidate) !== stocked(current)) return stocked(candidate);
  if (candidate.isFeatured !== current.isFeatured) return candidate.isFeatured;
  const age = new Date(candidate.publishedAt) - new Date(current.publishedAt);
  if (age !== 0) return age > 0;
  return candidate.id < current.id;
}

// The public menu: departments → categories → product types, each with its
// distinct active style count and a cover image from one of its products.
// Empty nodes are left out so menus only offer what can be bought.
async function fetchCategoriesFromDb() {
  const { index, graph } = await catalogue();
  const styles = new Map();
  const covers = new Map();
  for (const product of index) {
    for (const id of new Set(product.categoryIds.flatMap(graph.ancestors))) {
      const set = styles.get(id) ?? new Set();
      set.add(product.id);
      styles.set(id, set);
      if (product.image && isBetterCover(product, covers.get(id))) covers.set(id, product);
    }
  }
  function prune(node) {
    const productCount = styles.get(node.id)?.size ?? 0;
    if (!productCount) return null;
    return {
      ...node,
      productCount,
      image: covers.get(node.id)?.image ?? null,
      children: node.children.map(prune).filter(Boolean),
    };
  }
  return graph.roots.map(prune).filter(Boolean);
}

async function listCategories() {
  return wrap(cacheKeys.categoryTree(), CACHE_TTL.CATEGORY_TREE, () => fetchCategoriesFromDb());
}

/** One category by slug — or, for a retired range, why it has gone. */
async function getCategory(slug) {
  const key = slug.toLowerCase();
  if (CATEGORY_ALIASES[key]) {
    return { slug: key, status: "alias", categories: CATEGORY_ALIASES[key] };
  }
  const retired = await prisma.category.findUnique({ where: { slug: key } });
  if (retired?.retiredAt) {
    return { slug: retired.slug, name: retired.name, status: "retired", message: RETIRED_MESSAGE, shopPath: SHOP_PATH };
  }
  const find = (nodes) => {
    for (const node of nodes) {
      if (node.slug === key) return node;
      const hit = find(node.children);
      if (hit) return hit;
    }
    return null;
  };
  const node = find(await listCategories());
  if (!node) throw ApiError.notFound("Category not found");
  return { ...node, status: "active" };
}

// ---------------------------------------------------------------------------
// Admin: create
// ---------------------------------------------------------------------------

/**
 * Turns an admin/import variant into stored fields. Colour family and size
 * system are derived from the labels when not supplied; anything that can't
 * be derived confidently is flagged for merchant review.
 */
function variantData(v) {
  const sizeInfo = v.size
    ? parseSize(v.size, v.sizeSystem)
    : { size: null, sizeSystem: null, waist: null, inseam: null };
  const colorFamily = v.colorFamily ?? colorFamilyForShade(v.colorName).family;
  const waist = v.waist ?? sizeInfo.waist;
  const inseam = v.inseam ?? sizeInfo.inseam;
  const { size, sizeSystem } = sizeInfo;
  return {
    sku: v.sku,
    title: v.title || [v.colorName, size].filter(Boolean).join(" / ") || v.sku,
    price: v.price,
    compareAtPrice: v.compareAtPrice || null,
    stock: v.stock ?? 0,
    size,
    sizeSystem,
    sizeSort: sizeSortKey({ size, sizeSystem, waist, inseam }),
    waist,
    inseam,
    colorName: v.colorName ?? null,
    colorFamily,
    secondaryColorFamilies: v.secondaryColorFamilies ?? [],
    needsReview: Boolean((v.colorName && !colorFamily) || (size && !sizeSystem)),
  };
}

async function createProduct(data) {
  const {
    name,
    slug,
    description,
    brand,
    isFeatured,
    isActive = true,
    categoryId,
    listedInCategoryIds = [],
    fabric,
    fibreComposition,
    patterns = [],
    occasions = [],
    attributes = {},
    careInstructions,
    sizeChart,
    variants = [],
    images = [],
  } = data;

  const product = await prisma.product.create({
    data: {
      name,
      slug,
      description,
      brand: brand || "Eco",
      isFeatured: isFeatured ?? false,
      isActive,
      publishedAt: isActive ? new Date() : null,
      fabric,
      fibreComposition,
      patterns,
      occasions,
      attributes,
      careInstructions,
      sizeChart,
      // Listing cards and bags show Product.image: use the first photo.
      image: (typeof images[0] === "string" ? images[0] : images[0]?.url) ?? null,
      ...(categoryId ? { categoryId } : {}),
      listings: {
        create: listedInCategoryIds
          .filter((id) => id !== categoryId)
          .map((id) => ({ categoryId: id })),
      },
      variants: { create: variants.map(variantData) },
      images: {
        create: images.map((img, idx) => ({
          url: typeof img === "string" ? img : img.url,
          alt: typeof img === "string" ? name : img.alt || name,
          colorName: typeof img === "object" ? (img.colorName ?? null) : null,
          position: typeof img === "object" && img.position !== undefined ? img.position : idx,
        })),
      },
    },
    include: LIST_INCLUDE,
  });

  await clearProductCaches(product);

  return serialiseProduct(product);
}

/**
 * Call after the catalogue changed: drops the catalogue, every list and facet
 * result and the menu. The deletions never fail; a Redis that is away gets
 * them later (lib/cache).
 */
async function clearCatalogueCaches() {
  await Promise.all([delPattern(cacheKeys.allProductListsPattern()), del(cacheKeys.categoryTree())]);
}

/** Drops the pages of these products: they show the stock, the price and the photos. */
async function clearProductPages(products) {
  await Promise.all(
    products.flatMap(({ id, slug }) => [del(cacheKeys.productById(id)), del(cacheKeys.productBySlug(slug))]),
  );
}

/** Call after a product was written. Wait for it, so the next page that is opened shows the change. */
async function clearProductCaches(product) {
  await Promise.all([clearCatalogueCaches(), clearProductPages([product])]);
}

module.exports = {
  listProducts,
  listFacets,
  suggestProducts,
  warmCatalogue,
  getProductBySlug,
  listCategories,
  getCategory,
  createProduct,
  clearCatalogueCaches,
  clearProductPages,
  clearProductCaches,
  // shared with import scripts and tests
  variantData,
  buildCategoryGraph,
};

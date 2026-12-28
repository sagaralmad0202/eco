const prisma = require("../../lib/prisma");
const adminReads = require("../../lib/adminReads");
const logger = require("../../lib/logger");
const ApiError = require("../../utils/ApiError");
const publicMediaUrl = require("../../utils/publicMediaUrl");
const { clearCatalogueCaches } = require("../product.service");

/**
 * Every category with its product counts, as a flat list in menu order.
 * `shown` is what a shopper gets: a category under a hidden one is hidden too.
 */
async function listCategories() {
  const [rows, products] = await Promise.all([
    prisma.category.findMany({
      where: { retiredAt: null },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true, slug: true, parentId: true, isActive: true },
    }),
    adminReads.product.findMany({
      orderBy: { createdAt: "desc" },
      select: { id: true, isActive: true, image: true, categoryId: true, listings: { select: { categoryId: true } } },
    }),
  ]);
  const byId = new Map(rows.map((r) => [r.id, r]));
  const chainOf = (id) => {
    const chain = [];
    for (let row = byId.get(id); row && !chain.includes(row.id); row = byId.get(row.parentId)) chain.push(row.id);
    return chain;
  };
  const totals = new Map();
  for (const p of products) {
    const filed = [p.categoryId, ...p.listings.map((l) => l.categoryId)].filter(Boolean);
    for (const id of new Set(filed.flatMap(chainOf))) {
      const t = totals.get(id) ?? { products: 0, active: 0, image: null };
      t.products += 1;
      if (p.isActive) t.active += 1;
      // Categories have no photo of their own: the newest product on sale stands for them.
      if (p.isActive) t.image ??= publicMediaUrl(p.image ?? null);
      totals.set(id, t);
    }
  }

  const children = new Map();
  for (const row of rows) {
    const parent = byId.has(row.parentId) ? row.parentId : null;
    children.set(parent, [...(children.get(parent) ?? []), row]);
  }
  const items = [];
  const visit = (parent, depth, shownAbove) => {
    for (const row of children.get(parent) ?? []) {
      const shown = shownAbove && row.isActive;
      items.push({ ...row, depth, shown, ...(totals.get(row.id) ?? { products: 0, active: 0, image: null }) });
      visit(row.id, depth + 1, shown);
    }
  };
  visit(null, 0, true);
  return { items };
}

const MAX_LEVELS = 3;
const slugOf = (name) =>
  name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** A new category goes last among its neighbours. Its address is made from its name and its department's. */
async function createCategory(adminId, { name, parentId, isActive }) {
  const rows = await prisma.category.findMany({
    select: { id: true, name: true, slug: true, parentId: true, sortOrder: true, sizeSystems: true, filters: true, retiredAt: true },
  });
  const chain = [];
  for (let row = rows.find((r) => r.id === parentId); row && !chain.includes(row); ) {
    chain.push(row);
    const above = row.parentId;
    row = rows.find((r) => r.id === above);
  }
  const [parent] = chain;
  if (parentId && (!parent || parent.retiredAt)) throw ApiError.badRequest("Choose another parent category");
  if (chain.length >= MAX_LEVELS) throw ApiError.badRequest(`The menu has ${MAX_LEVELS} levels at most`);
  const siblings = rows.filter((r) => r.parentId === (parentId ?? null) && !r.retiredAt);
  if (siblings.some((r) => r.name.toLowerCase() === name.toLowerCase())) {
    throw ApiError.conflict(`There is already a category called ${name} here`);
  }

  const own = slugOf(name);
  if (!own) throw ApiError.badRequest("Use at least one letter or number from A to Z in the name");
  const base = parent ? `${chain.at(-1).slug}-${own}` : own;
  const taken = new Set(rows.map((r) => r.slug));
  let slug = base;
  for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;

  const saved = await prisma.category.create({
    data: {
      name,
      slug,
      parentId: parentId ?? null,
      isActive,
      sortOrder: Math.max(0, ...siblings.map((r) => r.sortOrder + 1)),
      sizeSystems: parent?.sizeSystems ?? [],
      filters: parent?.filters ?? [],
    },
    select: { id: true, name: true, slug: true, isActive: true },
  });
  await clearCatalogueCaches();
  logger.info({ audit: "category.create", adminId, after: saved }, "Admin added a category");
  return saved;
}

/** Only an empty category can go, so no product loses its place in the shop. */
async function deleteCategory(adminId, id) {
  const current = await prisma.category.findUnique({ where: { id }, select: { id: true, name: true, slug: true, retiredAt: true } });
  if (!current) throw ApiError.notFound("Category not found");
  if (current.retiredAt) throw ApiError.conflict("This range was retired. Its old links still need it");
  const { count } = await prisma.category.deleteMany({
    where: { id, products: { none: {} }, listings: { none: {} }, children: { none: {} } },
  });
  if (!count) {
    throw ApiError.conflict("This category still has products or categories in it. Move those first, or hide it instead.");
  }
  await clearCatalogueCaches();
  logger.info({ audit: "category.delete", adminId, before: current }, "Admin deleted a category");
}

/** The address (slug) never changes: links, filters and the app depend on it. */
async function updateCategory(adminId, id, changes) {
  const current = await prisma.category.findUnique({ where: { id } });
  if (!current) throw ApiError.notFound("Category not found");
  if (current.retiredAt) throw ApiError.conflict("This range was retired and cannot be changed");
  const saved = await prisma.category.update({
    where: { id },
    data: changes,
    select: { id: true, name: true, slug: true, isActive: true },
  });
  await clearCatalogueCaches();
  logger.info(
    { audit: "category.update", adminId, categoryId: id, before: { name: current.name, isActive: current.isActive }, after: changes },
    "Admin changed a category",
  );
  return saved;
}

module.exports = { listCategories, createCategory, updateCategory, deleteCategory };

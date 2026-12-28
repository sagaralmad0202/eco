const prisma = require("../../lib/prisma");
const adminReads = require("../../lib/adminReads");
const logger = require("../../lib/logger");
const ApiError = require("../../utils/ApiError");
const pagination = require("../../utils/pagination");
const publicMediaUrl = require("../../utils/publicMediaUrl");
const { toMoneyString } = require("../../utils/money");
const { CHECKOUT_TRANSACTION_OPTIONS } = require("../../lib/transactionOptions");
const { variantData, clearProductCaches } = require("../product.service");

const LOW_STOCK = 5;

const include = {
  category: { select: { id: true, name: true, slug: true } },
  images: { orderBy: [{ position: "asc" }, { id: "asc" }] },
  // Unlike the shop, an admin also sees sizes that are switched off.
  variants: { orderBy: [{ colorName: "asc" }, { sizeSort: "asc" }, { sku: "asc" }] },
};

// The list shows one photo and totals, so it does not load the rest.
const listInclude = {
  category: include.category,
  images: { ...include.images, take: 1 },
  variants: { ...include.variants, select: { id: true, sku: true, price: true, stock: true, isActive: true } },
};

const SORTS = {
  newest: [{ createdAt: "desc" }, { id: "asc" }],
  updated: [{ updatedAt: "desc" }, { id: "asc" }],
  name_asc: [{ name: "asc" }, { id: "asc" }],
  name_desc: [{ name: "desc" }, { id: "asc" }],
};

const STOCK_WHERE = {
  out: { variants: { none: { isActive: true, stock: { gt: 0 } } } },
  // Still on sale, but at least one size is out or nearly out.
  low: {
    AND: [
      { variants: { some: { isActive: true, stock: { gt: 0 } } } },
      { variants: { some: { isActive: true, stock: { lte: LOW_STOCK } } } },
    ],
  },
};

function serialise(product) {
  const active = product.variants.filter((v) => v.isActive);
  const prices = active.map((v) => Number(v.price));
  const stock = active.reduce((n, v) => n + v.stock, 0);
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    description: product.description,
    brand: product.brand,
    fabric: product.fabric,
    fibreComposition: product.fibreComposition,
    careInstructions: product.careInstructions,
    category: product.category,
    isActive: product.isActive,
    isFeatured: product.isFeatured,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
    image: publicMediaUrl(product.image ?? product.images[0]?.url ?? null),
    images: product.images.map((i) => ({
      id: i.id,
      url: publicMediaUrl(i.url),
      alt: i.alt,
      colorName: i.colorName,
    })),
    variants: product.variants.map((v) => ({
      id: v.id,
      sku: v.sku,
      title: v.title,
      size: v.size,
      sizeSystem: v.sizeSystem,
      colorName: v.colorName,
      colorFamily: v.colorFamily,
      price: toMoneyString(v.price),
      compareAtPrice: v.compareAtPrice ? toMoneyString(v.compareAtPrice) : null,
      stock: v.stock,
      isActive: v.isActive,
    })),
    stock,
    stockStatus:
      stock === 0 ? "out" : active.some((v) => v.stock <= LOW_STOCK) ? "low" : "in",
    priceFrom: prices.length ? toMoneyString(Math.min(...prices)) : null,
    priceTo: prices.length ? toMoneyString(Math.max(...prices)) : null,
  };
}

/** A category and everything below it. */
async function categoryIds(slug) {
  const rows = await prisma.category.findMany({ select: { id: true, slug: true, parentId: true } });
  const root = rows.find((r) => r.slug === slug);
  if (!root) return [];
  const ids = [root.id];
  for (let i = 0; i < ids.length; i++) {
    for (const row of rows) {
      if (row.parentId === ids[i] && !ids.includes(row.id)) ids.push(row.id);
    }
  }
  return ids;
}

async function listProducts({ page, limit, sort, q, category, status, stock }) {
  const contains = q ? { contains: q, mode: "insensitive" } : null;
  const ids = category ? await categoryIds(category) : null;
  const AND = [];
  if (contains) {
    AND.push({
      OR: [{ name: contains }, { brand: contains }, { variants: { some: { sku: contains } } }],
    });
  }
  if (ids) {
    AND.push({
      OR: [{ categoryId: { in: ids } }, { listings: { some: { categoryId: { in: ids } } } }],
    });
  }
  if (status) AND.push({ isActive: status === "active" });
  if (stock) AND.push(STOCK_WHERE[stock]);
  const where = { AND };

  const [total, products] = await Promise.all([
    prisma.product.count({ where }),
    adminReads.product.findMany({
      where,
      orderBy: SORTS[sort],
      skip: (page - 1) * limit,
      take: limit,
      include: listInclude,
    }),
  ]);
  return { items: products.map(serialise), pagination: pagination(page, limit, total) };
}

async function getProduct(id) {
  const product = await adminReads.product.findUnique({ where: { id }, include });
  if (!product) throw ApiError.notFound("Product not found");
  return serialise(product);
}

const plain = (value) => (value == null ? null : typeof value === "object" ? Number(value) : value);

/** True when a stored row does not hold these values yet. Prices are stored as Decimal and sent as text or numbers. */
const differs = (row, values) =>
  Object.entries(values).some(([field, value]) => {
    if (Array.isArray(value)) return value.join() !== (row[field] ?? []).join();
    if (/price/i.test(field)) return Number(value ?? 0) !== Number(row[field] ?? 0);
    return plain(value) !== plain(row[field]);
  });

/**
 * Saves the edit form. Sizes and photos are sent as the full list:
 * - a size without an id is added, one that was left out is switched off
 *   (never deleted: past orders and bags still point to it);
 * - a photo that was left out is removed from the product.
 */
async function updateProduct(adminId, id, { variants, images, ...fields }) {
  await prisma.$transaction(async (tx) => {
    const current = await tx.product.findUnique({ where: { id }, include });
    if (!current) throw ApiError.notFound("Product not found");

    const variantsById = new Map(current.variants.map((v) => [v.id, v]));
    const imagesById = new Map(current.images.map((i) => [i.id, i]));
    if (
      variants.some((v) => v.id && !variantsById.has(v.id)) ||
      images.some((i) => i.id && !imagesById.has(i.id))
    ) {
      throw ApiError.badRequest("A size or photo does not belong to this product");
    }

    for (const { id: variantId, previousStock, isActive, ...v } of variants) {
      const data = { ...variantData(v), isActive };
      if (!variantId) {
        await tx.productVariant.create({ data: { ...data, productId: id } });
        continue;
      }
      const old = variantsById.get(variantId);
      const { stock, ...rest } = data;
      // Every write is a trip to a database far away: skip the sizes nobody touched.
      if (!differs(old, { ...data, title: old.title, secondaryColorFamilies: old.secondaryColorFamilies }) && stock === previousStock) {
        continue;
      }
      // Orders change stock all the time. Write it only when the admin changed
      // it, and only if nobody bought one since the form was opened.
      const stockChanged = stock !== previousStock;
      const result = await tx.productVariant.updateMany({
        where: { id: variantId, ...(stockChanged && { stock: previousStock }) },
        data: {
          ...rest,
          title: v.colorName === (old.colorName ?? undefined) && v.size === (old.size ?? undefined) ? old.title : rest.title,
          secondaryColorFamilies: old.secondaryColorFamilies,
          ...(stockChanged && { stock }),
        },
      });
      if (result.count !== 1) {
        throw ApiError.conflict(`The stock of ${old.sku} changed while you were editing. Reload the product and try again.`);
      }
    }
    const keptVariants = variants.map((v) => v.id).filter(Boolean);
    await tx.productVariant.updateMany({
      where: { productId: id, id: { in: [...variantsById.keys()].filter((v) => !keptVariants.includes(v)) } },
      data: { isActive: false },
    });

    const keptImages = images.map((i) => i.id).filter(Boolean);
    await tx.productImage.deleteMany({
      where: { productId: id, id: { in: [...imagesById.keys()].filter((i) => !keptImages.includes(i)) } },
    });
    for (const [position, image] of images.entries()) {
      const colorName = image.colorName ?? null;
      if (image.id) {
        if (!differs(imagesById.get(image.id), { position, colorName })) continue;
        await tx.productImage.update({ where: { id: image.id }, data: { position, colorName } });
      } else {
        await tx.productImage.create({
          data: { productId: id, url: image.url, alt: fields.name, position, colorName },
        });
      }
    }

    // The main photo follows the first slot, but only once the photos change:
    // a product may have its own main photo that is not in the list.
    const order = images.map((i) => i.id ?? "new").join();
    const photosChanged = order !== current.images.map((i) => i.id).join();
    const first = images[0];
    await tx.product.update({
      where: { id },
      data: {
        ...fields,
        ...(fields.isActive && !current.publishedAt && { publishedAt: new Date() }),
        ...(photosChanged && {
          image: first ? (first.id ? imagesById.get(first.id).url : first.url) : null,
        }),
      },
    });
  }, CHECKOUT_TRANSACTION_OPTIONS);

  const saved = await getProduct(id);
  await clearProductCaches(saved);
  logger.info({ audit: "product.update", adminId, productId: id }, "Admin edited a product");
  return saved;
}

async function setActive(adminId, id, isActive) {
  const current = await prisma.product.findUnique({ where: { id }, select: { publishedAt: true } });
  if (!current) throw ApiError.notFound("Product not found");
  await prisma.product.update({
    where: { id },
    data: { isActive, ...(isActive && !current.publishedAt && { publishedAt: new Date() }) },
  });
  const saved = await getProduct(id);
  await clearProductCaches(saved);
  logger.info({ audit: "product.active", adminId, productId: id, after: isActive }, "Admin showed or hid a product");
  return saved;
}

/** Only a product nobody ever ordered can go: reports and cancelled orders still need the others. */
async function deleteProduct(adminId, id) {
  const product = await prisma.product.findUnique({ where: { id }, select: { id: true, name: true, slug: true } });
  if (!product) throw ApiError.notFound("Product not found");
  const { count } = await prisma.product.deleteMany({
    where: { id, variants: { none: { orderItems: { some: {} } } } },
  });
  if (!count) throw ApiError.conflict("This product is part of an order, so it cannot be deleted. Hide it instead.");
  await clearProductCaches(product);
  logger.info({ audit: "product.delete", adminId, before: product }, "Admin deleted a product");
}

module.exports = { listProducts, getProduct, updateProduct, setActive, deleteProduct, categoryIds };

const prisma = require("../../lib/prisma");
const adminReads = require("../../lib/adminReads");
const logger = require("../../lib/logger");
const ApiError = require("../../utils/ApiError");
const pagination = require("../../utils/pagination");
const publicMediaUrl = require("../../utils/publicMediaUrl");
const { toMoneyString } = require("../../utils/money");
const { clearProductCaches } = require("../product.service");

const LOW_STOCK = 5;
// Only sizes a shopper can see: the rest cannot run out for anybody.
const ON_SALE = { isActive: true, product: { isActive: true } };
const LEVELS = {
  out: { stock: { lte: 0 } },
  low: { stock: { gt: 0, lte: LOW_STOCK } },
  ok: { stock: { gt: LOW_STOCK } },
};

const select = {
  id: true,
  sku: true,
  size: true,
  colorName: true,
  title: true,
  price: true,
  stock: true,
  updatedAt: true,
  product: {
    select: {
      id: true,
      name: true,
      slug: true,
      image: true,
      images: { orderBy: { position: "asc" }, select: { url: true, colorName: true } },
    },
  },
};

const SORTS = {
  stock_asc: [{ stock: "asc" }, { sku: "asc" }],
  stock_desc: [{ stock: "desc" }, { sku: "asc" }],
  name_asc: [{ product: { name: "asc" } }, { sku: "asc" }],
};

function serialise({ product, ...variant }) {
  const photo = product.images.find((i) => i.colorName && i.colorName === variant.colorName);
  return {
    ...variant,
    price: toMoneyString(variant.price),
    level: variant.stock <= 0 ? "out" : variant.stock <= LOW_STOCK ? "low" : "ok",
    product: { id: product.id, name: product.name },
    image: publicMediaUrl(photo?.url ?? product.image ?? product.images[0]?.url ?? null),
  };
}

async function listStock({ page, limit, sort, q, level }) {
  const contains = q ? { contains: q, mode: "insensitive" } : null;
  const base = {
    AND: [ON_SALE, ...(contains ? [{ OR: [{ sku: contains }, { product: { name: contains } }] }] : [])],
  };
  const where = level ? { AND: [base, LEVELS[level]] } : base;
  const countOf = (name) => prisma.productVariant.count({ where: { AND: [base, LEVELS[name]] } });
  const [total, variants, out, low, ok] = await Promise.all([
    prisma.productVariant.count({ where }),
    adminReads.productVariant.findMany({ where, orderBy: SORTS[sort], skip: (page - 1) * limit, take: limit, select }),
    countOf("out"),
    countOf("low"),
    countOf("ok"),
  ]);
  return { items: variants.map(serialise), counts: { out, low, ok }, pagination: pagination(page, limit, total) };
}

/** Saved only if nobody bought one since the admin saw the number. */
async function setStock(adminId, id, { stock, previousStock }) {
  const result = await prisma.productVariant.updateMany({ where: { id, stock: previousStock }, data: { stock } });
  const variant = await adminReads.productVariant.findUnique({ where: { id }, select });
  if (!variant) throw ApiError.notFound("Size not found");
  if (result.count !== 1) {
    throw ApiError.conflict(`The stock of ${variant.sku} has just changed to ${variant.stock}. Check it and try again.`);
  }
  await clearProductCaches(variant.product);
  logger.info({ audit: "stock.update", adminId, variantId: id, before: previousStock, after: stock }, "Admin changed stock");
  return serialise(variant);
}

module.exports = { LOW_STOCK, listStock, setStock };

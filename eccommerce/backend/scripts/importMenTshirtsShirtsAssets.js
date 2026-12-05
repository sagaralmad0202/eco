#!/usr/bin/env node

// Upload the supplied men's T-shirts and shirts images to Neon Object Storage,
// then create the category, product, image and size-colour variant records.
//
//   node scripts/importMenTshirtsShirtsAssets.js          preview only
//   node scripts/importMenTshirtsShirtsAssets.js --apply   upload + import
//   node scripts/importMenTshirtsShirtsAssets.js --apply --products-only
//                                                           import records only

const fs = require("node:fs");
const path = require("node:path");
require("dotenv").config();

const prisma = require("../src/lib/prisma");
const { taxonomyRows } = require("../src/config/catalogue.constants");
const { colorFamilyForShade, sizeSortKey } = require("../src/utils/catalogue");
const { uploadObject, objectExists, getPublicUrl } = require("../src/lib/storage");
const env = require("../src/config/env");

const SOURCE_DIR = path.resolve(__dirname, "../public/products/T-shirts & Shirts Complete Lineup");
const CATEGORY_SLUGS = new Set([
  "men",
  "men-t-shirts-shirts",
  "men-t-shirts",
  "men-polos",
  "men-casual-shirts",
  "men-formal-shirts",
]);

const STYLES = [
  {
    slug: "cotton-crew-neck-t-shirt",
    productSlug: "mens-cotton-crew-neck-t-shirt",
    name: "Men's Cotton Crew-Neck T-Shirt",
    categorySlug: "men-t-shirts",
    sourcePrefix: "Cotton Crew-Neck T-Shirt",
    primaryImageView: 2,
    colors: ["Ivory", "Charcoal", "Navy", "Olive"],
    skuPrefix: "ECO-MEN-CTEE",
    price: 549,
    compareAtPrice: 1299,
    attributes: { neckline: "crew" },
  },
  {
    slug: "cotton-v-neck-t-shirt",
    productSlug: "mens-cotton-v-neck-t-shirt",
    name: "Men's Cotton V-Neck T-Shirt",
    categorySlug: "men-t-shirts",
    sourcePrefix: "Cotton V-Neck T-Shirt",
    colors: ["Charcoal", "Ivory", "Navy", "Olive"],
    skuPrefix: "ECO-MEN-VTEE",
    price: 549,
    compareAtPrice: 1299,
    attributes: { neckline: "v-neck" },
  },
  {
    slug: "cotton-pique-polo",
    productSlug: "mens-cotton-pique-polo",
    name: "Men's Cotton Piqué Polo",
    categorySlug: "men-polos",
    sourcePrefix: "Cotton Piqué Polo",
    colors: ["Navy", "Bottle Green", "Wine", "Charcoal"],
    skuPrefix: "ECO-MEN-POLO",
    price: 799,
    compareAtPrice: 1499,
    attributes: { neckline: "polo" },
  },
  {
    slug: "cotton-oxford-casual-shirt",
    productSlug: "mens-cotton-oxford-casual-shirt",
    name: "Men's Cotton Oxford Casual Shirt",
    categorySlug: "men-casual-shirts",
    sourcePrefix: "Cotton Oxford Casual Shirt",
    colors: ["Sky Blue", "Olive", "Sand", "Navy"],
    skuPrefix: "ECO-MEN-OXCS",
    price: 1099,
    compareAtPrice: 2499,
    attributes: {},
  },
  {
    slug: "cotton-poplin-formal-shirt",
    productSlug: "mens-cotton-poplin-formal-shirt",
    name: "Men's Cotton Poplin Formal Shirt",
    categorySlug: "men-formal-shirts",
    sourcePrefix: "Cotton Poplin Formal Shirt",
    colors: ["White", "Sky Blue", "Midnight Navy", "Charcoal"],
    skuPrefix: "ECO-MEN-PFMS",
    price: 1299,
    compareAtPrice: 2699,
    attributes: {},
  },
];

const SIZES = ["S", "M", "L", "XL", "2XL"];
const DEFAULT_STOCK = 10;
const COLOR_CODES = {
  Ivory: "IVR",
  Charcoal: "CHR",
  Navy: "NVY",
  Olive: "OLV",
  "Bottle Green": "BGN",
  Wine: "WIN",
  "Sky Blue": "SKY",
  Sand: "SND",
  "Midnight Navy": "MNV",
  White: "WHT",
};

function normalize(value) {
  return String(value)
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\blvory\b/g, "ivory")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function slugify(value) {
  return normalize(value).replace(/\s+/g, "-");
}

function collectAssets() {
  if (!fs.existsSync(SOURCE_DIR)) {
    throw new Error(`Image folder not found: ${SOURCE_DIR}`);
  }

  const files = fs.readdirSync(SOURCE_DIR, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(png|jpe?g|webp)$/i.test(entry.name))
    .map((entry) => entry.name);
  const byNormalizedName = new Map(files.map((name) => [normalize(path.parse(name).name), name]));
  const assets = [];
  const missing = [];
  const matched = new Set();

  for (const style of STYLES) {
    for (const color of style.colors) {
      for (let view = 1; view <= 4; view += 1) {
        const sourceBase = `${style.sourcePrefix} ${color} ${view}`;
        const sourceName = byNormalizedName.get(normalize(sourceBase));
        if (!sourceName) {
          missing.push(`${style.sourcePrefix} / ${color} / image ${view}`);
          continue;
        }
        matched.add(sourceName);
        const ext = path.extname(sourceName).toLowerCase();
        const key = `products/men-t-shirts-shirts-complete-lineup/${style.slug}/${slugify(color)}-${view}${ext}`;
        assets.push({
          styleSlug: style.slug,
          color,
          view,
          sourcePath: path.join(SOURCE_DIR, sourceName),
          key,
          url: getPublicUrl(key),
          contentType: ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg",
        });
      }
    }
  }

  const unmatched = files.filter((name) => !matched.has(name));
  return { assets, missing, unmatched };
}

async function ensureCategories() {
  const rows = taxonomyRows().filter((row) => CATEGORY_SLUGS.has(row.slug));
  return prisma.$transaction(async (tx) => {
    const ids = new Map();
    for (const row of rows) {
      const parentId = row.parentSlug ? ids.get(row.parentSlug) : null;
      const data = {
        name: row.name,
        parentId,
        isActive: row.isActive,
        sortOrder: row.sortOrder,
        sizeSystems: row.sizeSystems,
        filters: row.filters,
      };
      const category = await tx.category.upsert({
        where: { slug: row.slug },
        create: { slug: row.slug, ...data },
        update: data,
        select: { id: true },
      });
      ids.set(row.slug, category.id);
    }
    return ids;
  }, { maxWait: 20000, timeout: 30000 });
}

function buildVariantRows(productId, style) {
  return style.colors.flatMap((color) => {
    const mapped = colorFamilyForShade(color);
    const colorCode = COLOR_CODES[color];
    if (!colorCode) throw new Error(`No SKU colour code configured for ${color}`);
    return SIZES.map((size) => ({
      productId,
      sku: `${style.skuPrefix}-${colorCode}-${size}`,
      title: `${color} / ${size}`,
      price: style.price,
      compareAtPrice: style.compareAtPrice,
      stock: DEFAULT_STOCK,
      size,
      sizeSystem: "ALPHA",
      sizeSort: sizeSortKey({ size, sizeSystem: "ALPHA" }),
      colorName: color,
      colorFamily: mapped.family,
      needsReview: !mapped.confident,
    }));
  });
}

async function importProducts(assets, categoryIds) {
  const publishedAt = new Date();
  let insertedVariants = 0;
  let linkedImages = 0;

  await prisma.$transaction(async (tx) => {
    for (const style of STYLES) {
      const categoryId = categoryIds.get(style.categorySlug);
      if (!categoryId) throw new Error(`Category not found: ${style.categorySlug}`);

      const styleAssets = assets.filter((asset) => asset.styleSlug === style.slug);
      const primaryImageView = style.primaryImageView ?? 1;
      const hero =
        styleAssets.find((asset) => asset.color === style.colors[0] && asset.view === primaryImageView) ??
        styleAssets.find((asset) => asset.view === primaryImageView) ??
        styleAssets[0];
      const existing = await tx.product.findUnique({
        where: { slug: style.productSlug },
        select: { id: true, image: true, publishedAt: true },
      });
      const productData = {
        name: style.name,
        description: `${style.name}. Available in ${style.colors.join(", ")}.`,
        brand: "Eco",
        categoryId,
        fabric: "cotton",
        attributes: style.attributes,
        image: hero?.url ?? existing?.image ?? null,
        isActive: true,
        publishedAt: existing?.publishedAt ?? publishedAt,
      };
      const product = existing
        ? await tx.product.update({ where: { id: existing.id }, data: productData })
        : await tx.product.create({
            data: { slug: style.productSlug, ...productData },
            select: { id: true },
          });

      for (const asset of styleAssets) {
        const viewOrder = [primaryImageView, 1, 2, 3, 4].filter(
          (view, index, views) => views.indexOf(view) === index,
        );
        const position = style.colors.indexOf(asset.color) * 4 + viewOrder.indexOf(asset.view);
        const imageData = {
          url: asset.url,
          alt: `${style.name} — ${asset.color}`,
          position,
          colorName: asset.color,
        };
        const existingImage = await tx.productImage.findFirst({
          where: { productId: product.id, url: asset.url },
          select: { id: true },
        });
        if (existingImage) {
          await tx.productImage.update({ where: { id: existingImage.id }, data: imageData });
        } else {
          await tx.productImage.create({ data: { productId: product.id, ...imageData } });
        }
        linkedImages += 1;
      }

      const variants = buildVariantRows(product.id, style);
      const result = await tx.productVariant.createMany({ data: variants, skipDuplicates: true });
      insertedVariants += result.count;
    }
  }, { maxWait: 20000, timeout: 120000 });

  return { insertedVariants, linkedImages };
}

async function clearCatalogueCaches(log) {
  try {
    const { delPattern, cacheKeys } = require("../src/lib/cache");
    const results = await Promise.all([
      delPattern(cacheKeys.allProductListsPattern()),
      delPattern(cacheKeys.productWildcard()),
      delPattern(cacheKeys.categoryWildcard()),
    ]);
    if (results.every(Boolean)) {
      log("Catalogue caches cleared.");
      return;
    }
  } catch {
    // Cache invalidation is best-effort; the entries have bounded TTLs.
  }
  log("Redis unavailable; catalogue caches will refresh when their TTLs expire.");
}

async function importAssets({ apply = false, productsOnly = false, log = console.log } = {}) {
  const { assets, missing, unmatched } = collectAssets();
  log(`${apply ? "Applying" : "Preview"}: ${STYLES.length} products, ${STYLES.length * 20} variants, ${assets.length} image(s).`);
  log("Category: Men → T-shirts & Shirts Complete Lineup");
  log("Product types: men-t-shirts, men-polos, men-casual-shirts, men-formal-shirts");
  for (const style of STYLES) {
    log(`  ${style.name}: ${style.colors.length} colours × ${SIZES.length} sizes; ₹${style.price} / ₹${style.compareAtPrice}; stock ${DEFAULT_STOCK}`);
  }
  if (missing.length) {
    log(`Missing expected images (${missing.length}):`);
    for (const item of missing) log(`  - ${item}`);
  }
  if (unmatched.length) {
    log(`Unmatched files (${unmatched.length}):`);
    for (const item of unmatched) log(`  - ${item}`);
  }

  if (!apply) {
    if (!productsOnly) {
      for (const asset of assets) log(`  ${path.basename(asset.sourcePath)} → ${asset.key}`);
    }
    log("Nothing was uploaded or written. Re-run with --apply to make these changes.");
    return { uploaded: 0, reused: 0, missing: missing.length, unmatched: unmatched.length };
  }

  if (!productsOnly && (!env.STORAGE_ACCESS_KEY || !env.STORAGE_SECRET_KEY)) {
    throw new Error("Missing Neon Object Storage credentials in backend .env");
  }

  let uploaded = 0;
  let reused = 0;
  if (!productsOnly) {
    for (const asset of assets) {
      if (await objectExists(asset.key)) {
        reused += 1;
        continue;
      }
      await uploadObject({
        key: asset.key,
        body: fs.readFileSync(asset.sourcePath),
        contentType: asset.contentType,
        isPublic: true,
      });
      uploaded += 1;
      log(`Uploaded ${asset.key}`);
    }
  }

  const categoryIds = await ensureCategories();
  const { insertedVariants, linkedImages } = await importProducts(assets, categoryIds);
  await clearCatalogueCaches(log);
  log(`Complete: ${STYLES.length} products active, ${insertedVariants} new variants, ${linkedImages} image links.`);
  log(`Storage: ${uploaded} uploaded, ${reused} reused; ${missing.length} source image(s) missing.`);
  return { uploaded, reused, insertedVariants, linkedImages, missing: missing.length, unmatched: unmatched.length };
}

if (require.main === module) {
  importAssets({
    apply: process.argv.includes("--apply"),
    productsOnly: process.argv.includes("--products-only"),
  })
    .catch((error) => {
      console.error("Men T-shirts & Shirts import failed:", error.code || error.message);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
      await require("../src/lib/redis").closeRedis();
    });
}

module.exports = { importAssets, collectAssets, normalize, STYLES, SIZES, DEFAULT_STOCK, buildVariantRows };

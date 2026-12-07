#!/usr/bin/env node

// Create Women → Jeans & Bottomwear products, variants, and
// image links, and optionally upload local images from
// backend/public/products/women-tops-shirts/women - jeans & bottomwear/ to Neon Object Storage.
//
//   node scripts/seedWomenJeansBottomwear.js                         preview only
//   node scripts/seedWomenJeansBottomwear.js --apply                 upload + import
//   node scripts/seedWomenJeansBottomwear.js --apply --products-only import records only

const fs = require("node:fs");
const path = require("node:path");
require("dotenv").config();

const prisma = require("../src/lib/prisma");
const { taxonomyRows } = require("../src/config/catalogue.constants");
const { colorFamilyForShade, sizeSortKey } = require("../src/utils/catalogue");
const { uploadObject, objectExists, getPublicUrl } = require("../src/lib/storage");
const env = require("../src/config/env");

const MEDIA_DIR = path.resolve(
  __dirname,
  "../public/products/women-tops-shirts/women - jeans & bottomwear",
);
const CATEGORY_SLUGS = new Set([
  "women",
  "women-jeans-bottomwear",
  "women-jeans",
  "women-trousers",
  "women-leggings",
  "women-jeggings",
  "women-shorts",
  "women-skirts",
  "women-palazzos",
  "women-culottes",
]);

const STYLES = [
  {
    key: "straight-jeans",
    productSlug: "womens-high-rise-straight-leg-jeans",
    name: "Women's High-Rise Straight-Leg Jeans",
    categorySlug: "women-jeans",
    description:
      "High-rise straight-leg denim jeans in sturdy organic cotton with minimal stretch, classic five-pocket styling, and a clean full-length hem.",
    fabric: "denim",
    fibreComposition: "99% cotton, 1% elastane",
    patterns: ["solid"],
    occasions: ["everyday"],
    attributes: {
      rise: "high",
      legShape: "straight",
      stretch: "low-stretch",
      wash: "dark",
      length: "full",
    },
    sizeSystem: "WAIST",
    sizes: ["26", "28", "30", "32", "34"],
    colors: ["Indigo", "Black", "Light Blue", "Ecru"],
    skuPrefix: "ECO-WJB-STRJ",
    price: 1499,
    compareAtPrice: 2799,
  },
  {
    key: "slim-jeans",
    productSlug: "womens-mid-rise-slim-fit-jeans",
    name: "Women's Mid-Rise Slim-Fit Jeans",
    categorySlug: "women-jeans",
    description:
      "Mid-rise slim-fit jeans crafted from comfort-stretch washed denim with a clean tapered ankle and classic five-pocket construction.",
    fabric: "denim",
    fibreComposition: "98% cotton, 2% elastane",
    patterns: ["solid"],
    occasions: ["everyday", "party"],
    attributes: {
      rise: "mid",
      legShape: "slim",
      stretch: "stretch",
      wash: "charcoal",
      length: "ankle",
    },
    sizeSystem: "WAIST",
    sizes: ["26", "28", "30", "32", "34"],
    colors: ["Charcoal", "Midnight Navy", "Indigo", "Black"],
    skuPrefix: "ECO-WJB-SLMJ",
    price: 1399,
    compareAtPrice: 2499,
  },
  {
    key: "pleated-trousers",
    productSlug: "womens-high-waisted-pleated-wide-leg-trousers",
    name: "Women's High-Waisted Pleated Wide-Leg Trousers",
    categorySlug: "women-trousers",
    description:
      "Tailored high-waisted wide-leg trousers featuring crisp double front pleats, side slant pockets, back welt pocket, and a fluid full-length drape.",
    fabric: "blend",
    fibreComposition: "72% polyester, 23% viscose, 5% elastane",
    patterns: ["solid"],
    occasions: ["work", "everyday"],
    attributes: {
      rise: "high",
      legShape: "wide-leg",
      stretch: "low-stretch",
      length: "full",
    },
    sizeSystem: "ALPHA",
    sizes: ["XS", "S", "M", "L", "XL"],
    colors: ["Sand", "Black", "Olive", "Navy"],
    skuPrefix: "ECO-WJB-PLTR",
    price: 1599,
    compareAtPrice: 2999,
  },
  {
    key: "chino-trousers",
    productSlug: "womens-tailored-ankle-chino-trousers",
    name: "Women's Tailored Ankle-Length Chino Trousers",
    categorySlug: "women-trousers",
    description:
      "Cleanly tailored mid-rise chino trousers in breathable stretch cotton twill with a tapered ankle-length silhouette and buttoned back welt pockets.",
    fabric: "cotton",
    fibreComposition: "97% cotton, 3% elastane",
    patterns: ["solid"],
    occasions: ["work", "everyday"],
    attributes: {
      rise: "mid",
      legShape: "tapered",
      stretch: "stretch",
      length: "ankle",
    },
    sizeSystem: "ALPHA",
    sizes: ["XS", "S", "M", "L", "XL"],
    colors: ["Olive", "Navy", "Beige", "Black"],
    skuPrefix: "ECO-WJB-CHTR",
    price: 1299,
    compareAtPrice: 2299,
  },
  {
    key: "cotton-leggings",
    productSlug: "womens-high-rise-cotton-stretch-leggings",
    name: "Women's High-Rise Cotton-Stretch Leggings",
    categorySlug: "women-leggings",
    description:
      "Soft high-rise ankle-length leggings in breathable cotton-elastane jersey with a smooth wide elastic waistband for everyday comfort.",
    fabric: "cotton",
    fibreComposition: "95% cotton, 5% elastane",
    patterns: ["solid"],
    occasions: ["everyday", "lounge"],
    attributes: {
      rise: "high",
      legShape: "skinny",
      stretch: "stretch",
      length: "ankle",
    },
    sizeSystem: "ALPHA",
    sizes: ["XS", "S", "M", "L", "XL"],
    colors: ["Black", "Charcoal", "Navy", "Olive"],
    skuPrefix: "ECO-WJB-LEGG",
    price: 699,
    compareAtPrice: 1299,
  },
  {
    key: "denim-jeggings",
    productSlug: "womens-high-rise-stretch-denim-jeggings",
    name: "Women's High-Rise Stretch Denim Jeggings",
    categorySlug: "women-jeggings",
    description:
      "Pull-on high-rise stretch denim jeggings with a clean elasticated waistband, faux front fly, functional back pockets, and a sleek skinny fit.",
    fabric: "denim",
    fibreComposition: "78% cotton, 20% polyester, 2% elastane",
    patterns: ["solid"],
    occasions: ["everyday"],
    attributes: {
      rise: "high",
      legShape: "skinny",
      stretch: "high-stretch",
      wash: "indigo",
      length: "ankle",
    },
    sizeSystem: "ALPHA",
    sizes: ["XS", "S", "M", "L", "XL"],
    colors: ["Indigo", "Black", "Charcoal", "Light Blue"],
    skuPrefix: "ECO-WJB-JEGG",
    price: 999,
    compareAtPrice: 1899,
  },
  {
    key: "tailored-shorts",
    productSlug: "womens-high-rise-tailored-cotton-shorts",
    name: "Women's High-Rise Tailored Cotton Shorts",
    categorySlug: "women-shorts",
    description:
      "Crisp high-rise tailored shorts in breathable cotton twill with subtle front pleats, side slant pockets, and a relaxed mid-thigh cut.",
    fabric: "cotton",
    fibreComposition: "98% cotton, 2% elastane",
    patterns: ["solid"],
    occasions: ["everyday"],
    attributes: {
      rise: "high",
      legShape: "relaxed",
      stretch: "low-stretch",
      length: "above-knee",
    },
    sizeSystem: "ALPHA",
    sizes: ["XS", "S", "M", "L", "XL"],
    colors: ["Sand", "Navy", "Olive", "Black"],
    skuPrefix: "ECO-WJB-SHRT",
    price: 899,
    compareAtPrice: 1699,
  },
  {
    key: "aline-midi-skirt",
    productSlug: "womens-high-waisted-a-line-midi-skirt",
    name: "Women's High-Waisted A-Line Midi Skirt",
    categorySlug: "women-skirts",
    description:
      "Fluid high-waisted A-line midi skirt in draped viscose crepe with a clean concealed side zip and soft movement below the knee.",
    fabric: "viscose-rayon",
    fibreComposition: "100% viscose rayon",
    patterns: ["solid"],
    occasions: ["work", "everyday", "party"],
    attributes: {
      rise: "high",
      legShape: "a-line",
      stretch: "non-stretch",
      length: "midi",
    },
    sizeSystem: "ALPHA",
    sizes: ["XS", "S", "M", "L", "XL"],
    colors: ["Black", "Olive", "Wine", "Sand"],
    skuPrefix: "ECO-WJB-SKRT",
    price: 1299,
    compareAtPrice: 2399,
  },
  {
    key: "cotton-palazzos",
    productSlug: "womens-relaxed-wide-leg-cotton-palazzos",
    name: "Women's Relaxed Wide-Leg Cotton Palazzos",
    categorySlug: "women-palazzos",
    description:
      "Breezy high-rise wide-leg palazzos crafted from airy woven cotton with a comfortable elasticated back waistband and deep side pockets.",
    fabric: "cotton",
    fibreComposition: "100% cotton",
    patterns: ["solid"],
    occasions: ["everyday", "festive"],
    attributes: {
      rise: "high",
      legShape: "wide-leg",
      stretch: "non-stretch",
      length: "full",
    },
    sizeSystem: "ALPHA",
    sizes: ["XS", "S", "M", "L", "XL"],
    colors: ["Ivory", "Black", "Mustard", "Teal"],
    skuPrefix: "ECO-WJB-PLZO",
    price: 1099,
    compareAtPrice: 1999,
  },
  {
    key: "linen-culottes",
    productSlug: "womens-high-rise-cropped-linen-culottes",
    name: "Women's High-Rise Cropped Linen-Blend Culottes",
    categorySlug: "women-culottes",
    description:
      "Relaxed high-rise cropped culottes in a breathable linen-viscose blend with a clean flat front, side pockets, and a mid-calf wide leg.",
    fabric: "linen",
    fibreComposition: "55% linen, 45% viscose",
    patterns: ["solid"],
    occasions: ["everyday", "work"],
    attributes: {
      rise: "high",
      legShape: "wide-leg",
      stretch: "non-stretch",
      length: "cropped",
    },
    sizeSystem: "ALPHA",
    sizes: ["XS", "S", "M", "L", "XL"],
    colors: ["Beige", "Black", "Olive", "Navy"],
    skuPrefix: "ECO-WJB-CLTE",
    price: 1199,
    compareAtPrice: 2199,
  },
];

const DEFAULT_STOCK = 10;
const COLOR_CODES = {
  Indigo: "IND",
  Black: "BLK",
  "Light Blue": "LBL",
  Ecru: "ECR",
  Charcoal: "CHR",
  "Midnight Navy": "MNV",
  Sand: "SND",
  Olive: "OLV",
  Navy: "NVY",
  Beige: "BGE",
  Wine: "WIN",
  Ivory: "IVR",
  Mustard: "MST",
  Teal: "TEL",
};

const COLOR_FILE_ALIASES = {
  "Light Blue": ["Sky Blue"],
};

function normalizeAssetName(value) {
  return String(value)
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function slugify(value) {
  return String(value)
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function collectLocalAssets() {
  if (!fs.existsSync(MEDIA_DIR)) return [];
  const files = fs
    .readdirSync(MEDIA_DIR, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(png|jpe?g|webp)$/i.test(entry.name))
    .map((entry) => entry.name);

  const assets = [];
  for (const style of STYLES) {
    const stylePrefix = normalizeAssetName(style.name);
    for (const color of style.colors) {
      const colorSlug = slugify(color);
      const aliases = [color, ...(COLOR_FILE_ALIASES[color] ?? [])].map(
        normalizeAssetName,
      );
      for (const [viewIndex, view] of ["front", "back", "side", "detail"].entries()) {
        const imageNumber = viewIndex + 1;
        const match = files.find((name) => {
          const normalizedName = normalizeAssetName(path.parse(name).name);
          if (!normalizedName.startsWith(stylePrefix)) return false;
          const suffix = normalizedName.slice(stylePrefix.length);
          if (style.key === "cotton-leggings" && color === "Charcoal" && suffix === "charcoa1l") {
            return imageNumber === 1;
          }
          return aliases.some((alias) => suffix === `${alias}${imageNumber}`);
        });
        if (!match) continue;
        const ext = path.extname(match).toLowerCase();
        const key = `products/women-jeans-bottomwear/${style.key}/${colorSlug}-${view}${ext}`;
        assets.push({
          styleKey: style.key,
          color,
          view,
          viewIndex,
          sourcePath: path.join(MEDIA_DIR, match),
          key,
          url:
            env.STORAGE_PUBLIC_URL || env.STORAGE_ENDPOINT
              ? getPublicUrl(key)
              : `/media/products/women-tops-shirts/women%20-%20jeans%20%26%20bottomwear/${encodeURIComponent(match)}`,
          contentType: ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : "image/jpeg",
        });
      }
    }
  }
  return assets;
}

async function ensureCategories() {
  const rows = taxonomyRows().filter((row) => CATEGORY_SLUGS.has(row.slug));
  return prisma.$transaction(
    async (tx) => {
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
    },
    { maxWait: 20000, timeout: 30000 },
  );
}

function buildVariantRows(productId, style) {
  return style.colors.flatMap((color) => {
    const mapped = colorFamilyForShade(color);
    const colorCode = COLOR_CODES[color];
    if (!colorCode) throw new Error(`No SKU colour code configured for ${color}`);
    return style.sizes.map((size) => {
      const waist = style.sizeSystem === "WAIST" ? Number(size) : null;
      return {
        productId,
        sku: `${style.skuPrefix}-${colorCode}-${size}`,
        title: `${color} / ${size}`,
        price: style.price,
        compareAtPrice: style.compareAtPrice,
        stock: DEFAULT_STOCK,
        size,
        sizeSystem: style.sizeSystem,
        sizeSort: sizeSortKey({ size, sizeSystem: style.sizeSystem, waist }),
        waist,
        colorName: color,
        colorFamily: mapped.family,
        needsReview: !mapped.confident,
      };
    });
  });
}

async function importProducts(assets, categoryIds) {
  const publishedAt = new Date();
  let insertedVariants = 0;
  let linkedImages = 0;

  await prisma.$transaction(
    async (tx) => {
      for (const style of STYLES) {
        const categoryId = categoryIds.get(style.categorySlug);
        if (!categoryId) throw new Error(`Category not found: ${style.categorySlug}`);

        const styleAssets = assets.filter((asset) => asset.styleKey === style.key);
        const hero =
          styleAssets.find((asset) => asset.color === style.colors[0] && asset.view === "front") ??
          styleAssets[0];

        const existing = await tx.product.findUnique({
          where: { slug: style.productSlug },
          select: { id: true, image: true, publishedAt: true },
        });

        const productData = {
          name: style.name,
          description: style.description,
          brand: "Eco",
          categoryId,
          fabric: style.fabric,
          fibreComposition: style.fibreComposition,
          patterns: style.patterns,
          occasions: style.occasions,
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
          const position = style.colors.indexOf(asset.color) * 4 + asset.viewIndex;
          const imageData = {
            url: asset.url,
            alt: `${style.name} — ${asset.color} (${asset.view})`,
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
    },
    { maxWait: 20000, timeout: 120000 },
  );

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
    // Cache invalidation is best-effort; entries have bounded TTLs.
  }
  log("Redis unavailable; catalogue caches will refresh when their TTLs expire.");
}

async function seedWomenJeansBottomwear({ apply = false, productsOnly = false, log = console.log } = {}) {
  const assets = collectLocalAssets();
  const totalVariants = STYLES.reduce(
    (sum, style) => sum + style.colors.length * style.sizes.length,
    0,
  );
  log(`${apply ? "Applying" : "Preview"}: ${STYLES.length} products, ${totalVariants} variants, ${assets.length} local image(s) found.`);
  log("Category: Women → Jeans & Bottomwear");
  for (const style of STYLES) {
    const imageCount = assets.filter((asset) => asset.styleKey === style.key).length;
    log(
      `  ${style.name}: ${style.colors.length} colours × ${style.sizes.length} ${style.sizeSystem} sizes; ₹${style.price} / ₹${style.compareAtPrice}; ${imageCount}/16 images`,
    );
  }

  if (!apply) {
    log("Nothing was uploaded or written. Re-run with --apply to import.");
    return { uploaded: 0, reused: 0, assetsFound: assets.length };
  }

  let uploaded = 0;
  let reused = 0;
  if (!productsOnly && assets.length > 0) {
    if (!env.STORAGE_ACCESS_KEY || !env.STORAGE_SECRET_KEY) {
      throw new Error("Missing Neon Object Storage credentials in backend .env (or pass --products-only)");
    }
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
    }
  }

  const categoryIds = await ensureCategories();
  const { insertedVariants, linkedImages } = await importProducts(assets, categoryIds);
  await clearCatalogueCaches(log);
  log(`Complete: ${STYLES.length} products active, ${insertedVariants} new variants, ${linkedImages} image links.`);
  return { uploaded, reused, insertedVariants, linkedImages };
}

if (require.main === module) {
  seedWomenJeansBottomwear({
    apply: process.argv.includes("--apply"),
    productsOnly: process.argv.includes("--products-only"),
  })
    .catch((error) => {
      console.error("Women Jeans & Bottomwear import failed:", error.code || error.message);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
      await require("../src/lib/redis").closeRedis();
    });
}

module.exports = { seedWomenJeansBottomwear, STYLES, buildVariantRows };

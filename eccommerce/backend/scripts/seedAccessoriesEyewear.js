#!/usr/bin/env node

// Accessories → Eyewear: adds Eyewear (Sunglasses, Blue-Light Glasses) under
// the Accessories department, then seeds 2 products, 8 One Size variants and
// 32 photos.
//
// Photos come from eco-mobile/assets/sunglasses (the folder name may carry a
// trailing space), named "<Product Name> <Colour> <1|2|3|4>.png"
// (1 front, 2 back, 3 side, 4 detail). They are uploaded to Cloudinary under
//   products/accessories-eyewear/<style-key>/<colour-slug>-<view>
// and their secure_url, public_id and asset_id are stored on products and
// product_images. The photos themselves are never committed to git.
//
//   node scripts/seedAccessoriesEyewear.js                    dry run: match files, write nothing
//   node scripts/seedAccessoriesEyewear.js --apply            upload to Cloudinary + seed the database
//   node scripts/seedAccessoriesEyewear.js --apply --products-only
//                                                              seed records from already-uploaded images
//
// Safe to re-run. Uploads use overwrite:false and are checked byte-for-byte
// (Cloudinary etag = MD5 of the file); an existing asset with different
// content is reported, never replaced. Categories are keyed by slug, products
// by slug, variants by SKU and gallery rows by Cloudinary public id.

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const cloudinary = require("cloudinary").v2;
const prisma = require("../src/lib/prisma");
const { taxonomyRows } = require("../src/config/catalogue.constants");
const { colorFamilyForShade, sizeSortKey } = require("../src/utils/catalogue");

const IMAGES_ROOT = path.resolve(__dirname, "../../eco-mobile/assets");
const MEDIA_FOLDER_NAME = "sunglasses";
const CLOUDINARY_FOLDER = "products/accessories-eyewear";
// Upload results, so a re-run skips files already verified on Cloudinary.
const STATE_FILE = path.resolve(__dirname, "data/accessories-eyewear-cloudinary.json");
const UPLOAD_TAG = "eco-accessories-eyewear";
const VIEWS = ["front", "back", "side", "detail"];
const MAX_ATTEMPTS = 4;

const CATEGORY_SLUGS = new Set([
  "accessories",
  "accessories-eyewear",
  "accessories-sunglasses",
  "accessories-blue-light-glasses",
]);

// Filter attributes (lensType, uvProtection, frameMaterial, frameShape) use
// lower-case values so they match case-insensitively; lens width, bridge width
// and temple length are shown on the product page. Descriptions only state
// what the photos show plus the lens specification; measurements are
// approximate.
const STYLES = [
  {
    key: "classic-sunglasses",
    productSlug: "classic-polarized-wayfarer-sunglasses",
    name: "Classic Polarized Wayfarer Sunglasses",
    categorySlug: "accessories-sunglasses",
    description:
      "Timeless wayfarer sunglasses with a bold acetate-style frame, decorative metal rivets at the front corners " +
      "and sturdy multi-barrel metal hinges. Polarized lenses cut glare from roads, water and glass, and UV400 " +
      "protection blocks UVA and UVB rays. Each frame has its own lens tint: dark grey on black, brown on beige, " +
      "green on green and grey on navy.",
    fabric: null,
    fibreComposition: "Acetate frame; polarized lenses with UV400 protection",
    careInstructions:
      "Clean the lenses with a microfibre cloth or lens spray; paper tissues can scratch them. Rinse off sand or " +
      "salt water with cool fresh water. Store in a case, lenses facing up, and never leave them on a hot dashboard.",
    patterns: ["solid"],
    occasions: ["everyday", "work"],
    attributes: {
      lensType: "polarized",
      uvProtection: "uv400",
      frameMaterial: "acetate",
      frameShape: "wayfarer",
      lensWidth: "52 mm",
      bridgeWidth: "20 mm",
      templeLength: "145 mm",
      hinges: "Metal multi-barrel",
    },
    colors: ["Black", "Beige", "Green", "Navy"],
    skuCode: "SUNG",
    price: 1299,
    compareAtPrice: 2499,
    stock: [26, 18, 14, 16],
  },
  {
    key: "blue-light-glasses",
    productSlug: "minimalist-blue-light-blocking-glasses",
    name: "Minimalist Blue-Light Blocking Glasses",
    categorySlug: "accessories-blue-light-glasses",
    description:
      "Clean, square glasses with an acetate-style frame, clear non-prescription lenses and gold-tone multi-barrel " +
      "hinges. The lenses filter part of the blue light from phone, laptop and TV screens and carry UV400 " +
      "protection, so they work at the desk and on the way there.",
    fabric: null,
    fibreComposition: "Acetate frame; clear blue-light-filter lenses (non-prescription) with UV400 protection",
    careInstructions:
      "Clean the lenses with a microfibre cloth or lens spray; paper tissues can scratch them. Fold and store in a " +
      "case when not in use, and keep away from high heat.",
    patterns: ["solid"],
    occasions: ["everyday", "work"],
    attributes: {
      lensType: "blue-light-filter",
      uvProtection: "uv400",
      frameMaterial: "acetate",
      frameShape: "square",
      lensWidth: "50 mm",
      bridgeWidth: "19 mm",
      templeLength: "145 mm",
      hinges: "Gold-tone multi-barrel",
    },
    colors: ["Black", "Brown", "Grey", "Beige"],
    skuCode: "BLUE",
    price: 999,
    compareAtPrice: 1899,
    stock: [28, 20, 15, 17],
  },
];

const COLOR_CODES = {
  Black: "BLK",
  Beige: "BGE",
  Green: "GRN",
  Navy: "NVY",
  Brown: "BRN",
  Grey: "GRY",
};

// Colour labels in the photo filenames that differ from the colourway name.
// Keys are normalised (lower case, single spaces).
const FILE_COLOUR_ALIASES = {
  "blue-light-glasses": { gray: "Grey" },
};

function slugify(value) {
  return String(value)
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function normalise(text) {
  return String(text)
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

function md5(buffer) {
  return crypto.createHash("md5").update(buffer).digest("hex");
}

/** The source folder, whether or not its name carries a trailing space. */
function resolveMediaDir() {
  if (!fs.existsSync(IMAGES_ROOT)) throw new Error(`Image root not found: ${IMAGES_ROOT}`);
  const match = fs
    .readdirSync(IMAGES_ROOT, { withFileTypes: true })
    .find((entry) => entry.isDirectory() && entry.name.trim() === MEDIA_FOLDER_NAME);
  if (!match) throw new Error(`No "${MEDIA_FOLDER_NAME}" folder in ${IMAGES_ROOT}`);
  return path.join(IMAGES_ROOT, match.name);
}

// ------------------------------------------------------------ file matching

/**
 * Maps every photo to a style, colourway and view. Returns
 * { mediaDir, files, assets, unmatched, missing, duplicates }.
 */
function collectLocalAssets() {
  const mediaDir = resolveMediaDir();
  const files = fs
    .readdirSync(mediaDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(png|jpe?g|webp)\s*$/i.test(entry.name))
    .map((entry) => entry.name);

  // Longest name first, so no style name can match as a prefix of another.
  const styles = [...STYLES].sort((a, b) => b.name.length - a.name.length);
  const bySlot = new Map();
  const unmatched = [];
  const duplicates = [];

  for (const file of files) {
    // "Classic Polarized Wayfarer Sunglasses Green 1 .png": drop any
    // "(style-key)" tag and the extension, then normalise spacing and case.
    const stem = normalise(
      file
        .replace(/\.[a-z]+\s*$/i, "")
        .replace(/\s*\([a-z0-9-]+\)\s*/gi, " "),
    );
    const style = styles.find((s) => stem.startsWith(`${normalise(s.name)} `));
    const rest = style ? stem.slice(normalise(style.name).length).trim() : "";
    const parts = rest.match(/^(.+?)\s*([1-4])$/);
    if (!style || !parts) {
      unmatched.push(file);
      continue;
    }

    const colourKey = normalise(parts[1]);
    const alias = FILE_COLOUR_ALIASES[style.key]?.[colourKey];
    const color = alias ?? style.colors.find((c) => normalise(c) === colourKey);
    if (!color) {
      unmatched.push(file);
      continue;
    }

    const viewIndex = Number(parts[2]) - 1;
    const view = VIEWS[viewIndex];
    const slot = `${style.key}|${color}|${view}`;
    if (bySlot.has(slot)) {
      duplicates.push(`${file} (same slot as ${bySlot.get(slot).file})`);
      continue;
    }
    const colorSlug = slugify(color);
    bySlot.set(slot, {
      file,
      sourcePath: path.join(mediaDir, file),
      styleKey: style.key,
      color,
      colorSlug,
      colorIndex: style.colors.indexOf(color),
      view,
      viewIndex,
      folder: `${CLOUDINARY_FOLDER}/${style.key}`,
      publicId: `${CLOUDINARY_FOLDER}/${style.key}/${colorSlug}-${view}`,
    });
  }

  const missing = [];
  for (const style of STYLES) {
    for (const color of style.colors) {
      for (const view of VIEWS) {
        if (!bySlot.has(`${style.key}|${color}|${view}`)) missing.push(`${style.name} — ${color} ${view}`);
      }
    }
  }

  const assets = [...bySlot.values()].sort(
    (a, b) =>
      STYLES.findIndex((s) => s.key === a.styleKey) - STYLES.findIndex((s) => s.key === b.styleKey) ||
      a.colorIndex - b.colorIndex ||
      a.viewIndex - b.viewIndex,
  );
  return { mediaDir, files, assets, unmatched, missing, duplicates };
}

// --------------------------------------------------------------- cloudinary

function configureCloudinary() {
  const hasUrl = Boolean(process.env.CLOUDINARY_URL);
  const hasParts = ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"].every(
    (name) => process.env[name],
  );
  if (!hasUrl && !hasParts) {
    throw new Error(
      "Cloudinary credentials are not set. Add CLOUDINARY_URL, or CLOUDINARY_CLOUD_NAME, " +
        "CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET, to backend/.env.",
    );
  }
  if (!hasUrl) {
    cloudinary.config({
      cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
      api_key: process.env.CLOUDINARY_API_KEY,
      api_secret: process.env.CLOUDINARY_API_SECRET,
    });
  }
  cloudinary.config({ secure: true });
  return cloudinary.config().cloud_name;
}

async function cloudinaryFolderMode() {
  try {
    const config = await cloudinary.api.config({ settings: true });
    return config?.settings?.folder_mode || "fixed";
  } catch {
    return "fixed";
  }
}

function uploadBuffer(buffer, options) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(options, (error, result) =>
      error ? reject(error) : resolve(result),
    );
    stream.end(buffer);
  });
}

/** Error text without anything that could carry a credential. */
function errorMessage(error) {
  const text = error?.error?.message || error?.message || String(error);
  return text.replace(/(api_secret|api_key|signature)=[^&\s]+/gi, "$1=[redacted]");
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function withRetry(task) {
  let lastError;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      return await task();
    } catch (error) {
      lastError = error;
      if (error.permanent || attempt === MAX_ATTEMPTS) break;
      await sleep(2000 * 3 ** (attempt - 1));
    }
  }
  throw lastError;
}

async function mapLimit(items, limit, worker) {
  let next = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next++];
      await worker(item);
    }
  });
  await Promise.all(runners);
}

function readState() {
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
  } catch {
    return { assets: {} };
  }
}

function writeState(state) {
  fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
  fs.writeFileSync(STATE_FILE, `${JSON.stringify(state, null, 2)}\n`);
}

/**
 * Uploads every asset not already verified, then checks the stored copy is the
 * exact file (etag = MD5) and that its URL serves an image.
 */
async function uploadAssets(assets, { log, concurrency = 3 }) {
  const cloudName = configureCloudinary();
  const folderMode = await cloudinaryFolderMode();
  const state = readState();
  let uploaded = 0;
  let reused = 0;
  const failed = [];

  log(`Cloudinary: cloud "${cloudName}", ${folderMode} folders, ${concurrency} uploads at a time.`);

  await mapLimit(assets, concurrency, async (asset) => {
    const buffer = fs.readFileSync(asset.sourcePath);
    asset.md5 = md5(buffer);
    asset.bytes = buffer.length;

    const known = state.assets[asset.publicId];
    if (known?.status === "verified" && known.md5 === asset.md5) {
      Object.assign(asset, { secureUrl: known.secureUrl, assetId: known.assetId });
      reused += 1;
      return;
    }

    try {
      const result = await withRetry(async () => {
        const options = {
          public_id: asset.publicId,
          resource_type: "image",
          overwrite: false,
          unique_filename: false,
          use_filename: false,
          tags: [UPLOAD_TAG],
          context: { source_md5: asset.md5 },
          timeout: 300000,
        };
        if (folderMode === "dynamic") {
          options.asset_folder = asset.folder;
          options.use_asset_folder_as_public_id_prefix = false;
        }
        const res = await uploadBuffer(buffer, options);
        if (res.etag !== asset.md5) {
          // overwrite:false handed back a different, pre-existing asset. Leave it alone.
          throw Object.assign(
            new Error(`existing Cloudinary asset ${asset.publicId} has different content (etag ${res.etag})`),
            { permanent: true },
          );
        }
        const head = await fetch(res.secure_url, { method: "HEAD", signal: AbortSignal.timeout(60000) });
        if (head.status !== 200) throw new Error(`delivery check returned ${head.status}`);
        if (!String(head.headers.get("content-type")).startsWith("image/")) {
          throw new Error(`delivery is not an image (${head.headers.get("content-type")})`);
        }
        return res;
      });

      Object.assign(asset, { secureUrl: result.secure_url, assetId: result.asset_id });
      state.assets[asset.publicId] = {
        status: "verified",
        file: asset.file,
        md5: asset.md5,
        bytes: asset.bytes,
        secureUrl: result.secure_url,
        publicId: result.public_id,
        assetId: result.asset_id,
        version: result.version,
        width: result.width,
        height: result.height,
        format: result.format,
        at: new Date().toISOString(),
      };
      writeState(state);
      uploaded += 1;
      if ((uploaded + reused) % 8 === 0) log(`  ${uploaded + reused}/${assets.length} ready`);
    } catch (error) {
      failed.push(`${asset.file}: ${errorMessage(error)}`);
    }
  });

  return { uploaded, reused, failed };
}

/** For --products-only: take URLs and ids from the state file of an earlier upload. */
function assetsFromState(assets) {
  const state = readState();
  const missing = [];
  for (const asset of assets) {
    const known = state.assets[asset.publicId];
    if (known?.status === "verified") {
      Object.assign(asset, { secureUrl: known.secureUrl, assetId: known.assetId });
    } else {
      missing.push(asset.file);
    }
  }
  if (missing.length) {
    throw new Error(`${missing.length} image(s) have not been uploaded yet; run with --apply first.`);
  }
}

// ----------------------------------------------------------------- database

/** Upserts Accessories → Eyewear → Sunglasses and Blue-Light Glasses, all active. */
async function ensureCategories() {
  const rows = taxonomyRows().filter((row) => CATEGORY_SLUGS.has(row.slug));
  if (rows.length !== CATEGORY_SLUGS.size) {
    throw new Error("Accessories → Eyewear is missing from DEPARTMENTS in catalogue.constants.js");
  }
  return prisma.$transaction(
    async (tx) => {
      const ids = new Map();
      for (const row of rows) {
        const parentId = row.parentSlug ? ids.get(row.parentSlug) : null;
        const data = {
          name: row.name,
          parentId,
          isActive: row.isActive,
          retiredAt: null,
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
  return style.colors.map((color, colorIndex) => {
    const mapped = colorFamilyForShade(color);
    if (!mapped.confident) {
      throw new Error(`Colour "${color}" has no confident colour family; add it to SHADE_TO_FAMILY.`);
    }
    const colorCode = COLOR_CODES[color];
    if (!colorCode) throw new Error(`No SKU colour code configured for ${color}`);
    return {
      productId,
      sku: `ECO-ACC-${style.skuCode}-${colorCode}-OS`,
      title: `${color} / One Size`,
      price: style.price,
      compareAtPrice: style.compareAtPrice,
      stock: style.stock[colorIndex],
      size: "One Size",
      sizeSystem: "ONE_SIZE",
      sizeSort: sizeSortKey({ size: "One Size", sizeSystem: "ONE_SIZE" }),
      colorName: color,
      colorFamily: mapped.family,
      needsReview: false,
    };
  });
}

/** One transaction per product keeps each one short on a serverless database. */
async function importProduct(style, assets, categoryId, publishedAt) {
  const styleAssets = assets.filter((asset) => asset.styleKey === style.key);
  const hero = styleAssets.find((asset) => asset.colorIndex === 0 && asset.view === "front");
  if (!hero) throw new Error(`No front photo for ${style.name} in ${style.colors[0]}`);

  return prisma.$transaction(
    async (tx) => {
      const existing = await tx.product.findUnique({
        where: { slug: style.productSlug },
        select: { id: true, publishedAt: true },
      });

      const productData = {
        name: style.name,
        description: style.description,
        brand: "Eco",
        categoryId,
        fabric: style.fabric,
        fibreComposition: style.fibreComposition,
        careInstructions: style.careInstructions,
        patterns: style.patterns,
        occasions: style.occasions,
        attributes: style.attributes,
        image: hero.secureUrl,
        cloudinaryPublicId: hero.publicId,
        cloudinaryAssetId: hero.assetId,
        isActive: true,
        retiredAt: null,
        publishedAt: existing?.publishedAt ?? publishedAt,
      };

      const product = existing
        ? await tx.product.update({ where: { id: existing.id }, data: productData, select: { id: true } })
        : await tx.product.create({ data: { slug: style.productSlug, ...productData }, select: { id: true } });

      let imagesCreated = 0;
      let imagesUpdated = 0;
      for (const asset of styleAssets) {
        const imageData = {
          url: asset.secureUrl,
          cloudinaryPublicId: asset.publicId,
          cloudinaryAssetId: asset.assetId,
          alt: `${style.name} in ${asset.color}, ${asset.view} view`,
          position: asset.colorIndex * VIEWS.length + asset.viewIndex,
          colorName: asset.color,
        };
        const existingImage = await tx.productImage.findFirst({
          where: { productId: product.id, cloudinaryPublicId: asset.publicId },
          select: { id: true },
        });
        if (existingImage) {
          await tx.productImage.update({ where: { id: existingImage.id }, data: imageData });
          imagesUpdated += 1;
        } else {
          await tx.productImage.create({ data: { productId: product.id, ...imageData } });
          imagesCreated += 1;
        }
      }

      const variants = buildVariantRows(product.id, style);
      const created = await tx.productVariant.createMany({ data: variants, skipDuplicates: true });
      // Existing SKUs keep their stock; only the catalogue facts are refreshed.
      for (const variant of variants) {
        await tx.productVariant.updateMany({
          where: { sku: variant.sku, productId: product.id },
          data: {
            title: variant.title,
            price: variant.price,
            compareAtPrice: variant.compareAtPrice,
            size: variant.size,
            sizeSystem: variant.sizeSystem,
            sizeSort: variant.sizeSort,
            colorName: variant.colorName,
            colorFamily: variant.colorFamily,
            needsReview: false,
          },
        });
      }

      return {
        created: !existing,
        variantsCreated: created.count,
        imagesCreated,
        imagesUpdated,
      };
    },
    { maxWait: 20000, timeout: 60000 },
  );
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
      log("Catalogue caches cleared (products:list, product, categories).");
      return;
    }
  } catch {
    // Cache invalidation is best-effort; entries have bounded TTLs.
  }
  log("Redis unavailable from here; catalogue caches will refresh when their TTLs expire.");
}

// --------------------------------------------------------------------- main

async function seedAccessoriesEyewear({ apply = false, productsOnly = false, log = console.log } = {}) {
  const { mediaDir, files, assets, unmatched, missing, duplicates } = collectLocalAssets();
  const expected = STYLES.reduce((sum, style) => sum + style.colors.length * VIEWS.length, 0);
  const totalVariants = STYLES.reduce((sum, style) => sum + style.colors.length, 0);

  log(`${apply ? "Applying" : "Dry run"}: Accessories → Eyewear, ${STYLES.length} products, ${totalVariants} One Size variants.`);
  log(`Images: ${files.length} file(s) in "${path.relative(process.cwd(), mediaDir)}", ${assets.length}/${expected} matched.`);
  for (const style of STYLES) {
    const count = assets.filter((asset) => asset.styleKey === style.key).length;
    log(
      `  ${style.name} → ${style.categorySlug}: ${style.colors.join(", ")}; ` +
        `₹${style.price} (MRP ₹${style.compareAtPrice}); stock ${style.stock.join("/")}; ${count}/16 photos`,
    );
  }
  if (unmatched.length) log(`Unmatched files:\n  ${unmatched.join("\n  ")}`);
  if (duplicates.length) log(`Duplicate files:\n  ${duplicates.join("\n  ")}`);
  if (missing.length) log(`Missing photos:\n  ${missing.join("\n  ")}`);

  if (unmatched.length || duplicates.length || missing.length || assets.length !== expected) {
    throw new Error("Image set is incomplete or ambiguous; nothing was uploaded or written.");
  }

  if (!apply) {
    log("Nothing was uploaded or written. Re-run with --apply to upload and import.");
    return { matched: assets.length, expected };
  }

  let upload = { uploaded: 0, reused: 0, failed: [] };
  if (productsOnly) {
    assetsFromState(assets);
  } else {
    upload = await uploadAssets(assets, { log });
    log(`Cloudinary: ${upload.uploaded} uploaded, ${upload.reused} already verified, ${upload.failed.length} failed.`);
    if (upload.failed.length) {
      throw new Error(`Upload failed for:\n  ${upload.failed.join("\n  ")}\nThe database was not changed.`);
    }
  }

  const categoryIds = await ensureCategories();
  log(`Categories upserted: ${categoryIds.size} (${[...categoryIds.keys()].join(", ")})`);

  const publishedAt = new Date();
  const totals = { productsCreated: 0, productsUpdated: 0, variantsCreated: 0, imagesCreated: 0, imagesUpdated: 0 };
  for (const style of STYLES) {
    const categoryId = categoryIds.get(style.categorySlug);
    if (!categoryId) throw new Error(`Category not found: ${style.categorySlug}`);
    const result = await importProduct(style, assets, categoryId, publishedAt);
    totals[result.created ? "productsCreated" : "productsUpdated"] += 1;
    totals.variantsCreated += result.variantsCreated;
    totals.imagesCreated += result.imagesCreated;
    totals.imagesUpdated += result.imagesUpdated;
    log(
      `  ${style.name}: ${result.created ? "created" : "updated"}, ${result.variantsCreated} new variant(s), ` +
        `${result.imagesCreated} new + ${result.imagesUpdated} updated image row(s)`,
    );
  }

  await clearCatalogueCaches(log);
  log(
    `Complete: ${categoryIds.size} categories upserted, ${totals.productsCreated} products created, ` +
      `${totals.productsUpdated} updated, ${totals.variantsCreated} variants created, ` +
      `${totals.imagesCreated + totals.imagesUpdated} product_images rows linked.`,
  );
  return { ...upload, categories: categoryIds.size, ...totals };
}

if (require.main === module) {
  seedAccessoriesEyewear({
    apply: process.argv.includes("--apply"),
    productsOnly: process.argv.includes("--products-only"),
  })
    .catch((error) => {
      console.error("Accessories Eyewear import failed:", errorMessage(error));
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
      await require("../src/lib/redis").closeRedis?.();
    });
}

module.exports = { seedAccessoriesEyewear, collectLocalAssets, STYLES, buildVariantRows };

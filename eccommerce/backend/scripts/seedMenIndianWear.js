#!/usr/bin/env node

// Men → Indian Wear: 8 products (Kurtas, Kurta-Pyjama Sets, Nehru Jackets,
// Sherwanis, Dhotis, Mundus, Veshtis, Lungis), 96 variants and 128 photos.
//
// Photos come from eco-mobile/assets/images/men-indian-wear/, named
// "<Product Name> <Colour> <1|2|3|4>.png" (1 front, 2 back, 3 side, 4 detail).
// They are uploaded to Cloudinary under
//   products/men-indian-wear/<style-key>/<colour-slug>-<view>
// and their secure_url, public_id and asset_id are stored on products and
// product_images.
//
//   node scripts/seedMenIndianWear.js                    dry run: match files, write nothing
//   node scripts/seedMenIndianWear.js --apply            upload to Cloudinary + seed the database
//   node scripts/seedMenIndianWear.js --apply --products-only
//                                                         seed records from already-uploaded images
//
// Safe to re-run. Uploads use overwrite:false and are checked byte-for-byte
// (Cloudinary etag = MD5 of the file); an existing asset with different
// content is reported, never replaced. Products are keyed by slug, variants by
// SKU and gallery rows by Cloudinary public id, so nothing is duplicated.

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const cloudinary = require("cloudinary").v2;
const prisma = require("../src/lib/prisma");
const { taxonomyRows } = require("../src/config/catalogue.constants");
const { colorFamilyForShade, sizeSortKey } = require("../src/utils/catalogue");

const MEDIA_DIR = path.resolve(__dirname, "../../eco-mobile/assets/images/men-indian-wear");
const CLOUDINARY_FOLDER = "products/men-indian-wear";
// Upload results, so a re-run skips files already verified on Cloudinary.
const STATE_FILE = path.resolve(__dirname, "data/men-indian-wear-cloudinary.json");
const VIEWS = ["front", "back", "side", "detail"];
const MAX_ATTEMPTS = 4;

const CATEGORY_SLUGS = new Set([
  "men",
  "men-indian-wear",
  "men-kurtas",
  "men-kurta-pyjama-sets",
  "men-nehru-jackets",
  "men-sherwanis",
  "men-dhotis",
  "men-mundus",
  "men-veshtis",
  "men-lungis",
]);

const STYLES = [
  {
    key: "cotton-kurta",
    productSlug: "mens-straight-cotton-kurta",
    name: "Men's Straight Cotton Kurta",
    categorySlug: "men-kurtas",
    description:
      "Breathable knee-length straight kurta in 100% woven cotton featuring a mandarin collar, neat button placket, full sleeves, and side slits.",
    fabric: "cotton",
    fibreComposition: "100% cotton",
    patterns: ["solid"],
    occasions: ["festive", "everyday"],
    attributes: {
      kurtaShape: "straight",
      length: "knee",
      sleeve: "full",
      neckline: "mandarin",
      work: "solid",
    },
    sizeSystem: "ALPHA",
    sizes: ["S", "M", "L", "XL", "2XL"],
    colors: ["Ivory", "Navy", "Olive", "Mustard"],
    skuPrefix: "ECO-MIW-KRTA",
    price: 1199,
    compareAtPrice: 2299,
  },
  {
    key: "kurta-pyjama-set",
    productSlug: "mens-festive-cotton-silk-kurta-pyjama-set",
    name: "Men's Festive Cotton-Silk Kurta-Pyjama Set",
    categorySlug: "men-kurta-pyjama-sets",
    description:
      "Two-piece festive set pairing a subtly lustrous cotton-silk straight kurta with a mandarin collar and matching drawstring pyjama.",
    fabric: "silk",
    fibreComposition: "70% cotton, 30% silk",
    patterns: ["solid"],
    occasions: ["festive", "wedding"],
    attributes: {
      kurtaShape: "straight",
      length: "knee",
      sleeve: "full",
      neckline: "mandarin",
      work: "woven",
      setContents: "kurta-pyjama",
    },
    sizeSystem: "ALPHA",
    sizes: ["S", "M", "L", "XL", "2XL"],
    colors: ["Maroon", "Teal", "Beige", "Navy"],
    skuPrefix: "ECO-MIW-KPST",
    price: 2299,
    compareAtPrice: 4299,
  },
  {
    key: "nehru-jacket",
    productSlug: "mens-textured-linen-blend-nehru-jacket",
    name: "Men's Textured Linen-Blend Nehru Jacket",
    categorySlug: "men-nehru-jackets",
    description:
      "Structured sleeveless Nehru jacket in a textured linen-cotton blend with a mandarin collar, full button front, welt chest pocket, and waist pockets.",
    fabric: "linen",
    fibreComposition: "55% linen, 45% cotton",
    patterns: ["solid"],
    occasions: ["festive", "wedding"],
    attributes: {
      length: "hip",
      sleeve: "sleeveless",
      neckline: "mandarin",
      work: "textured",
    },
    sizeSystem: "ALPHA",
    sizes: ["S", "M", "L", "XL", "2XL"],
    colors: ["Sand", "Navy", "Olive", "Black"],
    skuPrefix: "ECO-MIW-NHRJ",
    price: 1899,
    compareAtPrice: 3499,
  },
  {
    key: "silk-sherwani",
    productSlug: "mens-embroidered-silk-blend-sherwani",
    name: "Men's Embroidered Silk-Blend Sherwani",
    categorySlug: "men-sherwanis",
    description:
      "Ceremonial silk-blend sherwani with tonal thread embroidery along the mandarin collar and placket, tailored structured shoulders, and matching churidar.",
    fabric: "silk",
    fibreComposition: "80% silk, 20% polyester",
    patterns: ["solid"],
    occasions: ["wedding", "festive"],
    attributes: {
      kurtaShape: "structured",
      length: "below-knee",
      sleeve: "full",
      neckline: "mandarin",
      work: "embroidered",
      setContents: "sherwani-churidar",
    },
    sizeSystem: "ALPHA",
    sizes: ["S", "M", "L", "XL", "2XL"],
    colors: ["Ivory", "Midnight Navy", "Wine", "Gold"],
    skuPrefix: "ECO-MIW-SHRW",
    price: 6999,
    compareAtPrice: 12999,
  },
  {
    key: "cotton-dhoti",
    productSlug: "mens-pure-cotton-zari-border-dhoti",
    name: "Men's Pure Cotton Zari-Border Dhoti",
    categorySlug: "men-dhotis",
    description:
      "Traditional unstitched pure cotton dhoti finished with a classic woven gold zari border for festive rituals and wedding occasions.",
    fabric: "cotton",
    fibreComposition: "100% cotton",
    patterns: ["solid"],
    occasions: ["festive", "wedding"],
    attributes: {
      length: "full",
      work: "zari-border",
    },
    sizeSystem: "ONE_SIZE",
    sizes: ["One Size"],
    colors: ["White", "Cream", "Gold", "Maroon"],
    skuPrefix: "ECO-MIW-DHTI",
    price: 899,
    compareAtPrice: 1699,
  },
  {
    key: "kasavu-mundu",
    productSlug: "mens-kerala-cotton-kasavu-mundu",
    name: "Men's Kerala Cotton Kasavu Mundu",
    categorySlug: "men-mundus",
    description:
      "Authentic handloom cotton Kerala mundu woven with a lustrous traditional gold kasavu border and soft breathable drape.",
    fabric: "cotton",
    fibreComposition: "100% handloom cotton",
    patterns: ["solid"],
    occasions: ["festive", "wedding"],
    attributes: {
      length: "full",
      work: "kasavu-border",
    },
    sizeSystem: "ONE_SIZE",
    sizes: ["One Size"],
    colors: ["Off-White", "Cream", "Gold", "White"],
    skuPrefix: "ECO-MIW-MNDU",
    price: 999,
    compareAtPrice: 1899,
  },
  {
    key: "cotton-veshti",
    productSlug: "mens-traditional-cotton-silk-border-veshti",
    name: "Men's Traditional Cotton-Silk Border Veshti",
    categorySlug: "men-veshtis",
    description:
      "Classic South Indian woven cotton veshti accented with a rich contrast silk-zari border for ceremonies and festive wear.",
    fabric: "cotton",
    fibreComposition: "85% cotton, 15% silk border",
    patterns: ["solid"],
    occasions: ["festive", "wedding"],
    attributes: {
      length: "full",
      work: "zari-border",
    },
    sizeSystem: "ONE_SIZE",
    sizes: ["One Size"],
    colors: ["White", "Ivory", "Beige", "Gold"],
    skuPrefix: "ECO-MIW-VSHT",
    price: 949,
    compareAtPrice: 1799,
  },
  {
    key: "cotton-lungi",
    productSlug: "mens-handloom-checked-cotton-lungi",
    name: "Men's Handloom Checked Cotton Lungi",
    categorySlug: "men-lungis",
    description:
      "Lightweight everyday lungi in 100% combed handloom cotton with classic yarn-dyed checks for breathable all-day comfort.",
    fabric: "cotton",
    fibreComposition: "100% combed cotton",
    patterns: ["checked"],
    occasions: ["lounge", "everyday"],
    attributes: {
      length: "full",
      work: "woven",
    },
    sizeSystem: "ONE_SIZE",
    sizes: ["One Size"],
    colors: ["Blue", "Green", "Maroon", "Brown"],
    skuPrefix: "ECO-MIW-LNGI",
    price: 499,
    compareAtPrice: 899,
  },
];

const DEFAULT_STOCK = 10;
const COLOR_CODES = {
  Ivory: "IVR",
  Navy: "NVY",
  Olive: "OLV",
  Mustard: "MST",
  Maroon: "MRN",
  Teal: "TEL",
  Beige: "BGE",
  Sand: "SND",
  Black: "BLK",
  "Midnight Navy": "MNV",
  Wine: "WIN",
  Gold: "GLD",
  White: "WHT",
  Cream: "CRM",
  "Off-White": "OFW",
  Blue: "BLU",
  Green: "GRN",
  Brown: "BRN",
};

// Colour labels in the photo filenames that differ from the colourway name.
// Keys are normalised (lower case, single spaces).
const FILE_COLOUR_ALIASES = {
  "silk-sherwani": {
    "midnight wine": "Wine",
    "midnight gold": "Gold",
  },
};

function slugify(value) {
  return String(value)
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function sizeSkuCode(size) {
  return size === "One Size" ? "OS" : size.replace(/\s+/g, "").toUpperCase();
}

function normalise(text) {
  return String(text)
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

// "lvory" (lower-case L) is a typo for "ivory" in several filenames.
function normaliseColour(text) {
  return normalise(text).replace(/\blvory\b/g, "ivory");
}

function md5(buffer) {
  return crypto.createHash("md5").update(buffer).digest("hex");
}

// ------------------------------------------------------------ file matching

/**
 * Maps every photo in MEDIA_DIR to a style, colourway and view.
 * Returns { assets, unmatched, missing, duplicates } so the dry run can show
 * exactly what would be uploaded.
 */
function collectLocalAssets() {
  if (!fs.existsSync(MEDIA_DIR)) {
    throw new Error(`Image folder not found: ${MEDIA_DIR}`);
  }
  const files = fs
    .readdirSync(MEDIA_DIR, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(png|jpe?g|webp)\s*$/i.test(entry.name))
    .map((entry) => entry.name);

  // Longest name first, so no style name can match as a prefix of another.
  const styles = [...STYLES].sort((a, b) => b.name.length - a.name.length);
  const bySlot = new Map();
  const unmatched = [];
  const duplicates = [];

  for (const file of files) {
    const stem = normalise(file.replace(/\.[a-z]+\s*$/i, ""));
    const style = styles.find((s) => stem.startsWith(`${normalise(s.name)} `));
    const rest = style ? stem.slice(normalise(style.name).length).trim() : "";
    const parts = rest.match(/^(.+?)\s*([1-4])$/);
    if (!style || !parts) {
      unmatched.push(file);
      continue;
    }

    const colourKey = normaliseColour(parts[1]);
    const alias = FILE_COLOUR_ALIASES[style.key]?.[colourKey];
    const color = alias ?? style.colors.find((c) => normaliseColour(c) === colourKey);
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
      sourcePath: path.join(MEDIA_DIR, file),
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
  return { files, assets, unmatched, missing, duplicates };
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
          tags: ["eco-men-indian-wear"],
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
    if (!mapped.confident) {
      throw new Error(`Colour "${color}" has no confident colour family; add it to SHADE_TO_FAMILY.`);
    }
    const colorCode = COLOR_CODES[color];
    if (!colorCode) throw new Error(`No SKU colour code configured for ${color}`);
    return style.sizes.map((size) => ({
      productId,
      sku: `${style.skuPrefix}-${colorCode}-${sizeSkuCode(size)}`,
      title: `${color} / ${size}`,
      price: style.price,
      compareAtPrice: style.compareAtPrice,
      stock: DEFAULT_STOCK,
      size,
      sizeSystem: style.sizeSystem,
      sizeSort: sizeSortKey({ size, sizeSystem: style.sizeSystem }),
      colorName: color,
      colorFamily: mapped.family,
      needsReview: false,
    }));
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
        patterns: style.patterns,
        occasions: style.occasions,
        attributes: style.attributes,
        image: hero.secureUrl,
        cloudinaryPublicId: hero.publicId,
        cloudinaryAssetId: hero.assetId,
        isActive: true,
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
        variantsTotal: variants.length,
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

async function seedMenIndianWear({ apply = false, productsOnly = false, log = console.log } = {}) {
  const { files, assets, unmatched, missing, duplicates } = collectLocalAssets();
  const expected = STYLES.reduce((sum, style) => sum + style.colors.length * VIEWS.length, 0);
  const totalVariants = STYLES.reduce((sum, style) => sum + style.colors.length * style.sizes.length, 0);

  log(`${apply ? "Applying" : "Dry run"}: ${STYLES.length} products, ${totalVariants} variants.`);
  log(`Images: ${files.length} file(s) in ${path.relative(process.cwd(), MEDIA_DIR)}, ${assets.length}/${expected} matched.`);
  for (const style of STYLES) {
    const count = assets.filter((asset) => asset.styleKey === style.key).length;
    log(
      `  ${style.name} → ${style.categorySlug}: ${style.colors.join(", ")} × ${style.sizes.join("/")}; ` +
        `₹${style.price} (MRP ₹${style.compareAtPrice}); ${count}/16 photos`,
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
    `Complete: ${totals.productsCreated} products created, ${totals.productsUpdated} updated, ` +
      `${totals.variantsCreated} variants created, ${totals.imagesCreated + totals.imagesUpdated} product_images rows linked.`,
  );
  return { ...upload, ...totals };
}

if (require.main === module) {
  seedMenIndianWear({
    apply: process.argv.includes("--apply"),
    productsOnly: process.argv.includes("--products-only"),
  })
    .catch((error) => {
      console.error("Men Indian Wear import failed:", errorMessage(error));
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
      await require("../src/lib/redis").closeRedis?.();
    });
}

module.exports = { seedMenIndianWear, collectLocalAssets, STYLES, buildVariantRows };

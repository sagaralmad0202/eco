#!/usr/bin/env node

// Kids → Baby clothing: opens the Kids department with Rompers, Sleepsuits,
// Jablas, Tops, Leggings and Clothing Sets — 6 products, 144 variants (4
// colourways × 6 age bands, 0-3M to 18-24M) and 96 photos.
//
// Photos come from the git-ignored local/media/Kids/ folder, which
// also holds the Women → Dresses & Sets photos (scripts/seedWomenDressesSets.js).
// They are named "<Product Name> <Colour> <1|2|3|4>.png" (1 front, 2 back,
// 3 side, 4 detail), uploaded to Cloudinary under
//   products/kids-baby-clothing/<style-key>/<colour-slug>-<view>
// and their secure_url, public_id and asset_id are stored on products and
// product_images. The photos themselves are never committed to git.
//
//   node scripts/seedKidsBabyClothing.js                    dry run: match files, write nothing
//   node scripts/seedKidsBabyClothing.js --apply            upload to Cloudinary + seed the database
//   node scripts/seedKidsBabyClothing.js --apply --products-only
//                                                            seed records from already-uploaded images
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

const MEDIA_DIR = path.resolve(__dirname, "../../../local/media/Kids");
const CLOUDINARY_FOLDER = "products/kids-baby-clothing";
// Upload results, so a re-run skips files already verified on Cloudinary.
const STATE_FILE = path.resolve(__dirname, "data/kids-baby-clothing-cloudinary.json");
const UPLOAD_TAG = "eco-kids-baby-clothing";
const VIEWS = ["front", "back", "side", "detail"];
const MAX_ATTEMPTS = 4;

const CATEGORY_SLUGS = new Set([
  "kids",
  "kids-baby-clothing",
  "kids-baby-rompers",
  "kids-baby-sleepsuits",
  "kids-baby-jablas",
  "kids-baby-tops",
  "kids-baby-leggings",
  "kids-baby-clothing-sets",
]);

// Age bands in months (requirement §2), smallest first, and the units each
// colourway gets per band on first import. Re-runs keep live stock.
const SIZE_SYSTEM = "AGE_MONTHS";
const SIZES = ["0-3M", "3-6M", "6-9M", "9-12M", "12-18M", "18-24M"];
const SIZE_STOCK = [8, 12, 14, 14, 12, 10];

// Body measurements per age band for the product page's size chart
// (requirement §6: baby clothing shows its age and height ranges, with units).
// Typical ranges; a baby between bands usually takes the larger size.
const SIZE_CHART = {
  basis: "body",
  unit: "cm",
  columns: ["Height", "Weight (kg)"],
  rows: [
    { size: "0-3M", values: ["56–62", "4–6"] },
    { size: "3-6M", values: ["62–68", "6–8"] },
    { size: "6-9M", values: ["68–74", "8–9"] },
    { size: "9-12M", values: ["74–80", "9–10"] },
    { size: "12-18M", values: ["80–86", "10–12"] },
    { size: "18-24M", values: ["86–92", "12–13.5"] },
  ],
};

const COTTON_CARE =
  "Machine wash cold on a gentle cycle, inside out, with similar colours and a mild detergent. Do not bleach " +
  "or use fabric softener. Tumble dry low or dry flat in the shade; warm iron if needed.";

// Filter attributes (sleeve, fastening, packCount) use lower-case values so
// they match case-insensitively. Sleeves use the store's existing values
// (requirement §4: sleeveless, short, long); leggings have no sleeve value.
// Descriptions only state what the photos show. `photoNames` lists the names
// the photos were saved under when they differ from the product name.
const STYLES = [
  {
    key: "cotton-romper",
    productSlug: "baby-organic-cotton-short-sleeve-snap-romper",
    name: "Baby Organic Cotton Short-Sleeve Snap Romper",
    categorySlug: "kids-baby-rompers",
    description:
      "A one-piece romper in soft organic cotton with a ribbed crew neckline, short turned-up sleeves and " +
      "shorts-length legs. Snap buttons on the shoulder open the neckline wide, so it slips easily over your " +
      "baby's head. Wear it on its own on warm days, or under a cardigan when it's cooler.",
    fabric: "cotton",
    fibreComposition: "100% organic cotton",
    careInstructions: COTTON_CARE,
    patterns: ["solid"],
    occasions: ["everyday"],
    attributes: { sleeve: "short", fastening: "snap-buttons", packCount: "1" },
    colors: ["Soft Sage", "Dusty Blue", "Butter Yellow", "Ivory"],
    skuPrefix: "ECO-KBC-ROMP",
    price: 699,
    compareAtPrice: 1299,
  },
  {
    key: "cotton-sleepsuit",
    productSlug: "baby-footed-zip-up-cotton-sleepsuit",
    name: "Baby Footed Zip-Up Cotton Sleepsuit",
    categorySlug: "kids-baby-sleepsuits",
    description:
      "A footed sleepsuit in soft cotton with long sleeves, a ribbed crew neckline and a front zip for quick " +
      "changes, day or night. A fabric tab folds over the top of the zip to keep it away from your baby's chin, " +
      "and the closed feet keep little toes warm.",
    fabric: "cotton",
    fibreComposition: "100% cotton",
    careInstructions: COTTON_CARE,
    patterns: ["solid"],
    occasions: ["everyday"],
    attributes: { sleeve: "long", fastening: "zip", packCount: "1" },
    colors: ["Powder Blue", "Blush Pink", "Oatmeal Beige", "Mint Green"],
    skuPrefix: "ECO-KBC-SLPS",
    price: 899,
    compareAtPrice: 1599,
  },
  {
    key: "muslin-jabla",
    productSlug: "baby-muslin-cotton-side-tie-jabla",
    name: "Baby Muslin Cotton Side-Tie Jabla",
    photoNames: ["Muslin Cotton Side-Tie Jabla", "Muslin Cotton Side-Tie"],
    categorySlug: "kids-baby-jablas",
    description:
      "A traditional sleeveless jabla in light, airy cotton muslin. The crossover front closes with two fabric " +
      "ties at the side, so there are no buttons or snaps against your baby's skin, and the soft gauze stays " +
      "breathable on warm days. Shown with white shorts, which are not included.",
    fabric: "cotton",
    fibreComposition: "100% cotton muslin",
    careInstructions:
      "Machine wash cold on a gentle cycle or hand wash, with similar colours and a mild detergent. Do not " +
      "bleach. Dry flat in the shade. Muslin has a soft, crinkled texture, so there is no need to iron.",
    patterns: ["solid"],
    occasions: ["everyday"],
    attributes: { sleeve: "sleeveless", fastening: "tie-up", packCount: "1" },
    colors: ["Peach", "Ivory", "Pastel Yellow", "Sky Blue"],
    skuPrefix: "ECO-KBC-JBLA",
    price: 499,
    compareAtPrice: 899,
  },
  {
    key: "ribbed-baby-top",
    productSlug: "baby-soft-ribbed-cotton-crewneck-top",
    name: "Baby Soft Ribbed Cotton Crewneck Top",
    photoNames: ["Soft Ribbed Cotton Crewneck Top"],
    categorySlug: "kids-baby-tops",
    description:
      "A long-sleeved crew-neck top in finely ribbed cotton, with ribbed cuffs and snap buttons on the shoulder " +
      "so it goes on easily over your baby's head. The soft rib knit moves with every wriggle and pairs well " +
      "with leggings or joggers. Shown with grey joggers, which are not included.",
    fabric: "cotton",
    fibreComposition: "100% cotton",
    careInstructions: COTTON_CARE,
    patterns: ["solid"],
    occasions: ["everyday"],
    attributes: { sleeve: "long", fastening: "snap-buttons", packCount: "1" },
    colors: ["Sage Green", "Oatmeal", "Terracotta", "Navy"],
    skuPrefix: "ECO-KBC-RTOP",
    price: 599,
    compareAtPrice: 1099,
  },
  {
    key: "cotton-baby-leggings",
    productSlug: "baby-organic-cotton-elastic-waist-leggings",
    name: "Baby Organic Cotton Elastic-Waist Leggings",
    photoNames: ["Organic Cotton Elastic-Waist Leggings"],
    categorySlug: "kids-baby-leggings",
    description:
      "Ankle-length leggings in soft organic cotton with a wide, covered elastic waistband that sits " +
      "comfortably over a diaper. The slim legs move freely through crawling and first steps, and go with any " +
      "top. Shown with a white T-shirt, which is not included.",
    fabric: "cotton",
    fibreComposition: "100% organic cotton",
    careInstructions: COTTON_CARE,
    patterns: ["solid"],
    occasions: ["everyday"],
    attributes: { fastening: "elasticated", packCount: "1" },
    colors: ["Olive", "Heather Grey", "Dusty Rose", "Navy"],
    skuPrefix: "ECO-KBC-LEGG",
    price: 499,
    compareAtPrice: 899,
  },
  {
    key: "baby-coord-set",
    productSlug: "baby-organic-cotton-t-shirt-and-shorts-co-ord-set",
    name: "Baby Organic Cotton T-Shirt & Shorts Co-ord Set",
    photoNames: ["Organic Cotton T-Shirt & Shorts Co-ord Set"],
    categorySlug: "kids-baby-clothing-sets",
    description:
      "A matching two-piece set in organic cotton: a short-sleeved crew-neck T-shirt with a chest pocket, " +
      "turned-up sleeves and shoulder snaps, and pull-on shorts with an elasticated drawstring waist and " +
      "turned-up hems. Wear the pieces together or mix them with the rest of your baby's wardrobe.",
    fabric: "cotton",
    fibreComposition: "100% organic cotton",
    careInstructions: COTTON_CARE,
    patterns: ["solid"],
    occasions: ["everyday"],
    attributes: { sleeve: "short", fastening: "pull-on", packCount: "2" },
    colors: ["Sand", "Sage Green", "Powder Blue", "Terracotta"],
    skuPrefix: "ECO-KBC-CORD",
    price: 999,
    compareAtPrice: 1799,
  },
];

const COLOR_CODES = {
  "Soft Sage": "SSG",
  "Dusty Blue": "DBL",
  "Butter Yellow": "BYL",
  Ivory: "IVR",
  "Powder Blue": "PBL",
  "Blush Pink": "BPK",
  "Oatmeal Beige": "OBG",
  "Mint Green": "MNT",
  Peach: "PCH",
  "Pastel Yellow": "PYL",
  "Sky Blue": "SKY",
  "Sage Green": "SGG",
  Oatmeal: "OAT",
  Terracotta: "TRC",
  Navy: "NVY",
  Olive: "OLV",
  "Heather Grey": "HGR",
  "Dusty Rose": "DRS",
  Sand: "SND",
};

// Colour labels in the photo filenames that differ from the colourway name.
// Keys are normalised (lower case, single spaces, "lvory" read as "ivory").
const FILE_COLOUR_ALIASES = {
  "cotton-sleepsuit": { "powder blue blush pink": "Blush Pink" },
  "ribbed-baby-top": { "terracotta navy": "Navy" },
  "cotton-baby-leggings": { "healther gray": "Heather Grey" },
  "baby-coord-set": { "power blue": "Powder Blue" },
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
 * Maps every photo of this range to a style, colourway and view. Files that
 * start with none of its product names belong to another range in the same
 * folder and are left alone. Returns
 * { files, otherFiles, assets, unmatched, missing, duplicates }.
 */
function collectLocalAssets() {
  if (!fs.existsSync(MEDIA_DIR)) throw new Error(`Image folder not found: ${MEDIA_DIR}`);
  const files = fs
    .readdirSync(MEDIA_DIR, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.(png|jpe?g|webp)\s*$/i.test(entry.name))
    .map((entry) => entry.name);

  // Every name a style's photos may start with, longest first, so a shorter
  // name ("Muslin Cotton Side-Tie") never claims a longer one's photos.
  const prefixes = STYLES.flatMap((style) =>
    [style.name, ...(style.photoNames ?? [])].map((name) => ({ style, prefix: normalise(name) })),
  ).sort((a, b) => b.prefix.length - a.prefix.length);
  const bySlot = new Map();
  const otherFiles = [];
  const unmatched = [];
  const duplicates = [];

  for (const file of files) {
    // "Baby Footed Zip-Up Cotton Sleepsuit Mint Green 1 .png": drop any
    // "(style-key)" tag and the extension, then normalise spacing and case.
    const stem = normalise(
      file
        .replace(/\.[a-z]+\s*$/i, "")
        .replace(/\s*\([a-z0-9-]+\)\s*/gi, " "),
    );
    const hit = prefixes.find(({ prefix }) => stem.startsWith(`${prefix} `));
    if (!hit) {
      otherFiles.push(file);
      continue;
    }
    const { style, prefix } = hit;
    const parts = stem.slice(prefix.length).trim().match(/^(.+?)\s*([1-4])$/);
    if (!parts) {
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
  return { files, otherFiles, assets, unmatched, missing, duplicates };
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

/** Upserts Kids → Baby clothing and its six product types, all active. */
async function ensureCategories() {
  const rows = taxonomyRows().filter((row) => CATEGORY_SLUGS.has(row.slug));
  if (rows.length !== CATEGORY_SLUGS.size) {
    throw new Error("Kids → Baby clothing is missing from DEPARTMENTS in catalogue.constants.js");
  }
  const closed = rows.filter((row) => !row.isActive).map((row) => row.slug);
  if (closed.length) {
    throw new Error(`Open these categories in catalogue.constants.js first: ${closed.join(", ")}`);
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
  return style.colors.flatMap((color) => {
    const mapped = colorFamilyForShade(color);
    if (!mapped.confident) {
      throw new Error(`Colour "${color}" has no confident colour family; add it to SHADE_TO_FAMILY.`);
    }
    const colorCode = COLOR_CODES[color];
    if (!colorCode) throw new Error(`No SKU colour code configured for ${color}`);
    return SIZES.map((size, sizeIndex) => ({
      productId,
      sku: `${style.skuPrefix}-${colorCode}-${sizeSkuCode(size)}`,
      title: `${color} / ${size}`,
      price: style.price,
      compareAtPrice: style.compareAtPrice,
      stock: SIZE_STOCK[sizeIndex],
      size,
      sizeSystem: SIZE_SYSTEM,
      sizeSort: sizeSortKey({ size, sizeSystem: SIZE_SYSTEM }),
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
        careInstructions: style.careInstructions,
        patterns: style.patterns,
        occasions: style.occasions,
        attributes: style.attributes,
        sizeChart: SIZE_CHART,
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

async function seedKidsBabyClothing({ apply = false, productsOnly = false, log = console.log } = {}) {
  const { files, otherFiles, assets, unmatched, missing, duplicates } = collectLocalAssets();
  const expected = STYLES.reduce((sum, style) => sum + style.colors.length * VIEWS.length, 0);
  const totalVariants = STYLES.reduce((sum, style) => sum + style.colors.length * SIZES.length, 0);

  log(
    `${apply ? "Applying" : "Dry run"}: Kids → Baby clothing, ${STYLES.length} products, ` +
      `${totalVariants} variants (${SIZES.join(", ")}).`,
  );
  log(
    `Images: ${files.length} file(s) in ${path.relative(process.cwd(), MEDIA_DIR)}, ${assets.length}/${expected} ` +
      `matched; ${otherFiles.length} belong to other ranges and are left alone.`,
  );
  for (const style of STYLES) {
    const count = assets.filter((asset) => asset.styleKey === style.key).length;
    log(
      `  ${style.name} → ${style.categorySlug}: ${style.colors.join(", ")}; ` +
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
      `  ${style.name}: ${result.created ? "created" : "updated"}, ${result.variantsCreated} of ` +
        `${result.variantsTotal} variant(s) new, ${result.imagesCreated} new + ${result.imagesUpdated} updated image row(s)`,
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
  seedKidsBabyClothing({
    apply: process.argv.includes("--apply"),
    productsOnly: process.argv.includes("--products-only"),
  })
    .catch((error) => {
      console.error("Kids Baby clothing import failed:", errorMessage(error));
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
      await require("../src/lib/redis").closeRedis?.();
    });
}

module.exports = { seedKidsBabyClothing, collectLocalAssets, STYLES, SIZES, SIZE_CHART, buildVariantRows };

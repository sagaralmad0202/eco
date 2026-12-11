#!/usr/bin/env node

// Accessories → Bags: reopens the Accessories department, then seeds 6 bags
// (Handbags, Tote Bags, Backpacks, Sling & Crossbody Bags, Laptop Bags,
// Wallets), 24 One Size variants and 96 photos.
//
// Photos come from eco-mobile/assets/images/Accessories (the folder name may
// carry a trailing space), named "<Product Name> <Colour> <1|2|3|4>.png"
// (1 front, 2 back, 3 side, 4 detail). They are uploaded to Cloudinary under
//   products/accessories-bags/<style-key>/<colour-slug>-<view>
// and their secure_url, public_id and asset_id are stored on products and
// product_images. The photos themselves are never committed to git.
//
//   node scripts/seedAccessoriesBags.js                    dry run: match files, write nothing
//   node scripts/seedAccessoriesBags.js --apply            upload to Cloudinary + seed the database
//   node scripts/seedAccessoriesBags.js --apply --products-only
//                                                           seed records from already-uploaded images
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

const IMAGES_ROOT = path.resolve(__dirname, "../../eco-mobile/assets/images");
const MEDIA_FOLDER_NAME = "Accessories";
const CLOUDINARY_FOLDER = "products/accessories-bags";
// Upload results, so a re-run skips files already verified on Cloudinary.
const STATE_FILE = path.resolve(__dirname, "data/accessories-bags-cloudinary.json");
const VIEWS = ["front", "back", "side", "detail"];
const MAX_ATTEMPTS = 4;

const CATEGORY_SLUGS = new Set([
  "accessories",
  "accessories-bags",
  "accessories-handbags",
  "accessories-tote-bags",
  "accessories-backpacks",
  "accessories-sling-and-crossbody-bags",
  "accessories-laptop-bags",
  "accessories-wallets",
]);

// Filter attributes (bagType, bagSize, material, closure, strapType,
// laptopFit) use lower-case values so they match case-insensitively; the
// remaining attributes are shown on the product page. Descriptions only state
// what the photos show; dimensions (W × D × H) and capacities are approximate.
const STYLES = [
  {
    key: "satchel-handbag",
    productSlug: "structured-faux-leather-satchel-handbag",
    name: "Structured Faux-Leather Satchel Handbag",
    categorySlug: "accessories-handbags",
    description:
      "A structured satchel in grained faux leather with twin rolled top handles, a front flap with a gold-tone " +
      "twist-lock and a detachable, adjustable shoulder strap. Metal feet protect the base. Carry it by hand or " +
      "across the shoulder with a phone, wallet, sunglasses and the day's small essentials.",
    fabric: null,
    fibreComposition: "Polyurethane (PU) faux leather",
    careInstructions:
      "Wipe clean with a soft, dry cloth. Do not wash or soak. Keep away from direct heat and stuff with paper to hold its shape when stored.",
    patterns: ["solid"],
    occasions: ["everyday", "work", "party"],
    attributes: {
      bagType: "satchel",
      bagSize: "medium",
      material: "faux-leather",
      closure: "twist-lock",
      strapType: ["top-handles", "detachable-shoulder-strap"],
      laptopFit: "no-laptop-sleeve",
      dimensions: "28 × 13 × 21 cm (W × D × H)",
      capacity: "About 7 litres",
      compartments: "1 main compartment under the flap",
      hardware: "Gold-tone",
    },
    colors: ["Black", "Tan", "Burgundy", "Beige"],
    skuCode: "STCH",
    price: 2199,
    compareAtPrice: 3999,
    stock: [18, 14, 10, 12],
  },
  {
    key: "everyday-tote",
    productSlug: "everyday-structured-tote-bag",
    name: "Everyday Structured Tote Bag",
    categorySlug: "accessories-tote-bags",
    description:
      "A roomy structured tote in smooth faux leather with a full-length zip top and two riveted shoulder handles. " +
      "There is room for a 14-inch laptop, a notebook and a water bottle, and the zip keeps everything secure.",
    fabric: null,
    fibreComposition: "Polyurethane (PU) faux leather",
    careInstructions:
      "Wipe clean with a soft, damp cloth and let it air dry. Do not wash or soak. Store stuffed with paper to keep its shape.",
    patterns: ["solid"],
    occasions: ["everyday", "work"],
    attributes: {
      bagType: "tote",
      bagSize: "large",
      material: "faux-leather",
      closure: "zip",
      strapType: ["shoulder-handles"],
      laptopFit: "14-inch",
      dimensions: "38 × 14 × 29 cm (W × D × H)",
      capacity: "About 15 litres; room for a 14-inch laptop",
      compartments: "1 main compartment",
      hardware: "Gold-tone",
    },
    colors: ["Tan", "Black", "Olive", "Cream"],
    skuCode: "TOTE",
    price: 1899,
    compareAtPrice: 3499,
    stock: [16, 20, 9, 11],
  },
  {
    key: "everyday-backpack",
    productSlug: "minimalist-everyday-laptop-backpack",
    name: "Minimalist Everyday Laptop Backpack",
    categorySlug: "accessories-backpacks",
    description:
      "A clean-lined everyday backpack in durable woven polyester with a faux-leather base, a grab handle on top and a " +
      "front zip pocket for essentials. The zip-around main compartment takes a laptop up to 15.6 inches and a day's kit.",
    fabric: "polyester",
    fibreComposition: "Polyester with a polyurethane (PU) faux-leather base",
    careInstructions:
      "Spot clean with mild soap and a damp cloth. Do not machine wash, bleach or tumble dry. Air dry away from direct heat.",
    patterns: ["solid"],
    occasions: ["everyday", "work"],
    attributes: {
      bagType: "backpack",
      bagSize: "large",
      material: "polyester",
      closure: "zip",
      strapType: ["backpack-straps", "grab-handle"],
      laptopFit: "15.6-inch",
      dimensions: "29 × 13 × 43 cm (W × D × H)",
      capacity: "About 18 litres; fits a 15.6-inch laptop",
      compartments: "1 main compartment, 1 front zip pocket",
    },
    colors: ["Black", "Navy", "Olive", "Grey"],
    skuCode: "BKPK",
    price: 2499,
    compareAtPrice: 4499,
    stock: [22, 15, 10, 13],
  },
  {
    key: "crossbody-sling",
    productSlug: "pebbled-crossbody-sling-bag",
    name: "Pebbled Crossbody Sling Bag",
    categorySlug: "accessories-sling-and-crossbody-bags",
    description:
      "A compact camera-style crossbody in pebbled faux leather with a gold-tone zip top, an outer slip pocket and " +
      "an adjustable buckle strap. Sized for a phone, cardholder, keys and lipstick.",
    fabric: null,
    fibreComposition: "Pebbled polyurethane (PU) faux leather",
    careInstructions:
      "Wipe clean with a soft, dry cloth. Do not wash or soak. Keep away from direct heat and sharp objects.",
    patterns: ["solid"],
    occasions: ["everyday", "party"],
    attributes: {
      bagType: "crossbody",
      bagSize: "small",
      material: "faux-leather",
      closure: "zip",
      strapType: ["adjustable-crossbody-strap"],
      laptopFit: "no-laptop-sleeve",
      dimensions: "23 × 7 × 17 cm (W × D × H)",
      capacity: "About 2.5 litres",
      compartments: "1 main compartment, 1 outer slip pocket",
      hardware: "Gold-tone",
    },
    colors: ["Black", "Tan", "Olive", "Cream"],
    skuCode: "SLNG",
    price: 1499,
    compareAtPrice: 2799,
    stock: [24, 18, 11, 14],
  },
  {
    key: "laptop-messenger",
    productSlug: "slim-messenger-laptop-briefcase",
    name: "Slim Messenger Laptop Briefcase",
    categorySlug: "accessories-laptop-bags",
    description:
      "A slim briefcase in cross-grain faux leather with twin top handles, a zip-around opening, a front zip pocket " +
      "for chargers and documents, and a detachable webbing shoulder strap. It takes a laptop up to 15.6 inches.",
    fabric: null,
    fibreComposition: "Polyurethane (PU) faux leather; polyester webbing strap",
    careInstructions:
      "Wipe clean with a soft, damp cloth and air dry. Do not wash or soak. Remove the strap before storing.",
    patterns: ["solid"],
    occasions: ["work"],
    attributes: {
      bagType: "messenger",
      bagSize: "medium",
      material: "faux-leather",
      closure: "zip",
      strapType: ["top-handles", "detachable-shoulder-strap"],
      laptopFit: "15.6-inch",
      dimensions: "40 × 8 × 29 cm (W × D × H)",
      capacity: "About 9 litres; fits a 15.6-inch laptop",
      compartments: "1 main compartment, 1 front zip pocket",
    },
    colors: ["Black", "Brown", "Navy", "Grey"],
    skuCode: "LPTP",
    price: 2799,
    compareAtPrice: 4999,
    stock: [15, 12, 9, 8],
  },
  {
    key: "bifold-wallet",
    productSlug: "classic-bifold-leather-wallet",
    name: "Classic Bifold Leather Wallet",
    categorySlug: "accessories-wallets",
    description:
      "A slim bifold in smooth leather with stitched edges. Inside are eight card slots, two slip pockets and a " +
      "full-length note section, and it folds flat enough for a trouser or jacket pocket.",
    fabric: null,
    fibreComposition: "Leather",
    careInstructions:
      "Wipe with a soft, dry cloth. Keep away from water and direct heat. Condition occasionally with a leather balm.",
    patterns: ["solid"],
    occasions: ["everyday", "work"],
    attributes: {
      bagType: "bifold-wallet",
      bagSize: "mini",
      material: "leather",
      closure: "fold-over",
      dimensions: "11.5 × 2 × 9.5 cm (W × D × H, folded)",
      capacity: "8 cards plus folded notes",
      compartments: "8 card slots, 2 slip pockets, 1 note section",
    },
    colors: ["Black", "Brown", "Tan", "Navy"],
    skuCode: "WLLT",
    price: 899,
    compareAtPrice: 1699,
    stock: [30, 25, 20, 18],
  },
];

const COLOR_CODES = {
  Black: "BLK",
  Tan: "TAN",
  Burgundy: "BUR",
  Beige: "BGE",
  Olive: "OLV",
  Cream: "CRM",
  Navy: "NVY",
  Grey: "GRY",
  Brown: "BRN",
};

// Colour labels in the photo filenames that differ from the colourway name.
// Keys are normalised (lower case, single spaces).
const FILE_COLOUR_ALIASES = {
  "everyday-backpack": { gray: "Grey" },
  "satchel-handbag": { "burgundy beige": "Beige" },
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
    // "Classic Bifold Leather Wallet (bifold-wallet) Black 1 .png": drop the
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
          tags: ["eco-accessories-bags"],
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

/** Upserts Accessories → Bags → 6 product types, all active. */
async function ensureCategories() {
  const rows = taxonomyRows().filter((row) => CATEGORY_SLUGS.has(row.slug));
  if (rows.length !== CATEGORY_SLUGS.size) {
    throw new Error("Accessories → Bags is missing from DEPARTMENTS in catalogue.constants.js");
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

async function seedAccessoriesBags({ apply = false, productsOnly = false, log = console.log } = {}) {
  const { mediaDir, files, assets, unmatched, missing, duplicates } = collectLocalAssets();
  const expected = STYLES.reduce((sum, style) => sum + style.colors.length * VIEWS.length, 0);
  const totalVariants = STYLES.reduce((sum, style) => sum + style.colors.length, 0);

  log(`${apply ? "Applying" : "Dry run"}: Accessories → Bags, ${STYLES.length} products, ${totalVariants} One Size variants.`);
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
  seedAccessoriesBags({
    apply: process.argv.includes("--apply"),
    productsOnly: process.argv.includes("--products-only"),
  })
    .catch((error) => {
      console.error("Accessories Bags import failed:", errorMessage(error));
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
      await require("../src/lib/redis").closeRedis?.();
    });
}

module.exports = { seedAccessoriesBags, collectLocalAssets, STYLES, buildVariantRows };

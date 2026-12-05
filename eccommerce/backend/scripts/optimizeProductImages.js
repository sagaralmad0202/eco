#!/usr/bin/env node

// Make versioned, high-quality WebP card variants for every product image.
// Original files are never overwritten or deleted. Run with --apply to upload
// responsive copies and switch catalogue records to exact source-format copies.
//
//   node scripts/optimizeProductImages.js          preview only
//   node scripts/optimizeProductImages.js --apply  upload + update catalogue

require("dotenv").config();

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");
const prisma = require("../src/lib/prisma");
const env = require("../src/config/env");
const {
  downloadObject,
  getObjectKeyFromPublicUrl,
  getPublicUrl,
  objectExists,
  uploadObject,
} = require("../src/lib/storage");

const APPLY = process.argv.includes("--apply");
const BASE_PUBLIC_DIR = path.resolve(__dirname, "../public");
const CONCURRENCY = 4;
const CACHE_CONTROL = "public, max-age=31536000, immutable";
const IMAGE_PIPELINE_VERSION = "webp-q96-v1";

function localMediaSource(value) {
  if (!env.PUBLIC_API_ORIGIN || !value) return null;

  let url;
  try {
    url = new URL(value, `${env.PUBLIC_API_ORIGIN.replace(/\/+$/, "")}/`);
  } catch {
    return null;
  }

  let apiOrigin;
  try {
    apiOrigin = new URL(env.PUBLIC_API_ORIGIN).origin;
  } catch {
    return null;
  }
  if (url.origin !== apiOrigin) return null;

  const match = url.pathname.match(/^\/media\/(products|uploads)\/(.+)$/);
  if (!match) return null;

  const directory = match[1];
  const relativePath = decodeURIComponent(match[2]).replace(/\\/g, "/");
  const filePath = path.resolve(BASE_PUBLIC_DIR, directory, relativePath);
  if (!filePath.startsWith(`${BASE_PUBLIC_DIR}${path.sep}`)) {
    throw new Error(`Unsafe local image path in catalogue: ${url.pathname}`);
  }

  if (!fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    throw new Error(`Local product image source is missing: ${url.pathname}`);
  }

  return {
    filePath,
    objectKey: `${directory}/${relativePath}`,
  };
}

async function readSource(url) {
  const local = localMediaSource(url);
  if (local) {
    return {
      buffer: fs.readFileSync(local.filePath),
      originalKey: local.objectKey,
    };
  }

  const objectKey = getObjectKeyFromPublicUrl(url);
  if (!objectKey) return null;

  return {
    buffer: await downloadObject(objectKey),
    originalKey: objectKey,
  };
}

function outputKeys(originalKey, buffer, originalWidth) {
  const base = originalKey.replace(/\.[^.]+$/, "");
  const hash = crypto
    .createHash("sha256")
    .update(buffer)
    .update(IMAGE_PIPELINE_VERSION)
    .digest("hex")
    .slice(0, 16);
  const sourceWidth = originalWidth;
  return {
    original: originalKey,
    versionedUrl: `${getPublicUrl(originalKey)}?v=${hash}&w=${sourceWidth}`,
    card: sourceWidth > 400 ? `${base}.${hash}.400w.webp` : null,
    retina: sourceWidth > 800 ? `${base}.${hash}.800w.webp` : null,
    extension: path.extname(originalKey).slice(1).toLowerCase(),
  };
}

async function makeVariants(buffer) {
  const metadata = await sharp(buffer).metadata();
  if (!metadata.width || !metadata.height) {
    throw new Error("Image dimensions could not be read");
  }
  const width = metadata.orientation >= 5 && metadata.orientation <= 8
    ? metadata.height
    : metadata.width;

  const card = width > 400
    ? await sharp(buffer)
        .rotate()
        .resize({ width: 400, withoutEnlargement: true })
        .webp({ quality: 96, effort: 6 })
        .toBuffer()
    : null;
  const retina = width > 800
    ? await sharp(buffer)
        .rotate()
        .resize({ width: 800, withoutEnlargement: true })
        .webp({ quality: 96, effort: 6 })
        .toBuffer()
    : null;

  return { metadata: { ...metadata, width }, full: buffer, card, retina };
}

function addRecord(recordsByUrl, url, type, id) {
  if (!url) return;
  const record = recordsByUrl.get(url) ?? { productIds: [], imageIds: [] };
  const ids = type === "product" ? record.productIds : record.imageIds;
  if (!ids.includes(id)) ids.push(id);
  recordsByUrl.set(url, record);
}

async function loadProductImages() {
  const [products, images] = await Promise.all([
    prisma.product.findMany({
      where: { isActive: true, image: { not: null } },
      select: { id: true, image: true },
    }),
    prisma.productImage.findMany({
      where: { product: { is: { isActive: true } } },
      select: { id: true, url: true },
    }),
  ]);

  const recordsByUrl = new Map();
  for (const product of products) addRecord(recordsByUrl, product.image, "product", product.id);
  for (const image of images) addRecord(recordsByUrl, image.url, "image", image.id);
  return recordsByUrl;
}

async function processImage(url, records, index, total) {
  const source = await readSource(url);
  if (!source) return { url, unsupported: true };

  const variants = await makeVariants(source.buffer);
  const keys = outputKeys(source.originalKey, source.buffer, variants.metadata.width);
  const sizes = {
    source: source.buffer.length,
    full: variants.full.length,
    card: variants.card?.length ?? null,
    retina: variants.retina?.length ?? null,
  };

  if (APPLY) {
    const sourceContentType = {
      png: "image/png",
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      webp: "image/webp",
    }[keys.extension] || "application/octet-stream";
    const uploads = [
      [keys.original, variants.full, sourceContentType],
      ...(variants.card ? [[keys.card, variants.card, "image/webp"]] : []),
      ...(variants.retina ? [[keys.retina, variants.retina, "image/webp"]] : []),
    ];
    for (const [key, body, contentType] of uploads) {
      if (key !== keys.original && await objectExists(key)) continue;
      await uploadObject({
        key,
        body,
        contentType,
        cacheControl: CACHE_CONTROL,
      });
    }
  }

  if (index <= 5 || index % 25 === 0 || index === total) {
    console.log(
      `${APPLY ? "Prepared" : "Preview"} ${index}/${total}: ${variants.metadata.width}×${variants.metadata.height}; source ${sizes.source} B → card ${sizes.card ?? "source"} B, 2× ${sizes.retina ?? "source"} B`,
    );
  }

  return {
    url,
    fullUrl: keys.versionedUrl,
    records,
    sizes,
  };
}

async function updateCatalogue(results) {
  const updates = results.filter((result) => result.fullUrl && result.fullUrl !== result.url);
  const operations = [];

  for (const result of updates) {
    if (result.records.productIds.length) {
      operations.push(
        prisma.product.updateMany({
          where: { id: { in: result.records.productIds }, image: result.url },
          data: { image: result.fullUrl },
        }),
      );
    }
    if (result.records.imageIds.length) {
      operations.push(
        prisma.productImage.updateMany({
          where: { id: { in: result.records.imageIds }, url: result.url },
          data: { url: result.fullUrl },
        }),
      );
    }
  }

  for (let index = 0; index < operations.length; index += 80) {
    await prisma.$transaction(operations.slice(index, index + 80), { timeout: 60000 });
  }
  return updates.length;
}

async function clearCatalogueCaches() {
  try {
    const { delPattern, cacheKeys } = require("../src/lib/cache");
    await Promise.all([
      delPattern(cacheKeys.allProductListsPattern()),
      delPattern(cacheKeys.productWildcard()),
      delPattern(cacheKeys.categoryWildcard()),
    ]);
  } catch {
    // Catalogue cache entries have bounded TTLs if Redis is unavailable.
  }
}

async function optimizeProductImages() {
  const recordsByUrl = await loadProductImages();
  const entries = [...recordsByUrl.entries()];
  if (APPLY && (!env.STORAGE_ACCESS_KEY || !env.STORAGE_SECRET_KEY)) {
    throw new Error("Missing Neon Object Storage credentials in backend .env");
  }

  console.log(`${APPLY ? "Applying" : "Preview only"}: ${entries.length} unique product image URL(s).`);
  console.log("Full-size files stay byte-for-byte unchanged; 400px and 800px card copies use high-quality WebP.");
  if (!APPLY) console.log("No objects or catalogue rows will be changed in preview mode.");

  const results = new Array(entries.length);
  let cursor = 0;
  await Promise.all(
    Array.from({ length: Math.min(CONCURRENCY, entries.length) }, async () => {
      while (cursor < entries.length) {
        const index = cursor++;
        const [url, records] = entries[index];
        results[index] = await processImage(url, records, index + 1, entries.length);
      }
    }),
  );

  const unsupported = results.filter((result) => result.unsupported);
  if (unsupported.length) {
    console.warn(`${unsupported.length} image URL(s) are outside Neon or local product media and were skipped.`);
  }

  const ready = results.filter((result) => result.fullUrl);
  const totals = ready.reduce(
    (sum, result) => {
      sum.original += result.sizes.source;
      sum.card += result.sizes.card ?? result.sizes.source;
      sum.retina += result.sizes.retina ?? result.sizes.source;
      return sum;
    },
    { original: 0, card: 0, retina: 0 },
  );
  console.log(
    `Image payload estimate across ${ready.length} URLs: original ${totals.original} B; card ${totals.card} B; 2× ${totals.retina} B.`,
  );
  if (APPLY) {
    const updatedUrls = await updateCatalogue(ready);
    await clearCatalogueCaches();
    console.log(`Uploaded variants for ${ready.length} URL(s); updated ${updatedUrls} catalogue URL group(s).`);
  } else {
    console.log(`Would optimize ${ready.length} URL(s); ${unsupported.length} unsupported URL(s) skipped.`);
  }
}

if (require.main === module) {
  optimizeProductImages()
    .catch((error) => {
      console.error("Product image optimization failed:", error.code || error.message);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
      await require("../src/lib/redis").closeRedis();
    });
}

module.exports = { localMediaSource, makeVariants, optimizeProductImages, outputKeys };

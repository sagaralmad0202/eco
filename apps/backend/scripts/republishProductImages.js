#!/usr/bin/env node

// Re-upload product photos that were edited locally, under a fresh version
// hash, and point the catalogue at the new URL.
//
// optimizeProductImages.js reads the CURRENT bucket copy for images that
// already live in Neon storage, so a fixed local file never reaches the site
// through it. This script uploads the local file itself.
//
//   node scripts/republishProductImages.js                       preview
//   node scripts/republishProductImages.js --apply               upload + update
//   node scripts/republishProductImages.js --apply a.jpg b.jpg   other files
//
// Files are names inside public/products/women-tops-shirts/.
// Order snapshots (OrderItem.imageUrl) are deliberately left untouched.

require("dotenv").config();

const fs = require("node:fs");
const path = require("node:path");
const prisma = require("../src/lib/prisma");
const env = require("../src/config/env");
const { getObjectKeyFromPublicUrl, uploadObject } = require("../src/lib/storage");
const { makeVariants, outputKeys } = require("./optimizeProductImages");

const APPLY = process.argv.includes("--apply");
const MEDIA_DIR = path.resolve(__dirname, "../public/products/women-tops-shirts");
const CACHE_CONTROL = "public, max-age=31536000, immutable";
const DEFAULT_FILES = [
  "tee-model-charcoal.jpg",
  "tee-model-blush.jpg",
  "tee-model-sky-blue.jpg",
];
const files = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));

const stripQuery = (url) => url.split(/[?#]/, 1)[0];

async function republish(file) {
  const localPath = path.join(MEDIA_DIR, file);
  if (!fs.existsSync(localPath)) throw new Error(`Missing local file: ${localPath}`);

  const suffix = `/women-tops-shirts/${file}`;
  const [products, images] = await Promise.all([
    prisma.product.findMany({ where: { image: { contains: suffix } }, select: { id: true, image: true } }),
    prisma.productImage.findMany({ where: { url: { contains: suffix } }, select: { id: true, url: true } }),
  ]);
  const rows = [
    ...products.map((p) => ({ kind: "product", id: p.id, url: p.image })),
    ...images.map((i) => ({ kind: "image", id: i.id, url: i.url })),
  ].filter((row) => stripQuery(row.url).endsWith(suffix));

  const storageRow = rows.find((row) => getObjectKeyFromPublicUrl(stripQuery(row.url)));
  if (!storageRow) {
    console.log(`${file}: no catalogue row points at Neon storage; nothing to do.`);
    return;
  }
  const key = getObjectKeyFromPublicUrl(stripQuery(storageRow.url));

  const buffer = fs.readFileSync(localPath);
  const variants = await makeVariants(buffer);
  const keys = outputKeys(key, buffer, variants.metadata.width);

  console.log(`${file}: ${rows.length} row(s) → ${keys.versionedUrl}`);
  if (!APPLY) return;

  await uploadObject({ key: keys.original, body: buffer, contentType: "image/jpeg", cacheControl: CACHE_CONTROL });
  if (keys.card) await uploadObject({ key: keys.card, body: variants.card, contentType: "image/webp", cacheControl: CACHE_CONTROL });
  if (keys.retina) await uploadObject({ key: keys.retina, body: variants.retina, contentType: "image/webp", cacheControl: CACHE_CONTROL });

  await prisma.$transaction(
    rows.map((row) =>
      row.kind === "product"
        ? prisma.product.update({ where: { id: row.id }, data: { image: keys.versionedUrl } })
        : prisma.productImage.update({ where: { id: row.id }, data: { url: keys.versionedUrl } }),
    ),
  );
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
    // Cache entries expire on their own TTL if Redis is unavailable.
  }
}

async function main() {
  if (APPLY && (!env.STORAGE_ACCESS_KEY || !env.STORAGE_SECRET_KEY)) {
    throw new Error("Missing Neon Object Storage credentials in backend .env");
  }
  if (!APPLY) console.log("Preview only. Re-run with --apply to upload and update the catalogue.");
  for (const file of files.length ? files : DEFAULT_FILES) await republish(file);
  if (APPLY) {
    await clearCatalogueCaches();
    console.log("Done. Reload the product page.");
  }
}

main()
  .catch((error) => {
    console.error("Republish failed:", error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await require("../src/lib/redis").closeRedis();
  });

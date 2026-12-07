#!/usr/bin/env node

// Upload this product's local gallery to Neon Object Storage and attach the
// resulting URLs to the existing product record.

const fs = require("node:fs");
const path = require("node:path");

const prisma = require("../src/lib/prisma");
const env = require("../src/config/env");
const { objectExists, uploadObject, getPublicUrl } = require("../src/lib/storage");

const PRODUCT_NAME = "Women's High-Rise Cropped Linen-Blend Culottes";
const PRODUCT_SLUG = "womens-high-rise-cropped-linen-culottes";
const STYLE_KEY = "linen-culottes";
const MEDIA_DIR = path.resolve(
  __dirname,
  "../public/products/women-tops-shirts/women - jeans & bottomwear",
);
const COLORS = ["Beige", "Black", "Olive", "Navy"];
const VIEWS = ["front", "back", "side", "detail"];

function normalizeAssetName(value) {
  return String(value)
    .normalize("NFKD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function collectAssets() {
  const files = fs
    .readdirSync(MEDIA_DIR, { withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.png$/i.test(entry.name))
    .map((entry) => entry.name);
  const productPrefix = normalizeAssetName(PRODUCT_NAME);
  const assets = [];

  for (const [colorIndex, color] of COLORS.entries()) {
    const colorSlug = color.toLowerCase();
    for (const [viewIndex, view] of VIEWS.entries()) {
      const suffix = `${normalizeAssetName(color)}${viewIndex + 1}`;
      const matches = files.filter(
        (name) => normalizeAssetName(path.parse(name).name) === `${productPrefix}${suffix}`,
      );
      if (matches.length !== 1) {
        throw new Error(
          `Expected one source image for ${color} ${view}; found ${matches.length}`,
        );
      }

      const filename = matches[0];
      const key = `products/women-jeans-bottomwear/${STYLE_KEY}/${colorSlug}-${view}.png`;
      assets.push({
        color,
        colorIndex,
        view,
        viewIndex,
        sourcePath: path.join(MEDIA_DIR, filename),
        key,
        url: getPublicUrl(key),
      });
    }
  }

  if (assets.length !== 16) {
    throw new Error(`Expected 16 gallery images; found ${assets.length}`);
  }
  return assets;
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
    // Cache expiry is bounded; an unavailable Redis instance must not undo the import.
  }
}

async function uploadAndLinkProductImages() {
  if (!env.STORAGE_ACCESS_KEY || !env.STORAGE_SECRET_KEY || !env.STORAGE_BUCKET) {
    throw new Error("Neon Object Storage credentials and bucket must be configured");
  }

  const assets = collectAssets();
  const product = await prisma.product.findUnique({
    where: { slug: PRODUCT_SLUG },
    select: { id: true },
  });
  if (!product) throw new Error(`Product not found: ${PRODUCT_SLUG}`);

  const alreadyPresent = await Promise.all(
    assets.map((asset) => objectExists(asset.key)),
  );
  let uploaded = 0;
  let reused = 0;
  await Promise.all(
    assets.map(async (asset, index) => {
      if (alreadyPresent[index]) {
        reused += 1;
        return;
      }
      await uploadObject({
        key: asset.key,
        body: fs.readFileSync(asset.sourcePath),
        contentType: "image/png",
        cacheControl: "public, max-age=31536000, immutable",
      });
      uploaded += 1;
    }),
  );

  await prisma.$transaction(async (tx) => {
    await tx.product.update({
      where: { id: product.id },
      data: { image: assets[0].url },
    });

    for (const asset of assets) {
      const imageData = {
        url: asset.url,
        alt: `${PRODUCT_NAME} — ${asset.color} (${asset.view})`,
        position: asset.colorIndex * VIEWS.length + asset.viewIndex,
        colorName: asset.color,
      };
      const existing = await tx.productImage.findFirst({
        where: { productId: product.id, url: asset.url },
        select: { id: true },
      });
      if (existing) {
        await tx.productImage.update({ where: { id: existing.id }, data: imageData });
      } else {
        await tx.productImage.create({ data: { productId: product.id, ...imageData } });
      }
    }
  }, { maxWait: 20000, timeout: 120000 });

  await clearCatalogueCaches();
  console.log(
    `Complete: ${uploaded} uploaded, ${reused} already present, ${assets.length} gallery images linked for ${PRODUCT_SLUG}.`,
  );
}

if (require.main === module) {
  uploadAndLinkProductImages()
    .catch((error) => {
      console.error("Culottes image upload failed:", error.code || error.message);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
      await require("../src/lib/redis").closeRedis();
    });
}

module.exports = { collectAssets, uploadAndLinkProductImages };

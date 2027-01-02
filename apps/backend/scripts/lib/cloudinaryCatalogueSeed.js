// Shared engine for the studio-photo catalogue seeds (Men → Indian Wear,
// Men → Jeans & Bottomwear, ...). Each seed script supplies a config; this
// module matches the local PNGs, uploads them to Cloudinary and upserts the
// products, variants and gallery rows.
//
// Photos are named "<style-key>-<colour-slug>-<view>.png", view one of
// front | back | side | detail, e.g. "silk-sherwani-midnight-navy-front.png".
// Each is uploaded as
//   <cloudinaryFolder>/<style-key>/<colour-slug>-<view>-<md5:8>
// The content hash in the public id makes uploads idempotent (same file → same
// asset) and lets a re-shoot be published without overwriting the old asset.
//
// Safe to re-run:
// - Uploads use overwrite:false and are verified byte-for-byte (etag = MD5) and
//   by a HEAD request on the delivery URL.
// - Products are keyed by slug and variants by SKU. Existing variants keep
//   their stock.
// - A gallery row is keyed by product + "<style-key>/<colour-slug>-<view>", so
//   a re-shoot updates the existing row in place instead of adding a second one.
// - Nothing is ever deleted, on Cloudinary or in the database.

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

const cloudinary = require("cloudinary").v2;
const prisma = require("../../src/lib/prisma");
const { taxonomyRows } = require("../../src/config/catalogue.constants");
const { colorFamilyForShade, sizeSortKey } = require("../../src/utils/catalogue");

const VIEWS = ["front", "back", "side", "detail"];
const MAX_ATTEMPTS = 4;
const DEFAULT_STOCK = 10;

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

function md5(buffer) {
  return crypto.createHash("md5").update(buffer).digest("hex");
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

// ------------------------------------------------------------ cloudinary

function configureCloudinary() {
  const hasUrl = Boolean(process.env.CLOUDINARY_URL);
  const hasParts = ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"].every(
    (name) => process.env[name],
  );
  if (!hasUrl && !hasParts) {
    throw new Error(
      "Cloudinary credentials are not set. Add CLOUDINARY_URL, or CLOUDINARY_CLOUD_NAME, " +
        "CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET, to apps/backend/.env.",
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

// ---------------------------------------------------------------- seeder

/**
 * @param {object} cfg
 * @param {string} cfg.label             human name, e.g. "Men Indian Wear"
 * @param {string} cfg.mediaDir          folder holding the PNGs
 * @param {string} cfg.cloudinaryFolder  e.g. "products/men-indian-wear"
 * @param {string} cfg.stateFile         JSON file recording verified uploads
 * @param {string} cfg.tag               Cloudinary tag
 * @param {string[]} cfg.categorySlugs   taxonomy slugs to upsert (parents first)
 * @param {object[]} cfg.styles          product definitions
 * @param {Record<string,string>} cfg.colorCodes  colour → 3-letter SKU code
 * @param {string[]} [cfg.ignoreFilePrefixes]    photos to skip (retired styles)
 */
function createCatalogueSeeder(cfg) {
  const categorySlugs = new Set(cfg.categorySlugs);
  const views = cfg.views ?? VIEWS;
  const styleIndex = (key) => cfg.styles.findIndex((s) => s.key === key);

  function readState() {
    try {
      return JSON.parse(fs.readFileSync(cfg.stateFile, "utf8"));
    } catch {
      return { assets: {} };
    }
  }

  function writeState(state) {
    fs.mkdirSync(path.dirname(cfg.stateFile), { recursive: true });
    fs.writeFileSync(cfg.stateFile, `${JSON.stringify(state, null, 2)}\n`);
  }

  /** Maps every expected photo to its file; reports missing and extra files. */
  function collectLocalAssets() {
    if (!fs.existsSync(cfg.mediaDir)) throw new Error(`Image folder not found: ${cfg.mediaDir}`);
    const entries = (
      cfg.subDirs
        ? cfg.subDirs.flatMap((sub) => {
            const dir = path.join(cfg.mediaDir, sub);
            if (!fs.existsSync(dir)) return [];
            return fs
              .readdirSync(dir, { withFileTypes: true })
              .filter((entry) => entry.isFile() && /\.png$/i.test(entry.name))
              .map((entry) => ({ name: entry.name, sourcePath: path.join(dir, entry.name) }));
          })
        : fs
            .readdirSync(cfg.mediaDir, { withFileTypes: true, recursive: Boolean(cfg.recursive) })
            .filter((entry) => entry.isFile() && /\.png$/i.test(entry.name))
            .map((entry) => {
              const parent = entry.parentPath || cfg.mediaDir;
              const sourcePath = path.join(parent, entry.name);
              return { name: entry.name, sourcePath };
            })
    ).filter(({ name }) => !(cfg.ignoreFilePrefixes ?? []).some((prefix) => name.toLowerCase().startsWith(prefix)));
    const files = entries.map((e) => e.name);
    const byName = new Map(entries.map((e) => [e.name.toLowerCase(), e]));
    const used = new Set();
    const assets = [];
    const missing = [];

    for (const style of cfg.styles) {
      style.colors.forEach((color, colorIndex) => {
        const colorSlug = slugify(color);
        views.forEach((view, viewIndex) => {
          const expected = `${style.key}-${colorSlug}-${view}.png`;
          const found = byName.get(expected);
          if (!found) {
            missing.push(expected);
            return;
          }
          const { name: file, sourcePath } = found;
          used.add(file);
          const hash = md5(fs.readFileSync(sourcePath));
          const basePublicId = `${cfg.cloudinaryFolder}/${style.key}/${colorSlug}-${view}`;
          assets.push({
            file,
            sourcePath,
            md5: hash,
            styleKey: style.key,
            color,
            colorSlug,
            colorIndex,
            view,
            viewIndex,
            folder: `${cfg.cloudinaryFolder}/${style.key}`,
            basePublicId,
            publicId: `${basePublicId}-${hash.slice(0, 8)}`,
          });
        });
      });
    }

    const unmatched = files.filter((file) => !used.has(file));
    assets.sort(
      (a, b) =>
        styleIndex(a.styleKey) - styleIndex(b.styleKey) || a.colorIndex - b.colorIndex || a.viewIndex - b.viewIndex,
    );
    return { files, assets, unmatched, missing };
  }

  async function uploadAssets(assets, { log, concurrency = 3 }) {
    const cloudName = configureCloudinary();
    const folderMode = await cloudinaryFolderMode();
    const state = readState();
    let uploaded = 0;
    let reused = 0;
    const failed = [];

    log(`Cloudinary: cloud "${cloudName}", ${folderMode} folders, ${concurrency} uploads at a time.`);

    await mapLimit(assets, concurrency, async (asset) => {
      const known = state.assets[asset.publicId];
      if (known?.status === "verified" && known.md5 === asset.md5) {
        Object.assign(asset, { secureUrl: known.secureUrl, assetId: known.assetId });
        reused += 1;
        return;
      }

      const buffer = fs.readFileSync(asset.sourcePath);
      if (md5(buffer) !== asset.md5) {
        failed.push(`${asset.file}: file changed while the import was running`);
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
            tags: [cfg.tag],
            context: { source_md5: asset.md5, view: asset.view, colour: asset.color },
            timeout: 300000,
          };
          if (folderMode === "dynamic") {
            options.asset_folder = asset.folder;
            options.use_asset_folder_as_public_id_prefix = false;
          }
          const res = await uploadBuffer(buffer, options);
          if (res.etag !== asset.md5) {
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
          bytes: buffer.length,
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
      if (known?.status === "verified" && known.md5 === asset.md5) {
        Object.assign(asset, { secureUrl: known.secureUrl, assetId: known.assetId });
      } else {
        missing.push(asset.file);
      }
    }
    if (missing.length) {
      throw new Error(`${missing.length} image(s) have not been uploaded yet; run with --apply first.`);
    }
  }

  async function ensureCategories() {
    const rows = taxonomyRows().filter((row) => categorySlugs.has(row.slug));
    const absent = [...categorySlugs].filter((slug) => !rows.some((row) => row.slug === slug));
    if (absent.length) throw new Error(`Not in catalogue.constants.js: ${absent.join(", ")}`);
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
      const colorCode = cfg.colorCodes[color];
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
          ...(style.careInstructions !== undefined ? { careInstructions: style.careInstructions } : {}),
          ...(style.sizeChart !== undefined ? { sizeChart: style.sizeChart } : {}),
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
            position: asset.colorIndex * views.length + asset.viewIndex,
            colorName: asset.color,
          };
          // Same slot: this exact upload, or an earlier shoot of the same
          // colour + view (base id, with or without a hash suffix).
          const existingImage =
            (await tx.productImage.findFirst({
              where: { productId: product.id, cloudinaryPublicId: asset.publicId },
              select: { id: true },
            })) ??
            (await tx.productImage.findFirst({
              where: {
                productId: product.id,
                OR: [
                  { cloudinaryPublicId: asset.basePublicId },
                  { cloudinaryPublicId: { startsWith: `${asset.basePublicId}-` } },
                ],
              },
              select: { id: true },
            }));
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

        const imageRows = await tx.productImage.count({ where: { productId: product.id } });
        return {
          created: !existing,
          variantsCreated: created.count,
          variantsTotal: variants.length,
          imagesCreated,
          imagesUpdated,
          imageRows,
        };
      },
      { maxWait: 20000, timeout: 60000 },
    );
  }

  async function clearCatalogueCaches(log) {
    try {
      const { delPattern, cacheKeys } = require("../../src/lib/cache");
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

  async function run({ apply = false, productsOnly = false, log = console.log } = {}) {
    const { files, assets, unmatched, missing } = collectLocalAssets();
    const expected = cfg.styles.reduce((sum, style) => sum + style.colors.length * views.length, 0);
    const totalVariants = cfg.styles.reduce((sum, style) => sum + style.colors.length * style.sizes.length, 0);

    log(`${cfg.label} — ${apply ? "applying" : "dry run"}: ${cfg.styles.length} products, ${totalVariants} variants.`);
    log(`Images: ${files.length} PNG(s) in ${cfg.mediaDir}, ${assets.length}/${expected} matched.`);
    for (const style of cfg.styles) {
      const count = assets.filter((asset) => asset.styleKey === style.key).length;
      log(
        `  ${style.key} → ${style.categorySlug} (${style.productSlug}): ${style.colors.join(", ")} × ` +
          `${style.sizes.join("/")}; ₹${style.price} (MRP ₹${style.compareAtPrice}); ${count}/${style.colors.length * views.length} photos`,
      );
      for (const color of style.colors) {
        const mapped = colorFamilyForShade(color);
        if (!mapped.confident) log(`    ! ${color}: no confident colour family`);
        if (!cfg.colorCodes[color]) log(`    ! ${color}: no SKU colour code`);
      }
    }
    if (unmatched.length) log(`Unmatched files:\n  ${unmatched.join("\n  ")}`);
    if (missing.length) log(`Missing photos:\n  ${missing.join("\n  ")}`);

    if (unmatched.length || missing.length || assets.length !== expected) {
      throw new Error("Image set is incomplete or ambiguous; nothing was uploaded or written.");
    }
    // Throws on any colour without a family or SKU code.
    for (const style of cfg.styles) buildVariantRows("dry-run", style);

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
    for (const style of cfg.styles) {
      const categoryId = categoryIds.get(style.categorySlug);
      if (!categoryId) throw new Error(`Category not found: ${style.categorySlug}`);
      const result = await importProduct(style, assets, categoryId, publishedAt);
      totals[result.created ? "productsCreated" : "productsUpdated"] += 1;
      totals.variantsCreated += result.variantsCreated;
      totals.imagesCreated += result.imagesCreated;
      totals.imagesUpdated += result.imagesUpdated;
      const extra = result.imageRows - style.colors.length * views.length;
      log(
        `  ${style.name}: ${result.created ? "created" : "updated"}, ${result.variantsCreated} new variant(s), ` +
          `${result.imagesCreated} new + ${result.imagesUpdated} updated image row(s)` +
          (extra > 0 ? ` — NOTE ${extra} older gallery row(s) remain on this product` : ""),
      );
    }

    await clearCatalogueCaches(log);
    log(
      `Complete: ${totals.productsCreated} products created, ${totals.productsUpdated} updated, ` +
        `${totals.variantsCreated} variants created, ${totals.imagesCreated + totals.imagesUpdated} product_images rows linked.`,
    );
    return { ...upload, ...totals };
  }

  function main() {
    run({ apply: process.argv.includes("--apply"), productsOnly: process.argv.includes("--products-only") })
      .catch((error) => {
        console.error(`${cfg.label} import failed:`, errorMessage(error));
        process.exitCode = 1;
      })
      .finally(async () => {
        await prisma.$disconnect();
        await require("../../src/lib/redis").closeRedis?.();
      });
  }

  return { run, main, collectLocalAssets, buildVariantRows };
}

module.exports = { createCatalogueSeeder, VIEWS, slugify };

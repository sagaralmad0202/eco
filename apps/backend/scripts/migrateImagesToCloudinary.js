#!/usr/bin/env node

/**
 * Copy catalogue images to Cloudinary, then point the database at the copies.
 *
 * Each step is separate, safe to re-run, and never deletes anything:
 *
 *   node scripts/migrateImagesToCloudinary.js plan       read the DB + sources, write the manifest (no uploads, no writes)
 *   node scripts/migrateImagesToCloudinary.js check      confirm the Cloudinary credentials work (prints the cloud name only)
 *   node scripts/migrateImagesToCloudinary.js upload     upload + verify pending images (no DB writes)
 *   node scripts/migrateImagesToCloudinary.js apply      switch DB rows of verified images to their Cloudinary URL,
 *                                                        and record public_id + asset_id on the same row
 *   node scripts/migrateImagesToCloudinary.js apply --dry-run   check every planned row still holds its old URL (no writes)
 *   node scripts/migrateImagesToCloudinary.js rollback   switch rows back to their old URL
 *   node scripts/migrateImagesToCloudinary.js report     summarise progress
 *
 * Selection flags for upload / apply / rollback:
 *   --test         only the 5-image test batch chosen by `plan`
 *   --limit N      at most N images
 *   --ids a,b      only these asset ids (= Cloudinary public ids)
 *   --all          rollback: every applied row
 *   --concurrency N  parallel uploads (default 4)
 *
 * Guarantees:
 * - Sources (Neon storage, local files, Unsplash) are only read.
 * - Uploads use overwrite:false. An existing Cloudinary asset is accepted only if
 *   its MD5 matches the source; otherwise it is reported as a conflict, untouched.
 * - A row is updated only if it still holds the exact old URL it had at plan time,
 *   with a raw UPDATE (no updatedAt bump, no other columns touched).
 * - Every row change is recorded in rollback.jsonl before it is made.
 * - Credentials come from CLOUDINARY_URL or CLOUDINARY_CLOUD_NAME/API_KEY/API_SECRET
 *   and are never printed or logged.
 */

require("dotenv").config();

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const cloudinary = require("cloudinary").v2;
const prisma = require("../src/lib/prisma");
const { getObjectKeyFromPublicUrl, getPublicUrl } = require("../src/lib/storage");

const DATA_DIR = path.resolve(__dirname, "data/cloudinary-migration");
const FILES = {
  manifest: path.join(DATA_DIR, "manifest.json"),
  state: path.join(DATA_DIR, "state.json"),
  log: path.join(DATA_DIR, "migration.log.jsonl"),
  rollback: path.join(DATA_DIR, "rollback.jsonl"),
};
const PUBLIC_DIR = path.resolve(__dirname, "../public");
const MAX_ATTEMPTS = 3;
const TEST_BATCH_SIZE = 5;

// A table or column name cannot be a bound parameter, so this script builds its
// SQL from the two fixed maps below. Every value is still a bound parameter.
/* eslint-disable no-restricted-properties */

/** Every column that holds an image URL. Raw SQL names, fixed here and never taken from input. */
const COLUMNS = {
  "product_images.url": { table: "product_images", column: "url" },
  "products.image": { table: "products", column: "image" },
  "order_items.imageUrl": { table: "order_items", column: '"imageUrl"' },
  "users.avatarUrl": { table: "users", column: '"avatarUrl"' },
};
/** Added by migration 20261207120000_add_cloudinary_ids: one pair per table, describing that row's image. */
const ID_COLUMNS = { publicId: '"cloudinaryPublicId"', assetId: '"cloudinaryAssetId"' };

async function idColumnsExist() {
  const rows = await prisma.$queryRawUnsafe(
    `SELECT table_name, column_name FROM information_schema.columns
     WHERE table_schema = 'public' AND column_name IN ('cloudinaryPublicId', 'cloudinaryAssetId')
       AND table_name IN ('product_images', 'products', 'order_items', 'users')`,
  );
  return rows.length === 8;
}

// ---------------------------------------------------------------- utilities

const args = process.argv.slice(2);
const command = args[0] && !args[0].startsWith("--") ? args[0] : "plan";
const flag = (name) => args.includes(`--${name}`);
const option = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};

const md5 = (buffer) => crypto.createHash("md5").update(buffer).digest("hex");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function readJson(file, fallback) {
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : fallback;
}

/** Write via a temp file + rename, so an interrupted run never leaves half a file. */
function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`);
  fs.renameSync(tmp, file);
}

function appendLine(file, entry) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, `${JSON.stringify({ at: new Date().toISOString(), ...entry })}\n`);
}

const log = (entry) => appendLine(FILES.log, entry);

async function mapLimit(items, limit, worker) {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) {
        const index = next++;
        await worker(items[index], index);
      }
    }),
  );
}

async function withRetry(label, task) {
  let lastError;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      return await task(attempt);
    } catch (error) {
      lastError = error;
      if (error.permanent || attempt === MAX_ATTEMPTS) break;
      const wait = 1000 * 3 ** (attempt - 1);
      log({ event: "retry", label, attempt, error: errorMessage(error), waitMs: wait });
      await sleep(wait);
    }
  }
  throw lastError;
}

/** Error text without anything that could carry a credential. */
function errorMessage(error) {
  const text = error?.error?.message || error?.message || String(error);
  return text.replace(/(api_secret|api_key|signature)=[^&\s]+/gi, "$1=[redacted]");
}

async function fetchBuffer(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!response.ok) {
    const error = new Error(`GET ${url} -> ${response.status}`);
    error.permanent = response.status === 404 || response.status === 410;
    throw error;
  }
  return {
    buffer: Buffer.from(await response.arrayBuffer()),
    contentType: response.headers.get("content-type") || "",
  };
}

async function head(url) {
  const response = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(30000) });
  return {
    status: response.status,
    etag: (response.headers.get("etag") || "").replace(/"/g, ""),
    bytes: Number(response.headers.get("content-length")) || null,
    contentType: response.headers.get("content-type") || "",
  };
}

const slugPart = (value) =>
  value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/['’]/g, "")
    .replace(/[^A-Za-z0-9_-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();

const withoutExtension = (value) => value.replace(/\.[A-Za-z0-9]+$/, "");

// -------------------------------------------------------------- Cloudinary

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

// ------------------------------------------------------------------- plan

async function readImageRows() {
  const [products, images, orderItems, users] = await Promise.all([
    prisma.product.findMany({
      where: { image: { not: null } },
      select: { id: true, slug: true, isActive: true, retiredAt: true, image: true },
    }),
    prisma.productImage.findMany({
      select: { id: true, url: true, position: true, colorName: true, product: { select: { id: true, slug: true, isActive: true, retiredAt: true } } },
    }),
    prisma.orderItem.findMany({
      where: { imageUrl: { not: null } },
      select: { id: true, imageUrl: true, productName: true, order: { select: { id: true, orderNumber: true } } },
    }),
    prisma.user.findMany({ where: { avatarUrl: { not: null } }, select: { id: true, avatarUrl: true } }),
  ]);

  const live = (p) => p.isActive && !p.retiredAt;
  return [
    ...products.map((p) => ({
      field: "products.image", rowId: p.id, url: p.image,
      context: { product: p.slug, productId: p.id, active: live(p), role: "main image" },
    })),
    ...images.map((i) => ({
      field: "product_images.url", rowId: i.id, url: i.url,
      context: { product: i.product.slug, productId: i.product.id, active: live(i.product), position: i.position, colorName: i.colorName },
    })),
    ...orderItems.map((o) => ({
      field: "order_items.imageUrl", rowId: o.id, url: o.imageUrl,
      context: { orderNumber: o.order.orderNumber, orderId: o.order.id, productName: o.productName },
    })),
    ...users.map((u) => ({ field: "users.avatarUrl", rowId: u.id, url: u.avatarUrl, context: { userId: u.id } })),
  ];
}

/** Works out where a stored URL's bytes really live. */
function classify(url) {
  if (/^https?:\/\/res\.cloudinary\.com\//i.test(url)) return { kind: "cloudinary" };
  const storageKey = getObjectKeyFromPublicUrl(url);
  if (storageKey) return { kind: "neon", key: storageKey, sourceUrl: getPublicUrl(storageKey) };
  if (url.startsWith("/media/")) {
    const relative = decodeURIComponent(url.slice("/media/".length).split(/[?#]/, 1)[0]);
    const file = path.resolve(PUBLIC_DIR, relative);
    if (!file.startsWith(`${PUBLIC_DIR}${path.sep}`)) return { kind: "invalid", reason: "path escapes public/" };
    return { kind: "local", relative, file };
  }
  let host;
  try {
    host = new URL(url).host;
  } catch {
    return { kind: "invalid", reason: "not a URL" };
  }
  if (host === "images.unsplash.com") return { kind: "unsplash", sourceUrl: url };
  if (/(^|\.)googleusercontent\.com$/.test(host)) return { kind: "skip", reason: "Google account photo, stays with Google" };
  return { kind: "skip", reason: `unknown host ${host}` };
}

function publicIdFor(source, fields) {
  if (source.kind === "neon") {
    // Avatars were stored under uploads/; give them the users/ folder the brief asks for.
    if (fields.every((f) => f === "users.avatarUrl")) return `users/avatars/${slugPart(withoutExtension(path.basename(source.key)))}`;
    return withoutExtension(source.key).split("/").map(slugPart).join("/");
  }
  if (source.kind === "local") {
    return withoutExtension(source.relative).split("/").map(slugPart).join("/");
  }
  if (source.kind === "unsplash") {
    const photo = new URL(source.sourceUrl).pathname.split("/").filter(Boolean).pop();
    return `products/stock/unsplash-${slugPart(photo)}`;
  }
  throw new Error(`No public id rule for ${source.kind}`);
}

async function plan() {
  const rows = await readImageRows();
  const skipped = [];
  const alreadyCloudinary = [];
  const sources = new Map(); // source identity -> { source, rows }

  for (const row of rows) {
    const source = classify(row.url);
    if (source.kind === "cloudinary") alreadyCloudinary.push(row);
    else if (source.kind === "skip" || source.kind === "invalid") skipped.push({ ...row, reason: source.reason });
    else {
      const identity = source.kind === "local" ? `local:${source.relative}` : `${source.kind}:${source.sourceUrl}`;
      if (!sources.has(identity)) sources.set(identity, { source, rows: [] });
      sources.get(identity).rows.push(row);
    }
  }

  // Fingerprint every source. Neon returns the object's MD5 as its ETag; local files
  // and Unsplash photos are read and hashed.
  const entries = [...sources.values()];
  await mapLimit(entries, 4, async (entry) => {
    const { source } = entry;
    try {
      if (source.kind === "neon") {
        const info = await withRetry(source.key, () => head(source.sourceUrl));
        if (info.status !== 200) {
          throw Object.assign(new Error(`HEAD ${source.sourceUrl} -> ${info.status}`), { permanent: [404, 410].includes(info.status) });
        }
        if (!/^[a-f0-9]{32}$/.test(info.etag)) throw new Error(`ETag is not an MD5 (${info.etag})`);
        Object.assign(entry, { md5: info.etag, bytes: info.bytes, contentType: info.contentType });
      } else if (source.kind === "local") {
        if (!fs.existsSync(source.file)) throw new Error("file missing");
        const buffer = fs.readFileSync(source.file);
        Object.assign(entry, { md5: md5(buffer), bytes: buffer.length });
      } else {
        const { buffer, contentType } = await withRetry(source.sourceUrl, () => fetchBuffer(source.sourceUrl));
        if (!contentType.startsWith("image/")) throw new Error(`not an image (${contentType})`);
        Object.assign(entry, { md5: md5(buffer), bytes: buffer.length, contentType });
      }
    } catch (error) {
      entry.error = errorMessage(error);
      entry.permanent = Boolean(error.permanent);
    }
  });

  // Only a definite 404/410 counts as broken. Anything else (timeouts, resets) means the
  // source could not be checked, so stop rather than write a plan that silently drops images.
  const unchecked = entries.filter((e) => e.error && !e.permanent);
  if (unchecked.length > 0) {
    log({ event: "plan-aborted", unchecked: unchecked.map((e) => ({ source: e.source.sourceUrl || e.source.relative, error: e.error })) });
    throw new Error(
      `${unchecked.length} source(s) could not be checked (e.g. ${unchecked[0].error}). ` +
        "No manifest was written. Run `plan` again when the connection is stable.",
    );
  }
  const broken = entries.filter((e) => e.error);
  for (const entry of broken) {
    for (const row of entry.rows) skipped.push({ ...row, reason: `source unreachable: ${entry.error}` });
  }

  // One asset per distinct content. Prefer the Neon copy, which is what the site serves.
  const rank = { neon: 0, local: 1, unsplash: 2 };
  const byContent = new Map();
  for (const entry of entries.filter((e) => !e.error).sort((a, b) => rank[a.source.kind] - rank[b.source.kind])) {
    if (!byContent.has(entry.md5)) byContent.set(entry.md5, { ...entry, rows: [...entry.rows], alsoAt: [] });
    else {
      const asset = byContent.get(entry.md5);
      asset.rows.push(...entry.rows);
      asset.alsoAt.push(entry.source.kind === "local" ? `/media/${entry.source.relative}` : entry.source.sourceUrl);
    }
  }

  const assets = [];
  const usedIds = new Map();
  for (const asset of byContent.values()) {
    let publicId = publicIdFor(asset.source, asset.rows.map((r) => r.field));
    if (usedIds.has(publicId)) publicId = `${publicId}-${asset.md5.slice(0, 8)}`;
    usedIds.set(publicId, asset.md5);
    assets.push({
      id: publicId,
      publicId,
      folder: path.posix.dirname(publicId),
      source: asset.source.kind === "local"
        ? { kind: "local", path: `public/${asset.source.relative}` }
        : { kind: asset.source.kind, url: asset.source.sourceUrl, key: asset.source.key },
      alsoAt: asset.alsoAt,
      md5: asset.md5,
      bytes: asset.bytes,
      rows: asset.rows.map(({ field, rowId, url, context }) => ({ field, rowId, oldUrl: url, context })),
    });
  }
  assets.sort((a, b) => a.id.localeCompare(b.id));

  const manifest = {
    createdAt: new Date().toISOString(),
    testBatch: chooseTestBatch(assets),
    summary: {
      rowsWithImages: rows.length,
      rowsToMigrate: assets.reduce((n, a) => n + a.rows.length, 0),
      rowsAlreadyOnCloudinary: alreadyCloudinary.length,
      rowsSkipped: skipped.length,
      uniqueImagesToUpload: assets.length,
      bySource: assets.reduce((acc, a) => ({ ...acc, [a.source.kind]: (acc[a.source.kind] || 0) + 1 }), {}),
      byField: assets.flatMap((a) => a.rows).reduce((acc, r) => ({ ...acc, [r.field]: (acc[r.field] || 0) + 1 }), {}),
      totalMegabytes: Number((assets.reduce((n, a) => n + (a.bytes || 0), 0) / 1e6).toFixed(1)),
    },
    assets,
    skipped: skipped.map(({ field, rowId, url, context, reason }) => ({ field, rowId, url, context, reason })),
  };
  writeJson(FILES.manifest, manifest);
  log({ event: "plan", ...manifest.summary });
  printPlan(manifest);
}

/**
 * Five Neon storage images that between them touch every kind of row: a product's main
 * photo, a gallery photo, order snapshots (including one that pointed at a local /media
 * copy of the same file) and a user avatar.
 */
function chooseTestBatch(assets) {
  const picked = [];
  const take = (predicate) => {
    const asset = assets.find((a) => !picked.includes(a.id) && predicate(a));
    if (asset) picked.push(asset.id);
  };
  const isActiveProduct = (a) => a.rows.some((r) => r.context.active);
  const fields = (a) => new Set(a.rows.map((r) => r.field));
  take((a) => a.source.kind === "neon" && fields(a).has("products.image") && fields(a).has("order_items.imageUrl") && isActiveProduct(a));
  take((a) => a.source.kind === "neon" && fields(a).has("product_images.url") && isActiveProduct(a) && a.rows.length === 1);
  take((a) => a.source.kind === "neon" && a.alsoAt.some((u) => u.startsWith("/media/")) && fields(a).has("order_items.imageUrl"));
  take((a) => a.source.kind === "neon" && a.source.key.startsWith("products/women-jeans-bottomwear/") && isActiveProduct(a));
  take((a) => a.source.kind === "neon" && fields(a).has("users.avatarUrl"));
  while (picked.length < TEST_BATCH_SIZE) take((a) => a.source.kind === "neon");
  return picked;
}

function printPlan(manifest) {
  const { summary } = manifest;
  console.log("\nMigration plan (nothing uploaded, nothing written to the database)\n");
  console.log(summary);
  const reasons = manifest.skipped.reduce((acc, s) => ({ ...acc, [s.reason]: (acc[s.reason] || 0) + 1 }), {});
  console.log("\nRows left as they are:", reasons);
  console.log("\nTest batch:");
  for (const id of manifest.testBatch) {
    const asset = manifest.assets.find((a) => a.id === id);
    const where = asset.rows.map((r) => `${r.field}${r.context.product ? ` (${r.context.product})` : r.context.orderNumber ? ` (order ${r.context.orderNumber})` : ""}`);
    console.log(`  ${asset.id}  [${asset.source.kind}, ${(asset.bytes / 1024).toFixed(0)} KB]`);
    console.log(`     from ${asset.source.url || asset.source.path}`);
    console.log(`     rows: ${where.join("; ")}`);
  }
  console.log(`\nManifest: ${path.relative(process.cwd(), FILES.manifest)}`);
}

// -------------------------------------------------------------- selection

function loadManifest() {
  const manifest = readJson(FILES.manifest, null);
  if (!manifest) throw new Error("No manifest yet. Run `plan` first.");
  return manifest;
}

function select(manifest, eligible) {
  let assets = manifest.assets.filter(eligible);
  if (flag("test")) assets = assets.filter((a) => manifest.testBatch.includes(a.id));
  const ids = option("ids");
  if (ids) {
    const wanted = new Set(ids.split(",").map((s) => s.trim()));
    assets = assets.filter((a) => wanted.has(a.id));
  }
  const limit = Number(option("limit"));
  if (Number.isFinite(limit) && limit > 0) assets = assets.slice(0, limit);
  return assets;
}

// ----------------------------------------------------------------- check

async function check() {
  const cloudName = configureCloudinary();
  const ping = await cloudinary.api.ping();
  const folderMode = await cloudinaryFolderMode();
  console.log(`Cloudinary credentials work. Cloud: ${cloudName}, status: ${ping.status}, folder mode: ${folderMode}`);
  log({ event: "check", cloudName, status: ping.status, folderMode });
}

// ----------------------------------------------------------------- upload

async function readSource(asset) {
  if (asset.source.kind === "local") return fs.readFileSync(path.resolve(__dirname, "..", asset.source.path));
  return (await fetchBuffer(asset.source.url)).buffer;
}

/**
 * The copy is served publicly with the original's size. Byte-for-byte identity is
 * already proven by Cloudinary's etag (the MD5 of what it stored) matching the source.
 */
async function verifyDelivery(secureUrl, expectedBytes) {
  const info = await head(secureUrl);
  if (info.status !== 200) throw new Error(`Cloudinary URL returned ${info.status}`);
  if (!info.contentType.startsWith("image/")) throw new Error(`delivery is not an image (${info.contentType})`);
  if (expectedBytes && info.bytes && info.bytes !== expectedBytes) {
    throw new Error(`delivered ${info.bytes} bytes, expected ${expectedBytes}`);
  }
  return { deliveredBytes: info.bytes };
}

async function upload() {
  const manifest = loadManifest();
  const cloudName = configureCloudinary();
  const folderMode = await cloudinaryFolderMode();
  const state = readJson(FILES.state, { assets: {} });
  const assets = select(manifest, (a) => state.assets[a.id]?.status !== "verified");
  const concurrency = Number(option("concurrency")) || 4;
  console.log(`Uploading ${assets.length} image(s) to cloud "${cloudName}" (${folderMode} folders), ${concurrency} at a time.`);

  const saveState = () => writeJson(FILES.state, state);
  let done = 0;

  await mapLimit(assets, concurrency, async (asset) => {
    const record = (state.assets[asset.id] ||= { attempts: 0 });
    try {
      const result = await withRetry(asset.id, async () => {
        record.attempts += 1;
        const options = {
          public_id: asset.publicId,
          resource_type: "image",
          overwrite: false,
          unique_filename: false,
          use_filename: false,
          tags: ["eco-migration"],
          context: { source_md5: asset.md5 },
        };
        if (folderMode === "dynamic") {
          options.asset_folder = asset.folder;
          options.use_asset_folder_as_public_id_prefix = false;
        }
        let uploaded;
        if (asset.source.kind === "neon") {
          // Cloudinary fetches the public Neon object itself, so the bytes never pass
          // through this machine. The etag check below proves it got the exact original.
          uploaded = await cloudinary.uploader.upload(asset.source.url, { ...options, timeout: 120000 });
        } else {
          const buffer = await readSource(asset);
          const sourceMd5 = md5(buffer);
          if (sourceMd5 !== asset.md5) {
            throw Object.assign(new Error(`source changed since plan (md5 ${sourceMd5} != ${asset.md5})`), { permanent: true });
          }
          uploaded = await uploadBuffer(buffer, { ...options, timeout: 120000 });
        }
        if (uploaded.etag !== asset.md5) {
          // overwrite:false returned a different, pre-existing asset. Leave it alone.
          throw Object.assign(
            new Error(`an existing Cloudinary asset with this public id has different content (etag ${uploaded.etag})`),
            { permanent: true, conflict: true },
          );
        }
        const delivery = await verifyDelivery(uploaded.secure_url, asset.bytes);
        return { uploaded, delivery };
      });

      Object.assign(record, {
        status: "verified",
        publicId: result.uploaded.public_id,
        assetId: result.uploaded.asset_id,
        version: result.uploaded.version,
        secureUrl: result.uploaded.secure_url,
        format: result.uploaded.format,
        width: result.uploaded.width,
        height: result.uploaded.height,
        bytes: result.uploaded.bytes,
        etag: result.uploaded.etag,
        reusedExisting: Boolean(result.uploaded.existing),
        ...result.delivery,
        verifiedAt: new Date().toISOString(),
        error: undefined,
      });
      log({ event: "uploaded", id: asset.id, publicId: record.publicId, assetId: record.assetId, secureUrl: record.secureUrl, reusedExisting: record.reusedExisting });
    } catch (error) {
      Object.assign(record, { status: error.conflict ? "conflict" : "failed", error: errorMessage(error), failedAt: new Date().toISOString() });
      log({ event: record.status, id: asset.id, error: record.error });
    }
    done += 1;
    saveState();
    console.log(`  [${done}/${assets.length}] ${record.status.padEnd(8)} ${asset.id}${record.error ? `  — ${record.error}` : ""}`);
  });

  const statuses = Object.values(state.assets).reduce((acc, r) => ({ ...acc, [r.status]: (acc[r.status] || 0) + 1 }), {});
  console.log("\nAll assets so far:", statuses);
}

// ------------------------------------------------------------------ apply

/**
 * Moves one row from fromUrl to toUrl, only if it still holds fromUrl. ids = { publicId, assetId }
 * to record (or null to clear them, on rollback). Table and column names come from the fixed
 * maps above; every value is a bound parameter.
 */
async function updateRow(field, rowId, fromUrl, toUrl, tx, ids) {
  const { table, column } = COLUMNS[field];
  if (ids === undefined) {
    return tx.$executeRawUnsafe(`UPDATE ${table} SET ${column} = $1 WHERE id = $2::uuid AND ${column} = $3`, toUrl, rowId, fromUrl);
  }
  return tx.$executeRawUnsafe(
    `UPDATE ${table} SET ${column} = $1, ${ID_COLUMNS.publicId} = $4, ${ID_COLUMNS.assetId} = $5
     WHERE id = $2::uuid AND ${column} = $3`,
    toUrl, rowId, fromUrl, ids?.publicId ?? null, ids?.assetId ?? null,
  );
}

async function applyDryRun(manifest) {
  const assets = select(manifest, () => true);
  const result = { assets: assets.length, rowsPlanned: 0, rowsStillOnOldUrl: 0, rowsChangedSincePlan: [], idColumnsExist: await idColumnsExist() };
  const rows = assets.flatMap((a) => a.rows);
  const current = new Map();
  for (const field of Object.keys(COLUMNS)) {
    const ids = rows.filter((r) => r.field === field).map((r) => r.rowId);
    if (ids.length === 0) continue;
    const { table, column } = COLUMNS[field];
    const found = await prisma.$queryRawUnsafe(`SELECT id::text AS id, ${column} AS value FROM ${table} WHERE id = ANY($1::uuid[])`, ids);
    for (const row of found) current.set(`${field}:${row.id}`, row.value);
  }
  for (const row of rows) {
    result.rowsPlanned += 1;
    if (current.get(`${row.field}:${row.rowId}`) === row.oldUrl) result.rowsStillOnOldUrl += 1;
    else result.rowsChangedSincePlan.push(`${row.field} ${row.rowId}`);
  }
  const byField = assets.flatMap((a) => a.rows).reduce((acc, r) => ({ ...acc, [r.field]: (acc[r.field] || 0) + 1 }), {});
  console.log("Database dry run (no writes):", { ...result, byField });
}

async function apply() {
  const manifest = loadManifest();
  if (flag("dry-run")) return applyDryRun(manifest);
  if (!(await idColumnsExist())) {
    throw new Error("The cloudinaryPublicId / cloudinaryAssetId columns are missing. Apply migration 20261207120000_add_cloudinary_ids first.");
  }
  const state = readJson(FILES.state, { assets: {} });
  // Images already applied are skipped (pass --reapply to check their rows again).
  const assets = select(manifest, (a) => state.assets[a.id]?.status === "verified" && (flag("reapply") || !state.assets[a.id].appliedAt));
  const summary = { updated: 0, alreadyDone: 0, changedSincePlan: 0, assets: 0 };

  for (const asset of assets) {
    const { secureUrl, publicId, assetId } = state.assets[asset.id];
    // Re-check the copy is still reachable right before pointing the site at it.
    const delivery = await verifyDelivery(secureUrl, asset.bytes);
    for (const row of asset.rows) {
      appendLine(FILES.rollback, { phase: "intent", field: row.field, rowId: row.rowId, oldUrl: row.oldUrl, newUrl: secureUrl, publicId, assetId });
    }
    // One transaction per image: all of its rows switch together or none do. Safe to retry
    // after a dropped connection, because each UPDATE only matches rows still on the old URL.
    const counts = await withRetry(`db:${asset.id}`, () =>
      prisma.$transaction(async (tx) => {
        const results = [];
        for (const row of asset.rows) {
          const changed = await updateRow(row.field, row.rowId, row.oldUrl, secureUrl, tx, { publicId, assetId });
          results.push({ row, changed });
        }
        return results;
      }, { timeout: 30000, maxWait: 15000 }),
    );

    for (const { row, changed } of counts) {
      if (changed === 1) {
        summary.updated += 1;
        appendLine(FILES.rollback, { phase: "applied", field: row.field, rowId: row.rowId, oldUrl: row.oldUrl, newUrl: secureUrl, publicId, assetId });
      } else {
        const current = await currentValue(row.field, row.rowId);
        if (current === secureUrl) summary.alreadyDone += 1;
        else {
          summary.changedSincePlan += 1;
          log({ event: "row-changed-since-plan", id: asset.id, field: row.field, rowId: row.rowId });
        }
      }
    }
    summary.assets += 1;
    state.assets[asset.id].appliedAt = new Date().toISOString();
    state.assets[asset.id].deliveredBytes = delivery.deliveredBytes;
    writeJson(FILES.state, state);
    log({ event: "applied", id: asset.id, rows: asset.rows.length });
    console.log(`  applied  ${asset.id}  (${asset.rows.length} row${asset.rows.length === 1 ? "" : "s"})`);
  }
  console.log("\nDatabase update:", summary);
}

async function currentValue(field, rowId) {
  const { table, column } = COLUMNS[field];
  const rows = await prisma.$queryRawUnsafe(`SELECT ${column} AS value FROM ${table} WHERE id = $1::uuid`, rowId);
  return rows[0]?.value;
}

// --------------------------------------------------------------- rollback

async function rollback() {
  if (!fs.existsSync(FILES.rollback)) return console.log("Nothing to roll back.");
  const manifest = readJson(FILES.manifest, { assets: [], testBatch: [] });
  let scope = null;
  if (flag("test")) scope = new Set(manifest.testBatch);
  if (option("ids")) scope = new Set(option("ids").split(",").map((s) => s.trim()));
  if (!scope && !flag("all")) throw new Error("Say which rows: --test, --ids a,b or --all.");

  const entries = fs.readFileSync(FILES.rollback, "utf8").trim().split("\n").filter(Boolean).map((line) => JSON.parse(line))
    .filter((e) => e.phase === "intent" && (!scope || scope.has(e.publicId)));
  let reverted = 0;
  for (const entry of entries) {
    // Only rows that still point at the Cloudinary copy are switched back.
    reverted += await updateRow(entry.field, entry.rowId, entry.newUrl, entry.oldUrl, prisma, null);
  }
  log({ event: "rollback", rows: reverted });
  console.log(`Rolled back ${reverted} row(s). Cloudinary assets were left in place.`);
}

// ----------------------------------------------------------------- report

async function report() {
  const manifest = loadManifest();
  const state = readJson(FILES.state, { assets: {} });
  const records = manifest.assets.map((a) => ({ asset: a, record: state.assets[a.id] }));
  const count = (predicate) => records.filter(predicate).length;
  const rows = await readImageRows();
  const remaining = rows.filter((r) => !/^https?:\/\/res\.cloudinary\.com\//i.test(r.url));
  const neonLeft = remaining.filter((r) => getObjectKeyFromPublicUrl(r.url));
  console.log({
    uniqueImagesPlanned: manifest.assets.length,
    verifiedOnCloudinary: count((x) => x.record?.status === "verified"),
    reusedExistingCloudinaryAssets: count((x) => x.record?.reusedExisting),
    failed: count((x) => x.record?.status === "failed"),
    conflicts: count((x) => x.record?.status === "conflict"),
    notUploadedYet: count((x) => !x.record),
    assetsAppliedToDatabase: count((x) => x.record?.appliedAt),
    rowsOnCloudinaryNow: rows.length - remaining.length,
    rowsStillOnOldStorage: remaining.reduce((acc, r) => ({ ...acc, [r.field]: (acc[r.field] || 0) + 1 }), {}),
    rowsStillPointingAtNeon: neonLeft.length,
    distinctNeonImagesStillReferenced: new Set(neonLeft.map((r) => getObjectKeyFromPublicUrl(r.url))).size,
    rowsSkippedByPlan: manifest.skipped.length,
  });
  for (const { asset, record } of records.filter((x) => ["failed", "conflict"].includes(x.record?.status))) {
    console.log(`  ${record.status}: ${asset.id} — ${record.error}`);
  }
}

// ------------------------------------------------------------------- main

const commands = { plan, check, upload, apply, rollback, report };

(async () => {
  if (!commands[command]) throw new Error(`Unknown command "${command}". Use: ${Object.keys(commands).join(", ")}`);
  await commands[command]();
})()
  .catch((error) => {
    console.error(`\n${errorMessage(error)}`);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());

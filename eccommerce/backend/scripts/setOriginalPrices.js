// Original prices (MRP) in bulk, per SKU or per product, from a sheet: the way
// merchants load the MRP printed on each label from a supplier's price list.
// Selling prices are never changed here. The discount a shopper sees is worked
// out from the two prices (src/utils/catalogue.js, discountPercent).
//
//   node scripts/setOriginalPrices.js <sheet.csv|sheet.json>            preview
//   node scripts/setOriginalPrices.js <sheet> --apply                   write, with a backup
//   node scripts/setOriginalPrices.js --revert <backup.json>            preview the undo
//   node scripts/setOriginalPrices.js --revert <backup.json> --apply    undo
//
// Sheet columns: `sku` or `product` (a product slug, meaning every variant of
// it), and `originalPrice` (`mrp` also works). Lines starting with # are notes.
// An empty originalPrice removes the original price: the item then shows its
// price with no discount. A CSV saved from Excel or Google Sheets works as is,
// including amounts written "1,299" or "₹1,299".
//
// Rules:
//   - The original price must be above the variant's selling price. Rows that
//     aren't are listed and skipped; the database refuses them anyway.
//   - Each change is recorded in variant_price_history by a database trigger:
//     the evidence behind every discount claim.
//   - --apply saves the previous values in scripts/backups/. --revert restores a
//     variant only while it still has the value this script set, so later edits
//     are never overwritten.

const fs = require("fs");
const path = require("path");
const { Prisma } = require("@prisma/client");
const { discountPercent } = require("../src/utils/catalogue");

const Decimal = Prisma.Decimal;
const BACKUP_DIR = path.join(__dirname, "backups");

const money = (value) => (value == null ? null : new Decimal(value).toFixed(2));
const sameMoney = (a, b) => (a == null || b == null ? a == null && b == null : new Decimal(a).equals(b));
/** The saving shoppers will see, by the storefront's own rule. */
const percentOff = (price, original) => discountPercent(Number(price), Number(original));

/** One CSV line into cells, honouring "quoted, cells" and "" escapes. */
function splitCsvLine(line) {
  const cells = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') {
        quoted = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ",") {
      cells.push(cell.trim());
      cell = "";
    } else {
      cell += ch;
    }
  }
  cells.push(cell.trim());
  return cells;
}

/** Rows of { sku?, product?, originalPrice: string|null } from CSV or JSON text. */
function parseSheet(text, fileName = "") {
  if (fileName.toLowerCase().endsWith(".json")) {
    const rows = JSON.parse(text);
    if (!Array.isArray(rows)) throw new Error("A JSON sheet must be an array of rows.");
    return rows.map((row, i) => normaliseRow(row, i + 1));
  }
  const lines = text
    .replace(/^\uFEFF/, "") // Excel's byte-order mark
    .split(/\r?\n/)
    .map((line, i) => ({ line: line.trim(), number: i + 1 }))
    .filter(({ line }) => line && !line.startsWith("#"));
  if (!lines.length) return [];
  const header = splitCsvLine(lines[0].line).map((h) => h.toLowerCase());
  return lines.slice(1).map(({ line, number }) => {
    const cells = splitCsvLine(line);
    const row = Object.fromEntries(header.map((h, i) => [h, cells[i] ?? ""]));
    return normaliseRow(row, number);
  });
}

function normaliseRow(row, line) {
  const get = (...keys) => {
    for (const key of keys) {
      const hit = Object.keys(row).find((k) => k.toLowerCase() === key.toLowerCase());
      if (hit && row[hit] != null && String(row[hit]).trim() !== "") return String(row[hit]).trim();
    }
    return null;
  };
  const sku = get("sku");
  const product = get("product", "slug");
  const raw = get("originalPrice", "original_price", "mrp", "compareAtPrice");
  if (!sku && !product) throw new Error(`Line ${line}: give a sku or a product slug.`);
  if (raw != null && !/^\d+(\.\d{1,2})?$/.test(raw.replace(/[₹,\s]/g, ""))) {
    throw new Error(`Line ${line}: "${raw}" is not an amount.`);
  }
  return { line, sku, product, originalPrice: raw == null ? null : money(raw.replace(/[₹,\s]/g, "")) };
}

/**
 * Pure: what changes. `variants` are { id, sku, price, compareAtPrice, productSlug }.
 * Returns { changes, rejected, unmatched }.
 */
function planOriginalPrices(rows, variants) {
  const bySku = new Map(variants.map((v) => [v.sku, v]));
  const byProduct = new Map();
  for (const v of variants) byProduct.set(v.productSlug, [...(byProduct.get(v.productSlug) ?? []), v]);

  // A SKU row wins over its product's row, wherever it appears in the sheet.
  const target = new Map();
  for (const row of rows.filter((r) => !r.sku)) {
    for (const v of byProduct.get(row.product) ?? []) target.set(v.id, { variant: v, row });
  }
  for (const row of rows.filter((r) => r.sku)) {
    const v = bySku.get(row.sku);
    if (v) target.set(v.id, { variant: v, row });
  }
  const unmatched = rows.filter((r) => (r.sku ? !bySku.has(r.sku) : !byProduct.has(r.product)));

  const changes = [];
  const rejected = [];
  for (const { variant: v, row } of target.values()) {
    const to = row.originalPrice;
    if (to != null && !new Decimal(to).greaterThan(v.price)) {
      rejected.push({ sku: v.sku, line: row.line, reason: `original price ₹${to} is not above the selling price ₹${money(v.price)}` });
      continue;
    }
    const from = money(v.compareAtPrice);
    if (sameMoney(from, to)) continue;
    changes.push({ id: v.id, sku: v.sku, price: money(v.price), before: from, after: to });
  }
  changes.sort((a, b) => a.sku.localeCompare(b.sku));
  return { changes, rejected, unmatched };
}

function describe(c) {
  const percent = c.after == null ? null : percentOff(c.price, c.after);
  const after = c.after == null ? "none" : `₹${c.after} (${percent ? `${percent}% off` : "under 1% off, so no discount shows"})`;
  return `  ${c.sku.padEnd(30)} price ₹${c.price}  original ${c.before == null ? "none" : `₹${c.before}`} -> ${after}`;
}

async function clearProductCaches() {
  // Product pages and lists are cached in Redis for up to 10 minutes.
  try {
    const { delPattern, cacheKeys } = require("../src/lib/cache");
    await Promise.allSettled([
      delPattern(cacheKeys.allProductListsPattern()),
      delPattern(cacheKeys.productWildcard()),
    ]);
  } catch {
    // Without Redis there is nothing to clear; entries expire on their own.
  }
}

/**
 * Writes each change only while the variant still has its `from` value, so an
 * edit made since the preview is never overwritten. Variants moving between
 * the same two values go in one statement, all in one transaction.
 */
async function writeChanges(prisma, changes, { from, to }) {
  const groups = new Map();
  for (const c of changes) {
    const key = `${c[from]}>${c[to]}`;
    if (!groups.has(key)) groups.set(key, { from: c[from], to: c[to], ids: [] });
    groups.get(key).ids.push(c.id);
  }
  const results = await prisma.$transaction(
    [...groups.values()].map((g) =>
      prisma.productVariant.updateMany({
        where: { id: { in: g.ids }, compareAtPrice: g.from == null ? null : new Decimal(g.from) },
        data: { compareAtPrice: g.to == null ? null : new Decimal(g.to) },
      }),
    ),
  );
  return results.reduce((sum, r) => sum + r.count, 0);
}

async function main(prisma, argv) {
  const apply = argv.includes("--apply");
  const revertAt = argv.indexOf("--revert");

  if (revertAt !== -1) {
    const file = argv[revertAt + 1];
    if (!file) throw new Error("Give the backup file to revert: --revert scripts/backups/<file>.json");
    const backup = JSON.parse(fs.readFileSync(file, "utf8"));
    const changes = backup.changes ?? [];
    console.log(`Undo ${changes.length} original price change(s) from ${path.basename(file)}:`);
    changes.slice(0, 15).forEach((c) => console.log(describe({ ...c, before: c.after, after: c.before })));
    if (changes.length > 15) console.log(`  ... and ${changes.length - 15} more`);
    if (!apply) return console.log("Preview only. Add --apply to restore these values.");
    const restored = await writeChanges(prisma, changes, { from: "after", to: "before" });
    await clearProductCaches();
    return console.log(`Done: ${restored} restored, ${changes.length - restored} edited since and left alone.`);
  }

  const sheetPath = argv.find((a) => !a.startsWith("--"));
  if (!sheetPath) throw new Error("Give a sheet: node scripts/setOriginalPrices.js <sheet.csv|sheet.json> [--apply]");
  const rows = parseSheet(fs.readFileSync(sheetPath, "utf8"), sheetPath);

  const variants = (
    await prisma.productVariant.findMany({
      select: { id: true, sku: true, price: true, compareAtPrice: true, product: { select: { slug: true } } },
    })
  ).map((v) => ({ ...v, productSlug: v.product.slug }));

  const { changes, rejected, unmatched } = planOriginalPrices(rows, variants);
  console.log(`${rows.length} sheet row(s): ${changes.length} variant(s) to change.`);
  changes.slice(0, 15).forEach((c) => console.log(describe(c)));
  if (changes.length > 15) console.log(`  ... and ${changes.length - 15} more`);
  rejected.forEach((r) => console.log(`  Skipped ${r.sku} (line ${r.line}): ${r.reason}.`));
  unmatched.forEach((r) => console.log(`  Not found (line ${r.line}): ${r.sku ?? r.product}.`));
  if (!changes.length) return console.log("Nothing to change.");
  if (!apply) return console.log("Preview only. Run again with --apply to write these original prices.");

  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const file = path.join(BACKUP_DIR, `original-prices-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  fs.writeFileSync(file, JSON.stringify({ createdAt: new Date().toISOString(), sheet: sheetPath, changes }, null, 2));
  const written = await writeChanges(prisma, changes, { from: "before", to: "after" });
  await clearProductCaches();
  console.log(`Done: ${written} updated, ${changes.length - written} changed by someone else meanwhile and left alone.`);
  console.log(`Backup: ${path.relative(process.cwd(), file)} (use --revert to undo)`);
}

if (require.main === module) {
  require("dotenv").config();
  const { PrismaClient } = require("@prisma/client");
  const prisma = new PrismaClient();
  main(prisma, process.argv.slice(2))
    .catch((error) => {
      const message = String(error.message || error);
      console.error(
        message.includes("product_variants_original_above_price")
          ? "Nothing was written: a selling price changed after the preview. Run the preview again."
          : message,
      );
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
      process.exit(); // the Redis client used to clear caches would keep it running
    });
}

module.exports = { parseSheet, planOriginalPrices, percentOff, writeChanges };

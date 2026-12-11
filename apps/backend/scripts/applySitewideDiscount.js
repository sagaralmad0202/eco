// Sitewide markdown: today's price becomes the crossed-out "was" price
// (compareAtPrice) and the shopper pays PERCENT less.
//
//   node scripts/applySitewideDiscount.js                      preview, 20% (default)
//   node scripts/applySitewideDiscount.js --apply              write the changes
//   node scripts/applySitewideDiscount.js --percent 25         another rate
//   node scripts/applySitewideDiscount.js --revert <file.json> preview putting a backup back
//   node scripts/applySitewideDiscount.js --revert <file.json> --apply
//
// Rules:
//   - Only active variants of active products, and only those without a
//     compare-at price. A variant already showing a "was" price is skipped, so
//     running this twice never stacks a second discount on the first.
//   - New price = old price x (100 - percent)%, rounded DOWN to whole rupees,
//     so the shopper always gets at least the advertised percentage off.
//   - --apply writes every changed variant's old and new values to
//     scripts/backups/. --revert restores a variant only while it still has
//     the marked-down values, so later manual price edits are never overwritten.

const fs = require("fs");
const path = require("path");
const { Prisma } = require("@prisma/client");

const Decimal = Prisma.Decimal;
const BACKUP_DIR = path.join(__dirname, "backups");

/** Pure: which variants change and to what. Prices are Decimal-safe strings. */
function planMarkdown(variants, percent) {
  if (!Number.isInteger(percent) || percent < 1 || percent > 90) {
    throw new RangeError("percent must be a whole number from 1 to 90");
  }
  const factor = new Decimal(100 - percent).div(100);
  return variants
    .filter((v) => v.isActive && v.product?.isActive !== false && v.compareAtPrice == null)
    .map((v) => {
      const was = new Decimal(v.price);
      const now = was.mul(factor).toDecimalPlaces(0, Decimal.ROUND_DOWN);
      return { id: v.id, sku: v.sku, was: was.toFixed(2), now: now.toFixed(2) };
    })
    .filter((change) => new Decimal(change.now).greaterThan(0) && new Decimal(change.now).lessThan(change.was));
}

function printChanges(changes, verb) {
  const rows = changes.slice(0, 15);
  for (const c of rows) console.log(`  ${c.sku.padEnd(28)} ₹${c.from} -> ₹${c.to}`);
  if (changes.length > rows.length) console.log(`  ... and ${changes.length - rows.length} more`);
  console.log(`${verb} ${changes.length} variant price(s).`);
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

async function markdown(prisma, { percent, apply }) {
  const variants = await prisma.productVariant.findMany({
    where: { isActive: true, product: { isActive: true } },
    select: { id: true, sku: true, price: true, compareAtPrice: true, isActive: true, product: { select: { isActive: true } } },
    orderBy: { sku: "asc" },
  });
  const changes = planMarkdown(variants, percent);
  const skipped = variants.length - changes.length;
  console.log(`${percent}% off: ${changes.length} of ${variants.length} active variants (${skipped} skipped, already showing a "was" price).`);
  printChanges(changes.map((c) => ({ sku: c.sku, from: c.was, to: c.now })), apply ? "Updating" : "Would update");
  if (!apply || changes.length === 0) {
    if (!apply) console.log("Preview only. Run again with --apply to write these prices.");
    return;
  }

  // Each update only succeeds if the variant is still exactly as previewed.
  const results = await prisma.$transaction(
    changes.map((c) =>
      prisma.productVariant.updateMany({
        where: { id: c.id, price: new Decimal(c.was), compareAtPrice: null },
        data: { price: new Decimal(c.now), compareAtPrice: new Decimal(c.was) },
      }),
    ),
  );
  const applied = changes.filter((_, i) => results[i].count === 1);

  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  const file = path.join(BACKUP_DIR, `markdown-${percent}pct-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  fs.writeFileSync(
    file,
    JSON.stringify(
      {
        percent,
        appliedAt: new Date().toISOString(),
        changes: applied.map((c) => ({
          id: c.id,
          sku: c.sku,
          before: { price: c.was, compareAtPrice: null },
          after: { price: c.now, compareAtPrice: c.was },
        })),
      },
      null,
      2,
    ),
  );
  await clearProductCaches();
  console.log(`Done: ${applied.length} updated, ${changes.length - applied.length} changed by someone else meanwhile and left alone.`);
  console.log(`Backup: ${path.relative(process.cwd(), file)} (use --revert to undo)`);
}

async function revert(prisma, { file, apply }) {
  const backup = JSON.parse(fs.readFileSync(file, "utf8"));
  const changes = backup.changes ?? [];
  printChanges(changes.map((c) => ({ sku: c.sku, from: c.after.price, to: c.before.price })), apply ? "Restoring" : "Would restore");
  if (!apply) {
    console.log("Preview only. Run again with --apply to restore these prices.");
    return;
  }
  const results = await prisma.$transaction(
    changes.map((c) =>
      prisma.productVariant.updateMany({
        where: { id: c.id, price: new Decimal(c.after.price), compareAtPrice: new Decimal(c.after.compareAtPrice) },
        data: {
          price: new Decimal(c.before.price),
          compareAtPrice: c.before.compareAtPrice == null ? null : new Decimal(c.before.compareAtPrice),
        },
      }),
    ),
  );
  const restored = results.filter((r) => r.count === 1).length;
  await clearProductCaches();
  console.log(`Done: ${restored} restored, ${changes.length - restored} edited since and left alone.`);
}

if (require.main === module) {
  require("dotenv").config();
  const { PrismaClient } = require("@prisma/client");
  const prisma = new PrismaClient();
  const args = process.argv.slice(2);
  const apply = args.includes("--apply");
  const revertIndex = args.indexOf("--revert");
  const percentIndex = args.indexOf("--percent");
  const percent = percentIndex >= 0 ? Number(args[percentIndex + 1]) : 20;

  const run = revertIndex >= 0
    ? revert(prisma, { file: path.resolve(args[revertIndex + 1] ?? ""), apply })
    : markdown(prisma, { percent, apply });

  run
    .catch((error) => {
      console.error("Sitewide discount failed:", error.message);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
      process.exit();
    });
}

module.exports = { planMarkdown };

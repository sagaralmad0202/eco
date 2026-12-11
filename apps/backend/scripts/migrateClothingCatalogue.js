// Moves the existing catalogue onto the clothing structure in requirement.md.
//
//   node scripts/migrateClothingCatalogue.js           preview only (default)
//   node scripts/migrateClothingCatalogue.js --apply   write the changes
//
// Safe to run repeatedly. It:
//   1. creates the department → category → product type tree;
//   2. retires Bags, Fragrance, Beauty, ... and their products (deactivated,
//      never deleted, so past orders, invoices and returns keep working);
//   3. moves the legacy garments to their product types (URLs unchanged)
//      and switches off the old flat categories they leave empty;
//   4. fills each variant's structured size and colour from its title;
//   5. records the clothing facts stated in each garment's description;
//   6. lists everything a merchant still has to confirm.

const {
  taxonomyRows,
  RETIRED_CATEGORY_SLUGS,
  LEGACY_RECLASSIFICATION,
  LEGACY_ROOT_SLUGS,
} = require("../src/config/catalogue.constants");
const { parseVariantTitle } = require("../src/utils/catalogue");

// Only facts the product descriptions state. Anything else (occasion,
// pattern, fit) is left blank for the merchant rather than guessed.
const STATED_ATTRIBUTES = {
  "silk-midi-dress": { fabric: "silk", attributes: { length: "midi", neckline: "asymmetric" } },
  "velvet-skirt": { fabric: "velvet", attributes: { length: "midi", rise: "high" } },
  "cashmere-sweater": {
    fabric: "wool",
    fibreComposition: "100% cashmere",
    attributes: { neckline: "crew" },
  },
  "linen-blazer": { fabric: "linen", attributes: {} },
  "denim-jacket": { fabric: "denim", attributes: { closure: "button" } },
  "ivory-cotton-crew-neck-t-shirt": { fabric: "cotton", attributes: { neckline: "crew", sleeve: "short" } },
  "navy-cotton-pique-polo": { fabric: "cotton", attributes: { neckline: "polo", sleeve: "short" } },
  "sage-ribbed-tank-top": { attributes: { sleeve: "sleeveless" } },
  "terracotta-boxy-crop-top": { attributes: { neckline: "crew", sleeve: "short", length: "cropped" } },
  "plum-tie-neck-blouse": { attributes: { neckline: "tie-neck", sleeve: "long" } },
  "sky-blue-cotton-shirt": { fabric: "cotton", attributes: { sleeve: "long", closure: "button" } },
  "mustard-cotton-tunic": { fabric: "cotton", attributes: { sleeve: "three-quarter", length: "longline" } },
};

async function migrateClothingCatalogue(prisma, { apply = false, log = console.log } = {}) {
  const now = new Date();
  const changes = [];
  const review = [];
  const note = (msg) => changes.push(msg);

  const categories = await prisma.category.findMany();
  const bySlug = new Map(categories.map((c) => [c.slug, c]));

  // Everything below runs in one transaction when applying, so a failure
  // leaves the catalogue exactly as it was.
  const run = async (tx) => {
    const db = tx || prisma;
    // 1. Taxonomy -----------------------------------------------------------
    for (const row of taxonomyRows()) {
      const parentId = row.parentSlug ? bySlug.get(row.parentSlug)?.id ?? null : null;
      const existing = bySlug.get(row.slug);
      const data = {
        name: row.name,
        parentId,
        sortOrder: row.sortOrder,
        sizeSystems: row.sizeSystems,
        filters: row.filters,
        // A department switched on by hand (e.g. Kids) stays on.
        isActive: existing?.isActive || row.isActive,
      };
      if (!existing) note(`create category ${row.slug}`);
      if (tx) {
        const saved = await tx.category.upsert({
          where: { slug: row.slug },
          create: { slug: row.slug, ...data },
          update: data,
        });
        bySlug.set(row.slug, saved);
      } else if (!existing) {
        bySlug.set(row.slug, { id: `new:${row.slug}`, slug: row.slug, ...data });
      }
    }

    // 2. Retire excluded merchandise ---------------------------------------
    const retiredRoots = RETIRED_CATEGORY_SLUGS.map((s) => bySlug.get(s)).filter(Boolean);
    const retiredIds = new Set(retiredRoots.map((c) => c.id));
    let grew = true;
    while (grew) {
      grew = false;
      for (const c of bySlug.values()) {
        if (c.parentId && retiredIds.has(c.parentId) && !retiredIds.has(c.id)) {
          retiredIds.add(c.id);
          grew = true;
        }
      }
    }
    for (const c of bySlug.values()) {
      if (retiredIds.has(c.id) && (c.isActive || !c.retiredAt)) {
        note(`retire category ${c.slug}`);
        if (tx) await tx.category.update({ where: { id: c.id }, data: { isActive: false, retiredAt: now } });
      }
    }
    const toRetire = await db.product.findMany({
      where: { categoryId: { in: [...retiredIds] }, OR: [{ isActive: true }, { retiredAt: null }] },
      select: { id: true, slug: true },
    });
    for (const p of toRetire) note(`retire product ${p.slug}`);
    if (tx && toRetire.length) {
      await tx.product.updateMany({
        where: { id: { in: toRetire.map((p) => p.id) } },
        data: { isActive: false, isFeatured: false, retiredAt: now },
      });
    }

    // 3. Reclassify legacy garments ----------------------------------------
    for (const [productSlug, typeSlug] of Object.entries(LEGACY_RECLASSIFICATION)) {
      const product = await db.product.findUnique({
        where: { slug: productSlug },
        select: { id: true, categoryId: true },
      });
      const type = bySlug.get(typeSlug);
      if (!product || !type || product.categoryId === type.id) continue;
      note(`move ${productSlug} → ${typeSlug}`);
      if (tx) await tx.product.update({ where: { id: product.id }, data: { categoryId: type.id } });
    }

    // Empty pre-clothing roots ("Jackets") leave the menu once their styles
    // have moved; their slugs are aliases for the new categories.
    for (const slug of LEGACY_ROOT_SLUGS) {
      const legacy = bySlug.get(slug);
      if (!legacy?.isActive) continue;
      const remaining = await db.product.count({
        where: { categoryId: legacy.id, slug: { notIn: Object.keys(LEGACY_RECLASSIFICATION) } },
      });
      if (remaining) {
        review.push(`${slug}: still holds ${remaining} style(s), so it stays in the menu`);
        continue;
      }
      note(`deactivate empty legacy category ${slug}`);
      if (tx) await tx.category.update({ where: { id: legacy.id }, data: { isActive: false } });
    }

    // 4–5. Structured variants and stated attributes (active styles only) --
    const products = await db.product.findMany({
      where: { isActive: true, id: { notIn: toRetire.map((p) => p.id) } },
      select: {
        id: true,
        slug: true,
        fabric: true,
        attributes: true,
        categoryId: true,
        variants: {
          select: { id: true, sku: true, title: true, size: true, colorName: true, colorFamily: true },
        },
      },
    });
    const taxonomySlugs = new Set(taxonomyRows().map((r) => r.slug));
    const slugById = new Map([...bySlug.values()].map((c) => [c.id, c.slug]));

    for (const p of products) {
      const facts = STATED_ATTRIBUTES[p.slug];
      const hasFacts = p.fabric || Object.keys(p.attributes ?? {}).length > 0;
      if (facts && !hasFacts) {
        note(`attributes ${p.slug}: ${JSON.stringify(facts)}`);
        if (tx) {
          await tx.product.update({
            where: { id: p.id },
            data: { fabric: facts.fabric ?? null, fibreComposition: facts.fibreComposition ?? null, attributes: facts.attributes },
          });
        }
      }

      const typeSlug = LEGACY_RECLASSIFICATION[p.slug] ?? slugById.get(p.categoryId);
      if (!taxonomySlugs.has(typeSlug)) {
        review.push(`${p.slug}: department not confirmed (in "${typeSlug ?? "no category"}") — needs supplier data`);
      }

      for (const v of p.variants) {
        if (v.size && v.colorName) continue; // already structured
        const parsed = parseVariantTitle(v.title);
        note(
          `variant ${v.sku}: "${v.title}" → colour ${parsed.colorName} (${parsed.colorFamily ?? "?"}), ` +
            `size ${parsed.size} (${parsed.sizeSystem ?? "?"})`,
        );
        if (parsed.needsReview) {
          review.push(
            `${v.sku}: "${v.title}" — ${!parsed.colorFamily ? `which colour family is "${parsed.colorName}"?` : ""}` +
              `${parsed.size && !parsed.sizeSystem ? ` which size system is "${parsed.size}"?` : ""}`,
          );
        }
        if (tx) {
          await tx.productVariant.update({
            where: { id: v.id },
            data: {
              size: parsed.size,
              sizeSystem: parsed.sizeSystem,
              sizeSort: parsed.sizeSort,
              waist: parsed.waist,
              inseam: parsed.inseam,
              colorName: parsed.colorName,
              colorFamily: parsed.colorFamily,
              needsReview: parsed.needsReview,
            },
          });
        }
      }
    }
  };

  if (apply) {
    await prisma.$transaction(run, { maxWait: 20000, timeout: 120000 });
  } else {
    await run(null);
  }

  log(`${apply ? "Applied" : "Preview —"} ${changes.length} change(s):`);
  for (const c of changes) log(`  • ${c}`);
  log(`Needs merchant review (${review.length}):`);
  for (const r of review) log(`  ? ${r}`);
  if (!apply) log("Nothing was written. Re-run with --apply to make these changes.");
  return { changes, review };
}

if (require.main === module) {
  require("dotenv").config();
  const { PrismaClient } = require("@prisma/client");
  const prisma = new PrismaClient();
  const apply = process.argv.includes("--apply");
  migrateClothingCatalogue(prisma, { apply })
    .then(async () => {
      if (!apply) return;
      // Clear cached lists, menus and product pages so the change shows at
      // once. Without Redis there is nothing to clear.
      try {
        const { delPattern, cacheKeys } = require("../src/lib/cache");
        await Promise.allSettled([
          delPattern(cacheKeys.allProductListsPattern()),
          delPattern(cacheKeys.productWildcard()),
          delPattern(cacheKeys.categoryWildcard()),
        ]);
      } catch {
        // Cache entries expire on their own within 30 minutes.
      }
    })
    .catch((error) => {
      console.error("Catalogue migration failed:", error.message);
      process.exitCode = 1;
    })
    .finally(async () => {
      await prisma.$disconnect();
      process.exit();
    });
}

module.exports = { migrateClothingCatalogue, STATED_ATTRIBUTES };

#!/usr/bin/env node

// Checks the Men → Indian Wear and Men → Jeans & Bottomwear seeds end to end:
// database rows, the API service output (what apps/web and apps/mobile get),
// and a HEAD request on every Cloudinary URL. Read-only.
//
//   node scripts/verifyMenCatalogueSeeds.js

const path = require("node:path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const prisma = require("../src/lib/prisma");
const service = require("../src/services/product.service");
const { listProductsSchema } = require("../src/middleware/validators/product.validators");
const indian = require("./seedMenIndianWear");
const jeans = require("./seedMenJeansBottomwear");

const VIEWS = ["front", "back", "side", "detail"];
const GROUPS = [
  { parent: "men-indian-wear", styles: indian.STYLES },
  { parent: "men-jeans-bottomwear", styles: jeans.STYLES },
];

async function head(url) {
  try {
    const res = await fetch(url, { method: "HEAD", signal: AbortSignal.timeout(30000) });
    return res.status === 200 && String(res.headers.get("content-type")).startsWith("image/");
  } catch {
    return false;
  }
}

async function main() {
  const problems = [];
  const summary = { products: 0, variants: 0, images: 0, urlsOk: 0, urlsChecked: 0 };

  for (const group of GROUPS) {
    let groupImages = 0;
    for (const style of group.styles) {
      const p = await prisma.product.findUnique({
        where: { slug: style.productSlug },
        include: {
          category: { select: { slug: true, isActive: true } },
          variants: true,
          images: { orderBy: { position: "asc" } },
        },
      });
      if (!p) {
        problems.push(`${style.productSlug}: missing`);
        continue;
      }
      summary.products += 1;
      if (!p.isActive) problems.push(`${p.slug}: inactive`);
      if (p.category?.slug !== style.categorySlug) problems.push(`${p.slug}: category ${p.category?.slug}`);
      const wantVariants = style.colors.length * style.sizes.length;
      const active = p.variants.filter((v) => v.isActive !== false);
      summary.variants += active.length;
      if (active.length !== wantVariants) problems.push(`${p.slug}: ${active.length}/${wantVariants} variants`);

      const imgs = p.images;
      summary.images += imgs.length;
      groupImages += imgs.length;
      if (imgs.length !== style.colors.length * 4) problems.push(`${p.slug}: ${imgs.length} image rows`);
      style.colors.forEach((color, ci) => {
        const rows = imgs.filter((i) => i.colorName === color);
        const order = rows.map((r) => VIEWS.find((v) => r.cloudinaryPublicId?.includes(`-${v}-`)));
        if (order.join() !== VIEWS.join()) problems.push(`${p.slug} ${color}: view order ${order.join("/")}`);
        rows.forEach((r, vi) => {
          if (r.position !== ci * 4 + vi) problems.push(`${p.slug} ${color}: position ${r.position}`);
        });
      });
      for (const img of imgs) {
        if (!/^https:\/\/res\.cloudinary\.com\//.test(img.url)) problems.push(`${p.slug}: non-Cloudinary ${img.url}`);
      }
      const results = await Promise.all(imgs.map((i) => head(i.url)));
      summary.urlsChecked += results.length;
      summary.urlsOk += results.filter(Boolean).length;
      results.forEach((ok, i) => ok || problems.push(`${p.slug}: URL failed ${imgs[i].url}`));

      // API shape, as served to web + mobile.
      const api = await service.getProductBySlug(style.productSlug);
      const colors = api?.options?.colors ?? [];
      if (colors.map((c) => c.name).join() !== style.colors.join()) {
        problems.push(`${p.slug}: API colours ${colors.map((c) => c.name).join("/")}`);
      }
      for (const c of colors) {
        if (!c.hex) problems.push(`${p.slug}: API colour ${c.name} has no swatch hex`);
        if (!c.image) problems.push(`${p.slug}: API colour ${c.name} has no image`);
      }
      console.log(
        `  ✓ ${p.slug} [${style.categorySlug}] ${active.length} variants, ${imgs.length} images, ` +
          `swatches ${colors.map((c) => `${c.name}=${c.hex}`).join(", ")}`,
      );
    }

    const cat = await service.getCategory(group.parent).catch((e) => ({ error: e.message }));
    const list = await service
      .listProducts(listProductsSchema.parse({ category: group.parent, limit: "50" }))
      .catch((e) => ({ error: e.message }));
    const items = list?.items ?? list?.products ?? list?.data ?? [];
    const slugs = new Set(items.map((i) => i.slug));
    const missingInList = group.styles.filter((s) => !slugs.has(s.productSlug)).map((s) => s.productSlug);
    console.log(
      `${group.parent}: category "${cat?.name ?? cat?.category?.name ?? JSON.stringify(cat).slice(0, 80)}", ` +
        `list returned ${items.length} product(s), ${groupImages} image rows` +
        (missingInList.length ? `, MISSING from list: ${missingInList.join(", ")}` : ""),
    );
    if (missingInList.length) problems.push(`${group.parent} list missing ${missingInList.join(", ")}`);
  }

  const tree = await service.listCategories();
  const flat = JSON.stringify(tree);
  for (const slug of ["men-indian-wear", "men-jeans-bottomwear"]) {
    if (!flat.includes(`"${slug}"`)) problems.push(`categories tree has no ${slug}`);
  }

  const all = GROUPS.flatMap((g) => g.styles);
  const wantImages = all.reduce((n, s) => n + s.colors.length * 4, 0);
  const lungi = await prisma.product.findUnique({
    where: { slug: "mens-handloom-checked-cotton-lungi" },
    select: { isActive: true, retiredAt: true },
  });
  if (lungi && (lungi.isActive || !lungi.retiredAt)) problems.push("retired lungi is still active");
  console.log(
    `\nSUMMARY: ${summary.products}/${all.length} products, ${summary.variants} variants, ${summary.images}/${wantImages} image rows, ` +
      `${summary.urlsOk}/${summary.urlsChecked} Cloudinary URLs OK`,
  );
  console.log(problems.length ? `PROBLEMS (${problems.length}):\n  ${problems.join("\n  ")}` : "NO PROBLEMS");
  if (problems.length) process.exitCode = 1;
}

main()
  .catch((e) => {
    console.error("verify failed:", e.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    await require("../src/lib/redis").closeRedis?.();
  });

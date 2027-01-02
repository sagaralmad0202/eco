#!/usr/bin/env node

// Checks the Kids → Girls, Boys and Unisex clothing seed end to end:
// database rows, the API service output (what apps/web and apps/mobile get),
// sorted AGE_YEARS sizes, sizeChart, and a HEAD request on every Cloudinary URL.
//
//   node scripts/verifyKidsClothingSeed.js

const path = require("node:path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const prisma = require("../src/lib/prisma");
const service = require("../src/services/product.service");
const { listProductsSchema } = require("../src/middleware/validators/product.validators");
const { STYLES } = require("./seedKidsClothing");

const VIEWS = ["front", "side", "back", "detail"];
const EXPECTED_SIZES = ["2-3Y", "4-5Y", "6-7Y", "8-9Y", "10-11Y", "12-13Y"];

function isCloudinaryImageUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === "https:" && parsed.hostname === "res.cloudinary.com";
  } catch {
    return false;
  }
}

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

  for (const style of STYLES) {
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
    if (!p.sizeChart?.rows?.length) problems.push(`${p.slug}: missing sizeChart`);
    const wantVariants = style.colors.length * style.sizes.length;
    const active = p.variants.filter((v) => v.isActive !== false);
    summary.variants += active.length;
    if (active.length !== wantVariants) problems.push(`${p.slug}: ${active.length}/${wantVariants} variants`);

    const imgs = p.images;
    summary.images += imgs.length;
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
      if (!isCloudinaryImageUrl(img.url)) problems.push(`${p.slug}: non-Cloudinary ${img.url}`);
    }
    const results = await Promise.all(imgs.map((i) => head(i.url)));
    summary.urlsChecked += results.length;
    summary.urlsOk += results.filter(Boolean).length;
    results.forEach((ok, i) => ok || problems.push(`${p.slug}: URL failed ${imgs[i].url}`));

    const api = await service.getProductBySlug(style.productSlug);
    const colors = api?.options?.colors ?? [];
    if ([...colors.map((c) => c.name)].sort().join() !== [...style.colors].sort().join()) {
      problems.push(`${p.slug}: API colours ${colors.map((c) => c.name).join("/")}`);
    }
    const heroOpt = colors.find((c) => c.name === style.colors[0]);
    if (!heroOpt || api?.image !== heroOpt.image) {
      problems.push(`${p.slug}: hero image does not match ${style.colors[0]}`);
    }
    for (const c of colors) {
      if (!c.hex) problems.push(`${p.slug}: API colour ${c.name} has no swatch hex`);
      if (!c.image) problems.push(`${p.slug}: API colour ${c.name} has no image`);
    }
    const ageGroup = api?.options?.sizes?.find((g) => g.system === "AGE_YEARS");
    const sizeLabels = ageGroup?.values?.map((v) => v.label) ?? [];
    if (sizeLabels.join() !== EXPECTED_SIZES.join()) {
      problems.push(`${p.slug}: AGE_YEARS size order ${sizeLabels.join("/")}`);
    }
    console.log(
      `  ✓ ${p.slug} [${style.categorySlug}] ${active.length} variants, ${imgs.length} images, ` +
        `sizes ${sizeLabels.join("/")}, swatches ${colors.map((c) => `${c.name}=${c.hex}`).join(", ")}`,
    );
  }

  const cat = await service.getCategory("kids-clothing").catch((e) => ({ error: e.message }));
  const list = await service
    .listProducts(listProductsSchema.parse({ category: "kids-clothing", limit: "50" }))
    .catch((e) => ({ error: e.message }));
  const items = list?.items ?? list?.products ?? list?.data ?? [];
  const slugs = new Set(items.map((i) => i.slug));
  const missingInList = STYLES.filter((s) => !slugs.has(s.productSlug)).map((s) => s.productSlug);
  console.log(
    `kids-clothing: category "${cat?.name ?? cat?.category?.name ?? JSON.stringify(cat).slice(0, 80)}", ` +
      `list returned ${items.length} product(s), ${summary.images} image rows` +
      (missingInList.length ? `, MISSING from list: ${missingInList.join(", ")}` : ""),
  );
  if (missingInList.length) problems.push(`kids-clothing list missing ${missingInList.join(", ")}`);

  const kidsList = await service
    .listProducts(listProductsSchema.parse({ category: "kids", limit: "50" }))
    .catch((e) => ({ error: e.message }));
  const kidsSlugs = new Set((kidsList?.items ?? []).map((i) => i.slug));
  const missingInKids = STYLES.filter((s) => !kidsSlugs.has(s.productSlug)).map((s) => s.productSlug);
  if (missingInKids.length) problems.push(`kids list missing ${missingInKids.join(", ")}`);

  const tree = await service.listCategories();
  const kids = tree.find((d) => d.slug === "kids");
  const kc = kids?.children?.find((c) => c.slug === "kids-clothing");
  if (!kc) {
    problems.push("categories tree missing kids-clothing");
  } else {
    console.log(
      `kids-clothing tree node: ${kc.children?.length ?? 0} subcategories, productCount=${kc.productCount}`,
    );
    for (const style of STYLES) {
      const sub = kc.children?.find((c) => c.slug === style.categorySlug);
      if (!sub || sub.productCount < 1) {
        problems.push(`subcategory ${style.categorySlug} missing or productCount=${sub?.productCount}`);
      }
    }
  }

  const wantImages = STYLES.reduce((n, s) => n + s.colors.length * 4, 0);
  console.log(
    `\nSUMMARY: ${summary.products}/${STYLES.length} products, ${summary.variants} variants, ` +
      `${summary.images}/${wantImages} image rows, ${summary.urlsOk}/${summary.urlsChecked} Cloudinary URLs OK`,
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

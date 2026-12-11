const styles = [
  {
    key: "tee",
    type: "T-shirts",
    typeSlug: "t-shirts",
    name: "Ivory Cotton Crew-Neck T-Shirt",
    slug: "ivory-cotton-crew-neck-t-shirt",
    colour: "Ivory",
    extraColours: [
      { name: "Blush", code: "BLS", file: "tee-model-blush.jpg" },
      { name: "Sky Blue", code: "SKY", file: "tee-model-sky-blue.jpg" },
      { name: "Charcoal", code: "CHR", file: "tee-model-charcoal.jpg" },
    ],
    price: 499,
    originalPrice: 1299, // demo MRP: use the label MRP before launch
    description: "An ivory cotton T-shirt with short sleeves and a classic crew neckline.",
  },
  {
    key: "polo",
    type: "Polos",
    typeSlug: "polos",
    name: "Navy Cotton Piqué Polo",
    slug: "navy-cotton-pique-polo",
    colour: "Navy",
    extraColours: [
      { name: "Wine", code: "WIN", file: "polo-model-wine.jpg" },
      { name: "Bottle Green", code: "BGN", file: "polo-model-bottle-green.jpg" },
      { name: "Charcoal", code: "CHR", file: "polo-model-charcoal.jpg" },
    ],
    price: 749,
    originalPrice: 1299, // demo MRP: use the label MRP before launch
    description: "A short-sleeve navy polo in textured cotton piqué with a button placket.",
  },
  {
    key: "tank",
    type: "Tank Tops",
    typeSlug: "tank-tops",
    name: "Sage Ribbed Tank Top",
    slug: "sage-ribbed-tank-top",
    colour: "Sage",
    extraColours: [
      { name: "Blush", code: "BLS", file: "tank-model-blush.jpg" },
      { name: "Charcoal", code: "CHR", file: "tank-model-charcoal.jpg" },
      { name: "Mustard", code: "MST", file: "tank-model-mustard.jpg" },
    ],
    price: 399,
    originalPrice: 799, // demo MRP: use the label MRP before launch
    description: "A sleeveless sage-green tank with fine vertical ribbing.",
  },
  {
    key: "crop",
    type: "Crop Tops",
    typeSlug: "crop-tops",
    name: "Terracotta Boxy Crop Top",
    slug: "terracotta-boxy-crop-top",
    colour: "Terracotta",
    extraColours: [
      { name: "Sage", code: "SGE", file: "crop-model-sage.jpg" },
      { name: "Navy", code: "NVY", file: "crop-model-navy.jpg" },
      { name: "Charcoal", code: "CHR", file: "crop-model-charcoal.jpg" },
    ],
    price: 549,
    originalPrice: 999, // demo MRP: use the label MRP before launch
    description: "A terracotta crew-neck top with short sleeves, a boxy fit and a cropped hem.",
  },
  {
    key: "blouse",
    type: "Blouses",
    typeSlug: "blouses",
    name: "Plum Tie-Neck Blouse",
    slug: "plum-tie-neck-blouse",
    colour: "Plum",
    extraColours: [
      { name: "Emerald Green", code: "EMR", file: "blouse-model-emerald-green.jpg" },
      { name: "Navy", code: "NVY", file: "blouse-model-navy.jpg" },
      { name: "Black", code: "BLK", file: "blouse-model-black.jpg" },
    ],
    price: 899,
    originalPrice: 1499, // demo MRP: use the label MRP before launch
    description: "A plum blouse with long sleeves and a soft tie at the neckline.",
  },
  {
    key: "shirt",
    type: "Shirts",
    typeSlug: "shirts",
    name: "Sky Blue Cotton Shirt",
    slug: "sky-blue-cotton-shirt",
    colour: "Sky Blue",
    extraColours: [
      { name: "Ivory", code: "IVR", file: "shirt-model-ivory.jpg" },
      { name: "Blush", code: "BLS", file: "shirt-model-blush.jpg" },
      { name: "Navy", code: "NVY", file: "shirt-model-navy.jpg" },
    ],
    price: 999,
    originalPrice: 2499, // demo MRP: use the label MRP before launch
    description: "A sky-blue cotton shirt with long sleeves, a collar and a button front.",
  },
  {
    key: "tunic",
    type: "Tunics",
    typeSlug: "tunics",
    name: "Mustard Cotton Tunic",
    slug: "mustard-cotton-tunic",
    colour: "Mustard",
    extraColours: [
      { name: "Wine", code: "WIN", file: "tunic-model-wine.jpg" },
      { name: "Teal", code: "TEL", file: "tunic-model-teal.jpg" },
      { name: "Black", code: "BLK", file: "tunic-model-black.jpg" },
    ],
    price: 949,
    originalPrice: 1899, // demo MRP: use the label MRP before launch
    description: "A longline mustard cotton tunic with three-quarter sleeves.",
  },
];

const fs = require("fs");
const path = require("path");
const { colorFamilyForShade, sizeSortKey } = require("../src/utils/catalogue");

const MEDIA_DIR = path.resolve(__dirname, "../public/products/women-tops-shirts");

const sizes = ["XS", "S", "M", "L", "XL"];

function upsertCategory(tx, slug, name, parentId) {
  return tx.category.upsert({
    where: { slug },
    create: { slug, name, parentId },
    update: { name, parentId },
    select: { id: true },
  });
}

async function upsertProductImage(tx, productId, matchUrls, imageData) {
  const existingImage = await tx.productImage.findFirst({
    where: {
      productId,
      OR: matchUrls.map((url) => ({ url })),
    },
    select: { id: true },
  });
  if (existingImage) {
    await tx.productImage.update({ where: { id: existingImage.id }, data: imageData });
  } else {
    await tx.productImage.create({ data: { productId, ...imageData } });
  }
}

function buildVariantRows(productId, style, colourName, skuPrefix) {
  const mapped = colorFamilyForShade(colourName);
  return sizes.map((size) => ({
    productId,
    sku: `${skuPrefix}-${size}`,
    title: `${colourName} / ${size}`,
    price: style.price,
    compareAtPrice: style.originalPrice ?? null,
    stock: 5,
    size,
    sizeSystem: "ALPHA",
    sizeSort: sizeSortKey({ size, sizeSystem: "ALPHA" }),
    colorName: colourName,
    // Unmapped shades stay null for the merchant to confirm.
    colorFamily: mapped.family,
    needsReview: !mapped.confident,
  }));
}

async function seedWomenTops(prisma) {
  let totalVariants = 0;

  await prisma.$transaction(async (tx) => {
    const women = await upsertCategory(tx, "women", "Women", null);
    const tops = await upsertCategory(tx, "women-tops-shirts", "Tops & Shirts", women.id);

    for (const style of styles) {
      const type = await upsertCategory(tx, `women-${style.typeSlug}`, style.type, tops.id);
      const image = `/media/products/women-tops-shirts/${style.key}-model.jpg`;
      const data = {
        name: style.name,
        description: style.description,
        brand: "Eco",
        categoryId: type.id,
        image,
      };
      const product = await tx.product.upsert({
        where: { slug: style.slug },
        create: { slug: style.slug, ...data, publishedAt: new Date() },
        update: data,
        select: { id: true },
      });

      const views = ["front", "back", "side", "detail"];
      for (const [position, view] of views.entries()) {
        const legacySuffix = view === "front" ? "" : `-${view}`;
        const modelSuffix = view === "front" ? "-model" : `-${view}-model`;
        const modelFile = `${style.key}${modelSuffix}.jpg`;
        const targetFile = fs.existsSync(path.join(MEDIA_DIR, modelFile))
          ? modelFile
          : `${style.key}${legacySuffix}.jpg`;
        const url = `/media/products/women-tops-shirts/${targetFile}`;
        const legacyUrl = `/media/products/women-tops-shirts/${style.key}${legacySuffix}.jpg`;
        await upsertProductImage(tx, product.id, [url, legacyUrl], {
          url,
          alt: `${style.name} — ${view} view`,
          position,
          colorName: view === "front" ? style.colour : null,
        });
      }

      const extras = style.extraColours ?? [];
      for (const [idx, extra] of extras.entries()) {
        const url = `/media/products/women-tops-shirts/${extra.file}`;
        await upsertProductImage(tx, product.id, [url], {
          url,
          alt: `${style.name} — ${extra.name}`,
          position: views.length + idx,
          colorName: extra.name,
        });
      }

      // Repeated imports must retain each SKU's ID, current price and remaining stock.
      const baseSkuPrefix = `ECO-WTS-${style.key.toUpperCase()}`;
      const variantRows = [
        ...buildVariantRows(product.id, style, style.colour, baseSkuPrefix),
        ...extras.flatMap((extra) =>
          buildVariantRows(product.id, style, extra.name, `${baseSkuPrefix}-${extra.code}`)
        ),
      ];
      totalVariants += variantRows.length;
      await tx.productVariant.createMany({
        data: variantRows,
        skipDuplicates: true,
      });
    }
  }, { maxWait: 20000, timeout: 90000 });

  console.log(`Women → Tops & Shirts: ${styles.length} styles and ${totalVariants} size SKUs imported.`);
}

if (require.main === module) {
  require("dotenv").config();
  const { PrismaClient } = require("@prisma/client");
  const prisma = new PrismaClient();
  seedWomenTops(prisma)
    .catch((error) => {
      console.error("Women's tops import failed:", error.code || error.name);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}

module.exports = { seedWomenTops };

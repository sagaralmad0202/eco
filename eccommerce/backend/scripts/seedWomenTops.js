const styles = [
  {
    key: "tee",
    type: "T-shirts",
    typeSlug: "t-shirts",
    name: "Ivory Cotton Crew-Neck T-Shirt",
    slug: "ivory-cotton-crew-neck-t-shirt",
    colour: "Ivory",
    price: 499,
    description: "An ivory cotton T-shirt with short sleeves and a classic crew neckline.",
  },
  {
    key: "polo",
    type: "Polos",
    typeSlug: "polos",
    name: "Navy Cotton Piqué Polo",
    slug: "navy-cotton-pique-polo",
    colour: "Navy",
    price: 749,
    description: "A short-sleeve navy polo in textured cotton piqué with a button placket.",
  },
  {
    key: "tank",
    type: "Tank Tops",
    typeSlug: "tank-tops",
    name: "Sage Ribbed Tank Top",
    slug: "sage-ribbed-tank-top",
    colour: "Sage",
    price: 399,
    description: "A sleeveless sage-green tank with fine vertical ribbing.",
  },
  {
    key: "crop",
    type: "Crop Tops",
    typeSlug: "crop-tops",
    name: "Terracotta Boxy Crop Top",
    slug: "terracotta-boxy-crop-top",
    colour: "Terracotta",
    price: 549,
    description: "A terracotta crew-neck top with short sleeves, a boxy fit and a cropped hem.",
  },
  {
    key: "blouse",
    type: "Blouses",
    typeSlug: "blouses",
    name: "Plum Tie-Neck Blouse",
    slug: "plum-tie-neck-blouse",
    colour: "Plum",
    price: 899,
    description: "A plum blouse with long sleeves and a soft tie at the neckline.",
  },
  {
    key: "shirt",
    type: "Shirts",
    typeSlug: "shirts",
    name: "Sky Blue Cotton Shirt",
    slug: "sky-blue-cotton-shirt",
    colour: "Sky Blue",
    price: 999,
    description: "A sky-blue cotton shirt with long sleeves, a collar and a button front.",
  },
  {
    key: "tunic",
    type: "Tunics",
    typeSlug: "tunics",
    name: "Mustard Cotton Tunic",
    slug: "mustard-cotton-tunic",
    colour: "Mustard",
    price: 949,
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

async function seedWomenTops(prisma) {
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
        const existingImage = await tx.productImage.findFirst({
          where: {
            productId: product.id,
            OR: [{ url }, { url: legacyUrl }],
          },
          select: { id: true },
        });
        const imageData = { url, alt: `${style.name} — ${view} view`, position };
        if (existingImage) {
          await tx.productImage.update({ where: { id: existingImage.id }, data: imageData });
        } else {
          await tx.productImage.create({ data: { productId: product.id, ...imageData } });
        }
      }

      // Repeated imports must retain each SKU's ID, current price and remaining stock.
      await tx.productVariant.createMany({
        data: sizes.map((size) => ({
          productId: product.id,
          sku: `ECO-WTS-${style.key.toUpperCase()}-${size}`,
          title: `${style.colour} / ${size}`,
          price: style.price,
          stock: 5,
          size,
          sizeSystem: "ALPHA",
          sizeSort: sizeSortKey({ size, sizeSystem: "ALPHA" }),
          colorName: style.colour,
          // Unmapped shades stay null for the merchant to confirm.
          colorFamily: colorFamilyForShade(style.colour).family,
          needsReview: !colorFamilyForShade(style.colour).confident,
        })),
        skipDuplicates: true,
      });
    }
  }, { maxWait: 20000, timeout: 90000 });

  console.log(`Women → Tops & Shirts: ${styles.length} styles and ${styles.length * sizes.length} size SKUs imported.`);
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

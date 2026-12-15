#!/usr/bin/env node

// Men → Indian Wear: 8 products (Kurtas, Kurta-Pyjama Sets, Nehru Jackets,
// Sherwanis, Dhotis, Mundus, Veshtis, Lungis), 96 variants and 128 photos.
//
// Photos come from the repo-root staging folder eco/MenIndianWear/ (git-ignored),
// named "<style-key>-<colour-slug>-<view>.png" with view front|back|side|detail,
// e.g. "silk-sherwani-midnight-navy-front.png". They are uploaded to Cloudinary as
//   products/men-indian-wear/<style-key>/<colour-slug>-<view>-<md5:8>
// and their secure_url, public_id and asset_id are stored on products and
// product_images. The first colour listed is the product's hero image.
//
//   node scripts/seedMenIndianWear.js                    dry run: match files, write nothing
//   node scripts/seedMenIndianWear.js --apply            upload to Cloudinary + seed the database
//   node scripts/seedMenIndianWear.js --apply --products-only
//                                                         seed records from already-uploaded images
//
// MEN_INDIAN_WEAR_DIR overrides the photo folder. Safe to re-run; see
// scripts/lib/cloudinaryCatalogueSeed.js for the guarantees.

const path = require("node:path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const { createCatalogueSeeder } = require("./lib/cloudinaryCatalogueSeed");

const MEDIA_DIR = process.env.MEN_INDIAN_WEAR_DIR || path.resolve(__dirname, "../../../MenIndianWear");

const STYLES = [
  {
    key: "cotton-kurta",
    productSlug: "mens-straight-cotton-kurta",
    name: "Men's Straight Cotton Kurta",
    categorySlug: "men-kurtas",
    description:
      "Breathable knee-length straight kurta in 100% woven cotton featuring a mandarin collar, neat button placket, full sleeves, and side slits.",
    fabric: "cotton",
    fibreComposition: "100% cotton",
    patterns: ["solid"],
    occasions: ["festive", "everyday"],
    attributes: { kurtaShape: "straight", length: "knee", sleeve: "full", neckline: "mandarin", work: "solid" },
    sizeSystem: "ALPHA",
    sizes: ["S", "M", "L", "XL", "2XL"],
    colors: ["Ivory", "Navy", "Olive", "Mustard"],
    skuPrefix: "ECO-MIW-KRTA",
    price: 1199,
    compareAtPrice: 2299,
  },
  {
    key: "kurta-pyjama-set",
    productSlug: "mens-festive-cotton-silk-kurta-pyjama-set",
    name: "Men's Festive Cotton-Silk Kurta-Pyjama Set",
    categorySlug: "men-kurta-pyjama-sets",
    description:
      "Two-piece festive set pairing a subtly lustrous cotton-silk straight kurta with a mandarin collar and matching drawstring pyjama.",
    fabric: "silk",
    fibreComposition: "70% cotton, 30% silk",
    patterns: ["solid"],
    occasions: ["festive", "wedding"],
    attributes: {
      kurtaShape: "straight",
      length: "knee",
      sleeve: "full",
      neckline: "mandarin",
      work: "woven",
      setContents: "kurta-pyjama",
    },
    sizeSystem: "ALPHA",
    sizes: ["S", "M", "L", "XL", "2XL"],
    colors: ["Beige", "Maroon", "Teal", "Navy"],
    skuPrefix: "ECO-MIW-KPST",
    price: 2299,
    compareAtPrice: 4299,
  },
  {
    key: "nehru-jacket",
    productSlug: "mens-textured-linen-blend-nehru-jacket",
    name: "Men's Textured Linen-Blend Nehru Jacket",
    categorySlug: "men-nehru-jackets",
    description:
      "Structured sleeveless Nehru jacket in a textured linen-cotton blend with a mandarin collar, full button front, welt chest pocket, and waist pockets.",
    fabric: "linen",
    fibreComposition: "55% linen, 45% cotton",
    patterns: ["solid"],
    occasions: ["festive", "wedding"],
    attributes: { length: "hip", sleeve: "sleeveless", neckline: "mandarin", work: "textured" },
    sizeSystem: "ALPHA",
    sizes: ["S", "M", "L", "XL", "2XL"],
    colors: ["Sand", "Navy", "Olive", "Black"],
    skuPrefix: "ECO-MIW-NHRJ",
    price: 1899,
    compareAtPrice: 3499,
  },
  {
    key: "silk-sherwani",
    productSlug: "mens-embroidered-silk-blend-sherwani",
    name: "Men's Embroidered Silk-Blend Sherwani",
    categorySlug: "men-sherwanis",
    description:
      "Ceremonial silk-blend sherwani with tonal thread embroidery along the mandarin collar and placket, tailored structured shoulders, and matching churidar.",
    fabric: "silk",
    fibreComposition: "80% silk, 20% polyester",
    patterns: ["solid"],
    occasions: ["wedding", "festive"],
    attributes: {
      kurtaShape: "structured",
      length: "below-knee",
      sleeve: "full",
      neckline: "mandarin",
      work: "embroidered",
      setContents: "sherwani-churidar",
    },
    sizeSystem: "ALPHA",
    sizes: ["S", "M", "L", "XL", "2XL"],
    colors: ["Ivory", "Gold", "Wine", "Midnight Navy"],
    skuPrefix: "ECO-MIW-SHRW",
    price: 6999,
    compareAtPrice: 12999,
  },
  {
    key: "cotton-dhoti",
    productSlug: "mens-pure-cotton-zari-border-dhoti",
    name: "Men's Pure Cotton Zari-Border Dhoti",
    categorySlug: "men-dhotis",
    description:
      "Traditional unstitched pure cotton dhoti finished with a classic woven gold zari border for festive rituals and wedding occasions.",
    fabric: "cotton",
    fibreComposition: "100% cotton",
    patterns: ["solid"],
    occasions: ["festive", "wedding"],
    attributes: { length: "full", work: "zari-border" },
    sizeSystem: "ONE_SIZE",
    sizes: ["One Size"],
    colors: ["Cream", "White", "Gold", "Maroon"],
    skuPrefix: "ECO-MIW-DHTI",
    price: 899,
    compareAtPrice: 1699,
  },
  {
    key: "kasavu-mundu",
    productSlug: "mens-kerala-cotton-kasavu-mundu",
    name: "Men's Kerala Cotton Kasavu Mundu",
    categorySlug: "men-mundus",
    description:
      "Authentic handloom cotton Kerala mundu woven with a lustrous traditional gold kasavu border and soft breathable drape.",
    fabric: "cotton",
    fibreComposition: "100% handloom cotton",
    patterns: ["solid"],
    occasions: ["festive", "wedding"],
    attributes: { length: "full", work: "kasavu-border" },
    sizeSystem: "ONE_SIZE",
    sizes: ["One Size"],
    colors: ["Off-White", "Cream", "Gold", "White"],
    skuPrefix: "ECO-MIW-MNDU",
    price: 999,
    compareAtPrice: 1899,
  },
  {
    key: "cotton-veshti",
    productSlug: "mens-traditional-cotton-silk-border-veshti",
    name: "Men's Traditional Cotton-Silk Border Veshti",
    categorySlug: "men-veshtis",
    description:
      "Classic South Indian woven cotton veshti accented with a rich contrast silk-zari border for ceremonies and festive wear.",
    fabric: "cotton",
    fibreComposition: "85% cotton, 15% silk border",
    patterns: ["solid"],
    occasions: ["festive", "wedding"],
    attributes: { length: "full", work: "zari-border" },
    sizeSystem: "ONE_SIZE",
    sizes: ["One Size"],
    colors: ["Ivory", "White", "Beige", "Gold"],
    skuPrefix: "ECO-MIW-VSHT",
    price: 949,
    compareAtPrice: 1799,
  },
  {
    key: "cotton-lungi",
    productSlug: "mens-handloom-checked-cotton-lungi",
    name: "Men's Handloom Checked Cotton Lungi",
    categorySlug: "men-lungis",
    description:
      "Lightweight everyday lungi in 100% combed handloom cotton with classic yarn-dyed checks for breathable all-day comfort.",
    fabric: "cotton",
    fibreComposition: "100% combed cotton",
    patterns: ["checked"],
    occasions: ["lounge", "everyday"],
    attributes: { length: "full", work: "woven" },
    sizeSystem: "ONE_SIZE",
    sizes: ["One Size"],
    colors: ["Blue", "Green", "Maroon", "Brown"],
    skuPrefix: "ECO-MIW-LNGI",
    price: 499,
    compareAtPrice: 899,
  },
];

// SKU colour codes. Unchanged from the first import so existing SKUs (and
// their stock) are reused.
const COLOR_CODES = {
  Ivory: "IVR",
  Navy: "NVY",
  Olive: "OLV",
  Mustard: "MST",
  Maroon: "MRN",
  Teal: "TEL",
  Beige: "BGE",
  Sand: "SND",
  Black: "BLK",
  "Midnight Navy": "MNV",
  Wine: "WIN",
  Gold: "GLD",
  White: "WHT",
  Cream: "CRM",
  "Off-White": "OFW",
  Blue: "BLU",
  Green: "GRN",
  Brown: "BRN",
};

const seeder = createCatalogueSeeder({
  label: "Men Indian Wear",
  mediaDir: MEDIA_DIR,
  cloudinaryFolder: "products/men-indian-wear",
  stateFile: path.resolve(__dirname, "data/men-indian-wear-cloudinary.json"),
  tag: "eco-men-indian-wear",
  categorySlugs: [
    "men",
    "men-indian-wear",
    "men-kurtas",
    "men-kurta-pyjama-sets",
    "men-nehru-jackets",
    "men-sherwanis",
    "men-dhotis",
    "men-mundus",
    "men-veshtis",
    "men-lungis",
  ],
  styles: STYLES,
  colorCodes: COLOR_CODES,
});

if (require.main === module) seeder.main();

module.exports = {
  seedMenIndianWear: seeder.run,
  collectLocalAssets: seeder.collectLocalAssets,
  buildVariantRows: seeder.buildVariantRows,
  STYLES,
};

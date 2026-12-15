#!/usr/bin/env node

// Men → Jeans & Bottomwear: 5 products (Jeans, Chinos, Formal Trousers,
// Cargos, Shorts), 100 variants and 80 photos.
//
// Photos come from the staging folder eco/local/media/MenJeansBottomwear/
// (git-ignored), named "<style-key>-<colour-slug>-<view>.png" with view
// front|back|side|detail, e.g. "slim-tapered-jeans-dark-indigo-front.png".
// They are uploaded to Cloudinary as
//   products/men-jeans-bottomwear/<style-key>/<colour-slug>-<view>-<md5:8>
// and their secure_url, public_id and asset_id are stored on products and
// product_images. The first colour listed is the product's hero image.
//
// Colour names follow the photo filenames (confirmed 2026-12-15).
//
//   node scripts/seedMenJeansBottomwear.js                dry run: match files, write nothing
//   node scripts/seedMenJeansBottomwear.js --apply        upload to Cloudinary + seed the database
//   node scripts/seedMenJeansBottomwear.js --apply --products-only
//                                                         seed records from already-uploaded images
//
// MEN_JEANS_BOTTOMWEAR_DIR overrides the photo folder. Safe to re-run; see
// scripts/lib/cloudinaryCatalogueSeed.js for the guarantees.

const path = require("node:path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const { createCatalogueSeeder } = require("./lib/cloudinaryCatalogueSeed");

const MEDIA_DIR =
  process.env.MEN_JEANS_BOTTOMWEAR_DIR || path.resolve(__dirname, "../../../local/media/MenJeansBottomwear");

const WAIST_SIZES = ["28", "30", "32", "34", "36"];

const STYLES = [
  {
    key: "slim-tapered-jeans",
    productSlug: "mens-slim-tapered-stretch-jeans",
    name: "Men's Slim Tapered Stretch Jeans",
    categorySlug: "men-jeans",
    description:
      "Mid-rise slim tapered jeans in comfort-stretch cotton denim with classic five-pocket styling, a zip fly, and a clean tapered ankle.",
    fabric: "denim",
    fibreComposition: "98% cotton, 2% elastane",
    patterns: ["solid"],
    occasions: ["everyday", "party"],
    attributes: { rise: "mid", legShape: "tapered", stretch: "stretch", length: "full" },
    sizeSystem: "WAIST",
    sizes: WAIST_SIZES,
    colors: ["Dark Indigo", "Mid Indigo", "Light Blue", "Black"],
    skuPrefix: "ECO-MJB-SLTJ",
    price: 1599,
    compareAtPrice: 2999,
  },
  {
    key: "slim-cotton-chinos",
    productSlug: "mens-slim-fit-stretch-cotton-chinos",
    name: "Men's Slim-Fit Stretch Cotton Chinos",
    categorySlug: "men-chinos",
    description:
      "Versatile slim-fit chinos in soft brushed cotton twill with a touch of stretch, slant side pockets, and buttoned back welt pockets.",
    fabric: "cotton",
    fibreComposition: "97% cotton, 3% elastane",
    patterns: ["solid"],
    occasions: ["work", "everyday"],
    attributes: { rise: "mid", legShape: "slim", stretch: "stretch", length: "full" },
    sizeSystem: "WAIST",
    sizes: WAIST_SIZES,
    colors: ["Khaki Beige", "Navy", "Olive", "Charcoal"],
    skuPrefix: "ECO-MJB-SLCH",
    price: 1299,
    compareAtPrice: 2499,
  },
  {
    key: "tailored-formal-trousers",
    productSlug: "mens-tailored-slim-formal-trousers",
    name: "Men's Tailored Slim Formal Trousers",
    categorySlug: "men-formal-trousers",
    description:
      "Sharply tailored flat-front formal trousers in a smooth wrinkle-resistant suiting blend with a pressed crease, hook-and-bar closure, and jetted back pockets.",
    fabric: "blend",
    fibreComposition: "65% polyester, 33% viscose, 2% elastane",
    patterns: ["solid"],
    occasions: ["work", "party"],
    attributes: { rise: "mid", legShape: "slim", stretch: "low-stretch", length: "full" },
    sizeSystem: "WAIST",
    sizes: WAIST_SIZES,
    colors: ["Charcoal Grey", "Navy", "Black", "Taupe Beige"],
    skuPrefix: "ECO-MJB-TFTR",
    price: 1499,
    compareAtPrice: 2799,
  },
  {
    key: "cotton-cargo-trousers",
    productSlug: "mens-relaxed-cotton-cargo-trousers",
    name: "Men's Relaxed Cotton Cargo Trousers",
    categorySlug: "men-cargos",
    description:
      "Utility cargo trousers in durable 100% cotton twill with a relaxed straight leg, flap-closure side cargo pockets, and a drawcord-adjustable hem.",
    fabric: "cotton",
    fibreComposition: "100% cotton",
    patterns: ["solid"],
    occasions: ["everyday"],
    attributes: { rise: "mid", legShape: "relaxed", stretch: "non-stretch", length: "full" },
    sizeSystem: "WAIST",
    sizes: WAIST_SIZES,
    colors: ["Olive", "Sand", "Black", "Charcoal"],
    skuPrefix: "ECO-MJB-CGTR",
    price: 1399,
    compareAtPrice: 2599,
  },
  {
    key: "cotton-chino-shorts",
    productSlug: "mens-cotton-stretch-chino-shorts",
    name: "Men's Cotton Stretch Chino Shorts",
    categorySlug: "men-shorts",
    description:
      "Easy above-knee chino shorts in breathable stretch cotton twill with slant side pockets, a buttoned back pocket, and a neat turned-up hem.",
    fabric: "cotton",
    fibreComposition: "98% cotton, 2% elastane",
    patterns: ["solid"],
    occasions: ["everyday", "lounge"],
    attributes: { rise: "mid", legShape: "straight", stretch: "stretch", length: "above-knee" },
    sizeSystem: "WAIST",
    sizes: WAIST_SIZES,
    colors: ["Stone Beige", "Navy", "Olive", "Charcoal"],
    skuPrefix: "ECO-MJB-CHSH",
    price: 899,
    compareAtPrice: 1599,
  },
];

const COLOR_CODES = {
  "Dark Indigo": "DIN",
  "Mid Indigo": "MIN",
  "Light Blue": "LBL",
  Black: "BLK",
  "Khaki Beige": "KHB",
  Navy: "NVY",
  Olive: "OLV",
  Charcoal: "CHR",
  "Charcoal Grey": "CHG",
  "Taupe Beige": "TPB",
  Sand: "SND",
  "Stone Beige": "STB",
};

const seeder = createCatalogueSeeder({
  label: "Men Jeans & Bottomwear",
  mediaDir: MEDIA_DIR,
  cloudinaryFolder: "products/men-jeans-bottomwear",
  stateFile: path.resolve(__dirname, "data/men-jeans-bottomwear-cloudinary.json"),
  tag: "eco-men-jeans-bottomwear",
  categorySlugs: [
    "men",
    "men-jeans-bottomwear",
    "men-jeans",
    "men-chinos",
    "men-formal-trousers",
    "men-cargos",
    "men-shorts",
  ],
  styles: STYLES,
  colorCodes: COLOR_CODES,
});

if (require.main === module) seeder.main();

module.exports = {
  seedMenJeansBottomwear: seeder.run,
  collectLocalAssets: seeder.collectLocalAssets,
  buildVariantRows: seeder.buildVariantRows,
  STYLES,
};

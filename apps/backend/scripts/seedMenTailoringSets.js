#!/usr/bin/env node

// Men → Tailoring & Sets: 4 products (Suits, Blazers, Waistcoats, Co-ord Sets),
// 96 variants and 64 photos.
//
// Photos come from the staging folder eco/MenTailoringSets/ (git-ignored),
// named "<style-key>-<colour-slug>-<view>.png" with view front|back|side|detail,
// e.g. "tailored-two-piece-suit-navy-front.png". They are uploaded to Cloudinary as
//   products/men-tailoring-sets/<style-key>/<colour-slug>-<view>-<md5:8>
// and their secure_url, public_id and asset_id are stored on products and
// product_images. The first colour listed is the product's hero image.
//
//   node scripts/seedMenTailoringSets.js                    dry run: match files, write nothing
//   node scripts/seedMenTailoringSets.js --apply            upload to Cloudinary + seed the database
//   node scripts/seedMenTailoringSets.js --apply --products-only
//                                                           seed records from already-uploaded images
//
// MEN_TAILORING_SETS_DIR overrides the photo folder. Safe to re-run; see
// scripts/lib/cloudinaryCatalogueSeed.js for the guarantees.

const path = require("node:path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const { createCatalogueSeeder } = require("./lib/cloudinaryCatalogueSeed");

const MEDIA_DIR = process.env.MEN_TAILORING_SETS_DIR || path.resolve(__dirname, "../../../MenTailoringSets");

const ALPHA_SIZES = ["XS", "S", "M", "L", "XL", "2XL"];

const STYLES = [
  {
    key: "tailored-two-piece-suit",
    productSlug: "mens-tailored-two-piece-suit",
    name: "Men's Tailored Two-Piece Suit",
    categorySlug: "men-suits",
    description:
      "Structured two-piece suit in a breathable wool-viscose suiting blend featuring a two-button notch-lapel jacket with full satin lining and matching flat-front tailored trousers.",
    fabric: "blend",
    fibreComposition: "65% polyester, 32% viscose, 3% elastane",
    patterns: ["solid"],
    occasions: ["work", "wedding", "party"],
    attributes: {
      fit: "tailored",
      length: "regular",
      lining: "lined",
      closure: "button",
    },
    sizeSystem: "ALPHA",
    sizes: ALPHA_SIZES,
    colors: ["Navy", "Charcoal", "Black", "Beige"],
    skuPrefix: "ECO-MTS-SUIT",
    price: 5999,
    compareAtPrice: 10999,
  },
  {
    key: "single-breasted-blazer",
    productSlug: "mens-single-breasted-blazer",
    name: "Men's Single-Breasted Blazer",
    categorySlug: "men-blazers",
    description:
      "Refined single-breasted blazer with notch lapels, a two-button front closure, welt chest pocket, flap waist pockets, and smooth interior lining for smart-casual or formal layering.",
    fabric: "blend",
    fibreComposition: "70% polyester, 28% viscose, 2% elastane",
    patterns: ["solid"],
    occasions: ["work", "party", "everyday"],
    attributes: {
      fit: "slim",
      length: "regular",
      lining: "lined",
      closure: "button",
    },
    sizeSystem: "ALPHA",
    sizes: ALPHA_SIZES,
    colors: ["Navy", "Black", "Olive", "Camel"],
    skuPrefix: "ECO-MTS-BLZR",
    price: 3499,
    compareAtPrice: 6499,
  },
  {
    key: "tailored-waistcoat",
    productSlug: "mens-tailored-waistcoat",
    name: "Men's Tailored Waistcoat",
    categorySlug: "men-waistcoats",
    description:
      "Crisp V-neck tailored waistcoat with a five-button front, welt pockets, full back lining, and an adjustable cinch strap for sharp layering under suits or over shirts.",
    fabric: "blend",
    fibreComposition: "68% polyester, 30% viscose, 2% elastane",
    patterns: ["solid"],
    occasions: ["work", "wedding", "festive"],
    attributes: {
      fit: "tailored",
      length: "cropped",
      lining: "lined",
      closure: "button",
    },
    sizeSystem: "ALPHA",
    sizes: ALPHA_SIZES,
    colors: ["Charcoal", "Navy", "Beige", "Maroon"],
    skuPrefix: "ECO-MTS-WSTC",
    price: 1799,
    compareAtPrice: 3299,
  },
  {
    key: "linen-coord-set",
    productSlug: "mens-linen-co-ord-set",
    name: "Men's Linen Co-ord Set",
    categorySlug: "men-co-ord-sets",
    description:
      "Relaxed two-piece linen-cotton co-ord set pairing an unlined button-front overshirt jacket with matching relaxed-tapered drawstring trousers.",
    fabric: "linen",
    fibreComposition: "55% linen, 45% cotton",
    patterns: ["solid"],
    occasions: ["everyday", "party", "lounge"],
    attributes: {
      fit: "relaxed",
      length: "regular",
      lining: "unlined",
      closure: "button",
    },
    sizeSystem: "ALPHA",
    sizes: ALPHA_SIZES,
    colors: ["Sand", "Olive", "Navy", "Black"],
    skuPrefix: "ECO-MTS-CORD",
    price: 2999,
    compareAtPrice: 5499,
  },
];

const COLOR_CODES = {
  Navy: "NVY",
  Charcoal: "CHR",
  Black: "BLK",
  Beige: "BGE",
  Olive: "OLV",
  Camel: "CML",
  Maroon: "MRN",
  Sand: "SND",
};

const seeder = createCatalogueSeeder({
  label: "Men Tailoring & Sets",
  mediaDir: MEDIA_DIR,
  cloudinaryFolder: "products/men-tailoring-sets",
  stateFile: path.resolve(__dirname, "data/men-tailoring-sets-cloudinary.json"),
  tag: "eco-men-tailoring-sets",
  categorySlugs: [
    "men",
    "men-tailoring-sets",
    "men-suits",
    "men-blazers",
    "men-waistcoats",
    "men-co-ord-sets",
  ],
  styles: STYLES,
  colorCodes: COLOR_CODES,
});

if (require.main === module) seeder.main();

module.exports = {
  seedMenTailoringSets: seeder.run,
  collectLocalAssets: seeder.collectLocalAssets,
  buildVariantRows: seeder.buildVariantRows,
  STYLES,
};

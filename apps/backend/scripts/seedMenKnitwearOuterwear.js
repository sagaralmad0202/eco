#!/usr/bin/env node

// Men → Knitwear & Outerwear: 6 products (Sweaters, Cardigans, Sweatshirts,
// Hoodies, Jackets, Coats), 144 variants and 96 photos.
//
// Photos come from eco/images/knitwear-outerwear-complete-96-images/<type>/
// (git-ignored), named "<style-key>-<colour-slug>-<view>.png" with view
// front|side|back|detail, e.g. "crewneck-sweater-navy-front.png".
// They are uploaded to Cloudinary as
//   products/men-knitwear-outerwear/<style-key>/<colour-slug>-<view>-<md5:8>
// and their secure_url, public_id and asset_id are stored on products and
// product_images in front, side, back, detail order. The first colour listed
// is the product's hero image.
//
//   node scripts/seedMenKnitwearOuterwear.js                dry run: match files, write nothing
//   node scripts/seedMenKnitwearOuterwear.js --apply        upload to Cloudinary + seed the database
//   node scripts/seedMenKnitwearOuterwear.js --apply --products-only
//                                                           seed records from already-uploaded images
//
// MEN_KNITWEAR_OUTERWEAR_DIR overrides the photo folder. Safe to re-run; see
// scripts/lib/cloudinaryCatalogueSeed.js for the guarantees.

const path = require("node:path");
require("dotenv").config({ path: path.resolve(__dirname, "../.env") });

const { createCatalogueSeeder } = require("./lib/cloudinaryCatalogueSeed");

const MEDIA_DIR =
  process.env.MEN_KNITWEAR_OUTERWEAR_DIR ||
  path.resolve(__dirname, "../../../images/knitwear-outerwear-complete-96-images");

const ALPHA_SIZES = ["XS", "S", "M", "L", "XL", "2XL"];

const STYLES = [
  {
    key: "crewneck-sweater",
    productSlug: "mens-crewneck-sweater",
    name: "Men's Crewneck Sweater",
    categorySlug: "men-sweaters",
    description:
      "Midweight fine-gauge knit crewneck sweater in soft combed cotton-merino blend with ribbed collar, cuffs, and hem for effortless everyday layering.",
    fabric: "knit",
    fibreComposition: "80% cotton, 20% merino wool",
    patterns: ["solid"],
    occasions: ["everyday", "work"],
    attributes: {
      fit: "regular",
      neckline: "crew",
      sleeve: "long",
      length: "regular",
      lining: "unlined",
      hood: "none",
      closure: "pullover",
    },
    sizeSystem: "ALPHA",
    sizes: ALPHA_SIZES,
    colors: ["Navy", "Forest Green", "Heather Grey", "Burgundy"],
    skuPrefix: "ECO-MKO-CRSW",
    price: 1899,
    compareAtPrice: 3499,
  },
  {
    key: "button-cardigan",
    productSlug: "mens-button-cardigan",
    name: "Men's Button Cardigan",
    categorySlug: "men-cardigans",
    description:
      "Classic V-neck button-front cardigan in breathable midweight knit with horn-style buttons, ribbed trims, and patch waist pockets.",
    fabric: "knit",
    fibreComposition: "75% cotton, 25% wool",
    patterns: ["solid"],
    occasions: ["work", "everyday"],
    attributes: {
      fit: "regular",
      neckline: "v-neck",
      sleeve: "long",
      length: "regular",
      lining: "unlined",
      hood: "none",
      closure: "button",
    },
    sizeSystem: "ALPHA",
    sizes: ALPHA_SIZES,
    colors: ["Black", "Navy", "Heather Grey", "Camel"],
    skuPrefix: "ECO-MKO-CRDG",
    price: 2199,
    compareAtPrice: 3999,
  },
  {
    key: "fleece-sweatshirt",
    productSlug: "mens-fleece-sweatshirt",
    name: "Men's Fleece Sweatshirt",
    categorySlug: "men-sweatshirts",
    description:
      "Brushed-back cotton fleece crewneck sweatshirt with classic V-stitch neckline detail, dropped shoulders, and snug ribbed cuffs and waistband.",
    fabric: "cotton",
    fibreComposition: "85% cotton, 15% polyester fleece",
    patterns: ["solid"],
    occasions: ["everyday", "lounge"],
    attributes: {
      fit: "relaxed",
      neckline: "crew",
      sleeve: "long",
      length: "regular",
      lining: "fleece",
      hood: "none",
      closure: "pullover",
    },
    sizeSystem: "ALPHA",
    sizes: ALPHA_SIZES,
    colors: ["Navy", "Heather Grey", "Olive Green", "Black"],
    skuPrefix: "ECO-MKO-SWSH",
    price: 1499,
    compareAtPrice: 2799,
  },
  {
    key: "fleece-hoodie",
    productSlug: "mens-fleece-hoodie",
    name: "Men's Fleece Hoodie",
    categorySlug: "men-hoodies",
    description:
      "Warm brushed cotton-blend pullover hoodie featuring a double-lined drawstring hood, roomy kangaroo pocket, and ribbed cuffs and hem.",
    fabric: "cotton",
    fibreComposition: "80% cotton, 20% polyester fleece",
    patterns: ["solid"],
    occasions: ["everyday", "lounge"],
    attributes: {
      fit: "relaxed",
      neckline: "hooded",
      sleeve: "long",
      length: "regular",
      lining: "fleece",
      hood: "drawstring",
      closure: "pullover",
    },
    sizeSystem: "ALPHA",
    sizes: ALPHA_SIZES,
    colors: ["Navy", "Heather Grey", "Olive Green", "Black"],
    skuPrefix: "ECO-MKO-HOOD",
    price: 1699,
    compareAtPrice: 3199,
  },
  {
    key: "bomber-jacket",
    productSlug: "mens-bomber-jacket",
    name: "Men's Bomber Jacket",
    categorySlug: "men-jackets",
    description:
      "Water-repellent twill bomber jacket with a ribbed stand collar, full metal zip front, angled snap-flap hand pockets, and smooth quilted lining.",
    fabric: "blend",
    fibreComposition: "65% cotton, 35% nylon shell; 100% polyester lining",
    patterns: ["solid"],
    occasions: ["everyday", "party"],
    attributes: {
      fit: "regular",
      neckline: "collared",
      sleeve: "long",
      length: "hip",
      lining: "lined",
      hood: "none",
      closure: "zip",
    },
    sizeSystem: "ALPHA",
    sizes: ALPHA_SIZES,
    colors: ["Navy", "Olive", "Black", "Tan"],
    skuPrefix: "ECO-MKO-BMBJ",
    price: 3299,
    compareAtPrice: 5999,
  },
  {
    key: "wool-overcoat",
    productSlug: "mens-wool-overcoat",
    name: "Men's Wool Overcoat",
    categorySlug: "men-coats",
    description:
      "Tailored single-breasted wool-blend overcoat with structured notch lapels, concealed button placket, welt side pockets, and full satin lining.",
    fabric: "wool",
    fibreComposition: "70% wool, 30% polyester; 100% viscose lining",
    patterns: ["solid"],
    occasions: ["work", "party", "wedding"],
    attributes: {
      fit: "tailored",
      neckline: "collared",
      sleeve: "long",
      length: "below-knee",
      lining: "lined",
      hood: "none",
      closure: "button",
    },
    sizeSystem: "ALPHA",
    sizes: ALPHA_SIZES,
    colors: ["Camel", "Charcoal", "Navy", "Black"],
    skuPrefix: "ECO-MKO-COAT",
    price: 5499,
    compareAtPrice: 9999,
  },
];

const COLOR_CODES = {
  Navy: "NVY",
  "Forest Green": "FGR",
  "Heather Grey": "HGR",
  Burgundy: "BRG",
  Black: "BLK",
  Camel: "CML",
  "Olive Green": "OGR",
  Olive: "OLV",
  Tan: "TAN",
  Charcoal: "CHR",
};

const seeder = createCatalogueSeeder({
  label: "Men Knitwear & Outerwear",
  mediaDir: MEDIA_DIR,
  recursive: true,
  views: ["front", "side", "back", "detail"],
  cloudinaryFolder: "products/men-knitwear-outerwear",
  stateFile: path.resolve(__dirname, "data/men-knitwear-outerwear-cloudinary.json"),
  tag: "eco-men-knitwear-outerwear",
  categorySlugs: [
    "men",
    "men-knitwear-outerwear",
    "men-sweaters",
    "men-cardigans",
    "men-sweatshirts",
    "men-hoodies",
    "men-jackets",
    "men-coats",
  ],
  styles: STYLES,
  colorCodes: COLOR_CODES,
});

if (require.main === module) seeder.main();

module.exports = {
  seedMenKnitwearOuterwear: seeder.run,
  collectLocalAssets: seeder.collectLocalAssets,
  buildVariantRows: seeder.buildVariantRows,
  STYLES,
};

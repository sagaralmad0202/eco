-- Clothing catalogue (requirement.md): structured size and colour on variants,
-- clothing attributes on products, category metadata, secondary listings.
-- Schema only — reclassifying and retiring existing products is done by
-- scripts/migrateClothingCatalogue.js so it can be previewed first.

ALTER TABLE "categories"
  ADD COLUMN "sortOrder" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "sizeSystems" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "filters" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "retiredAt" TIMESTAMP(3);

ALTER TABLE "products"
  ADD COLUMN "fabric" TEXT,
  ADD COLUMN "fibreComposition" TEXT,
  ADD COLUMN "patterns" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "occasions" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "attributes" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN "careInstructions" TEXT,
  ADD COLUMN "sizeChart" JSONB,
  ADD COLUMN "publishedAt" TIMESTAMP(3),
  ADD COLUMN "retiredAt" TIMESTAMP(3);

-- Existing products were published when they were created.
UPDATE "products" SET "publishedAt" = "createdAt" WHERE "publishedAt" IS NULL;

ALTER TABLE "product_variants"
  ADD COLUMN "size" TEXT,
  ADD COLUMN "sizeSystem" TEXT,
  ADD COLUMN "sizeSort" INTEGER,
  ADD COLUMN "waist" INTEGER,
  ADD COLUMN "inseam" INTEGER,
  ADD COLUMN "colorName" TEXT,
  ADD COLUMN "colorFamily" TEXT,
  ADD COLUMN "secondaryColorFamilies" TEXT[] DEFAULT ARRAY[]::TEXT[],
  ADD COLUMN "needsReview" BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX "product_variants_colorFamily_idx" ON "product_variants"("colorFamily");
CREATE INDEX "product_variants_sizeSystem_size_idx" ON "product_variants"("sizeSystem", "size");

ALTER TABLE "product_images" ADD COLUMN "colorName" TEXT;

CREATE TABLE "product_listings" (
    "productId" UUID NOT NULL,
    "categoryId" UUID NOT NULL,

    CONSTRAINT "product_listings_pkey" PRIMARY KEY ("productId","categoryId")
);

CREATE INDEX "product_listings_categoryId_idx" ON "product_listings"("categoryId");

ALTER TABLE "product_listings" ADD CONSTRAINT "product_listings_productId_fkey" FOREIGN KEY ("productId") REFERENCES "products"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "product_listings" ADD CONSTRAINT "product_listings_categoryId_fkey" FOREIGN KEY ("categoryId") REFERENCES "categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;

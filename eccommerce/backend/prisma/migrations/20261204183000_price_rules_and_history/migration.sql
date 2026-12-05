-- Prices shoppers can trust (DESIGN.md §8.4; requirement.md §5 and §13).
--
-- "price" is what the shopper pays. "compareAtPrice" is the original price:
-- the MRP printed on the label, or the genuine price before a markdown. The
-- discount shown in the store is always worked out from the two
-- (src/utils/catalogue.js, discountPercent) and never stored, so it can't
-- drift from the prices it describes.

-- 1. An original price that isn't above the selling price is not a discount.
--    Clear any such values so the rule below can be enforced.
UPDATE "product_variants"
SET "compareAtPrice" = NULL
WHERE "compareAtPrice" IS NOT NULL AND "compareAtPrice" <= "price";

-- 2. Enforced by the database, whatever writes the row: API, import, seed or SQL.
ALTER TABLE "product_variants"
  ADD CONSTRAINT "product_variants_price_not_negative" CHECK ("price" >= 0),
  ADD CONSTRAINT "product_variants_original_above_price"
    CHECK ("compareAtPrice" IS NULL OR "compareAtPrice" > "price");

-- 3. Price history per SKU: the evidence behind every "was" price and discount
--    claim, and the source for the lowest price in the last 30 days that India's
--    2026 e-commerce amendment asks stores to show from 1 January 2027.
CREATE TABLE "variant_price_history" (
    "id" BIGSERIAL NOT NULL,
    "variantId" UUID NOT NULL,
    "price" DECIMAL(10,2) NOT NULL,
    "compareAtPrice" DECIMAL(10,2),
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "variant_price_history_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "variant_price_history_variantId_recordedAt_idx" ON "variant_price_history"("variantId", "recordedAt");

ALTER TABLE "variant_price_history" ADD CONSTRAINT "variant_price_history_variantId_fkey" FOREIGN KEY ("variantId") REFERENCES "product_variants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 4. Written by a trigger, so no code path can change a price without a record.
CREATE OR REPLACE FUNCTION "record_variant_price"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'INSERT'
     OR NEW."price" IS DISTINCT FROM OLD."price"
     OR NEW."compareAtPrice" IS DISTINCT FROM OLD."compareAtPrice" THEN
    INSERT INTO "variant_price_history" ("variantId", "price", "compareAtPrice")
    VALUES (NEW."id", NEW."price", NEW."compareAtPrice");
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "product_variants_price_history"
AFTER INSERT OR UPDATE OF "price", "compareAtPrice" ON "product_variants"
FOR EACH ROW EXECUTE FUNCTION "record_variant_price"();

-- 5. Today's prices are where the history starts.
INSERT INTO "variant_price_history" ("variantId", "price", "compareAtPrice")
SELECT "id", "price", "compareAtPrice" FROM "product_variants";

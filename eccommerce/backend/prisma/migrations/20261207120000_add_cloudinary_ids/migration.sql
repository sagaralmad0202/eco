--
-- Additive only: four tables get two nullable text columns each. No existing column,
-- row or index is changed, so the running app is unaffected.
ALTER TABLE "product_images" ADD COLUMN "cloudinaryPublicId" TEXT, ADD COLUMN "cloudinaryAssetId" TEXT;
ALTER TABLE "products"       ADD COLUMN "cloudinaryPublicId" TEXT, ADD COLUMN "cloudinaryAssetId" TEXT;
ALTER TABLE "order_items"    ADD COLUMN "cloudinaryPublicId" TEXT, ADD COLUMN "cloudinaryAssetId" TEXT;
ALTER TABLE "users"          ADD COLUMN "cloudinaryPublicId" TEXT, ADD COLUMN "cloudinaryAssetId" TEXT;

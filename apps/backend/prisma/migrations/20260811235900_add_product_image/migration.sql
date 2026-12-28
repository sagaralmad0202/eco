-- Repair of the history. This column was once added to the database by hand, and
-- the next migration already uses it, so a new database (after a disaster, in CI,
-- for a new developer) could not be built from the migrations.
-- Changes nothing where the column exists.
ALTER TABLE "products" ADD COLUMN IF NOT EXISTS "image" TEXT;

-- Coupons the store applies by itself ("₹250 off applied for you") when the
-- shopper enters no code. Existing coupons keep working only as typed codes.
ALTER TABLE "coupons" ADD COLUMN "autoApply" BOOLEAN NOT NULL DEFAULT false;

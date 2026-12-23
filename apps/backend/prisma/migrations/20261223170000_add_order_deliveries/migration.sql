-- Expected delivery dates set by the admin for one order. Without a row the
-- usual number of days counts (src/utils/delivery.js).
-- Additive only: a new table. No existing table, column or row is changed.
CREATE TABLE "order_deliveries" (
    "orderId" UUID NOT NULL,
    "expectedFrom" DATE NOT NULL,
    "expectedTo" DATE NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "order_deliveries_pkey" PRIMARY KEY ("orderId"),
    CONSTRAINT "order_deliveries_dates_check" CHECK ("expectedFrom" <= "expectedTo")
);

ALTER TABLE "order_deliveries" ADD CONSTRAINT "order_deliveries_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

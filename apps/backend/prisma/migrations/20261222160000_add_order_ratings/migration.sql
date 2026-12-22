-- "Rate your purchase" on the payment success pop-up: one private 1-3 rating per order.
-- Additive only: a new table. No existing table, column or row is changed.
CREATE TABLE "order_ratings" (
    "orderId" UUID NOT NULL,
    "rating" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "order_ratings_pkey" PRIMARY KEY ("orderId"),
    CONSTRAINT "order_ratings_rating_check" CHECK ("rating" BETWEEN 1 AND 3)
);

ALTER TABLE "order_ratings" ADD CONSTRAINT "order_ratings_orderId_fkey" FOREIGN KEY ("orderId") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

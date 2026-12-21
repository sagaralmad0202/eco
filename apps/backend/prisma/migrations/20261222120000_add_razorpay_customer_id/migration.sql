-- Saved cards: each user gets at most one Razorpay customer, created on first use.
-- Additive only: one nullable text column and its unique index. No existing column,
-- row or index is changed, so the running app is unaffected.
-- Card numbers, expiry and CVV are never stored: Razorpay keeps the card as a token
-- under this customer.
ALTER TABLE "users" ADD COLUMN "razorpayCustomerId" TEXT;
CREATE UNIQUE INDEX "users_razorpayCustomerId_key" ON "users"("razorpayCustomerId");

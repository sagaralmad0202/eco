-- Persist provider event IDs so Razorpay redeliveries remain idempotent.
CREATE TYPE "PaymentWebhookStatus" AS ENUM (
    'RECEIVED',
    'PROCESSED',
    'NEEDS_REVIEW',
    'IGNORED',
    'FAILED'
);

CREATE TABLE "payment_webhook_events" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "providerEventId" TEXT NOT NULL,
    "payloadHash" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "providerPaymentId" TEXT,
    "providerOrderId" TEXT,
    "status" "PaymentWebhookStatus" NOT NULL DEFAULT 'RECEIVED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "lastError" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payment_webhook_events_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "payment_webhook_events_providerEventId_key"
    ON "payment_webhook_events"("providerEventId");

CREATE INDEX "payment_webhook_events_status_receivedAt_idx"
    ON "payment_webhook_events"("status", "receivedAt");

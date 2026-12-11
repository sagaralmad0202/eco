-- Privacy (India's DPDP Act):
--   consents                 what each customer agreed to, and when (ACCOUNT, MARKETING)
--   users.ageConfirmedAt     the customer confirmed they are 18 or older
--   users.deletedAt          set when a customer deletes their account (row kept, anonymised)

CREATE TYPE "ConsentPurpose" AS ENUM ('ACCOUNT', 'MARKETING');

ALTER TABLE "users" ADD COLUMN "ageConfirmedAt" TIMESTAMP(3),
ADD COLUMN "deletedAt" TIMESTAMP(3);

CREATE TABLE "consents" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "purpose" "ConsentPurpose" NOT NULL,
    "noticeVersion" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawnAt" TIMESTAMP(3),

    CONSTRAINT "consents_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "consents_userId_purpose_idx" ON "consents"("userId", "purpose");

ALTER TABLE "consents" ADD CONSTRAINT "consents_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

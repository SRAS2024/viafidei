-- @idempotent-recoverable
--
-- Gifts to Via Fidei on /give (src/lib/give, docs/give.md).
--
-- WHY: Via Fidei takes one-time gifts into Averentium's Stripe account through its own
-- server. Each gift is recorded here from the moment its PaymentIntent is asked for, so
-- the thank-you page, the reconciliation timer and the Averentium Console read one record;
-- refunds and disputes are kept beside it. The card-testing guard keeps its counts of
-- failed payments, blocks and ceiling hours in GiftRiskEvent (keyed digests only, pruned
-- after 30 days), and the console's signed requests leave their ids in ConsoleRequestNonce
-- for a few minutes so a replay is refused. No card number, address or email is stored.
--
-- Deploy safety: four new, empty tables with their indexes and one foreign key, each made
-- only if missing, so a retried deploy cannot fail. No existing table is touched.
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS "Donation" (
    "id" TEXT NOT NULL,
    "stripePaymentIntentId" TEXT,
    "stripeChargeId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'created',
    "giftCents" INTEGER NOT NULL,
    "feeCents" INTEGER NOT NULL,
    "totalCents" INTEGER NOT NULL,
    "coverFee" BOOLEAN NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'usd',
    "method" TEXT,
    "cardBrand" TEXT,
    "stripeFeeCents" INTEGER,
    "netCents" INTEGER,
    "refundedCents" INTEGER NOT NULL DEFAULT 0,
    "disputed" BOOLEAN NOT NULL DEFAULT false,
    "disputeStatus" TEXT,
    "disputedCents" INTEGER NOT NULL DEFAULT 0,
    "locale" TEXT NOT NULL,
    "receiptRequested" BOOLEAN NOT NULL DEFAULT false,
    "ipHash" TEXT NOT NULL,
    "networkHash" TEXT NOT NULL,
    "emailHash" TEXT,
    "deviceHash" TEXT NOT NULL,
    "cardHash" TEXT,
    "riskFlag" BOOLEAN NOT NULL DEFAULT false,
    "failureCount" INTEGER NOT NULL DEFAULT 0,
    "succeededAt" TIMESTAMP(3),
    "reconciledAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Donation_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "DonationRefund" (
    "id" TEXT NOT NULL,
    "donationId" TEXT NOT NULL,
    "stripeRefundId" TEXT,
    "requestKey" TEXT,
    "amountCents" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "reason" TEXT,
    "source" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DonationRefund_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "GiftRiskEvent" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "subjectHash" TEXT NOT NULL,
    "eventKey" TEXT NOT NULL,
    "giftCents" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GiftRiskEvent_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "ConsoleRequestNonce" (
    "id" TEXT NOT NULL,
    "bodyHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConsoleRequestNonce_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "Donation_stripePaymentIntentId_key" ON "Donation"("stripePaymentIntentId");

CREATE INDEX IF NOT EXISTS "Donation_createdAt_idx" ON "Donation"("createdAt");

CREATE INDEX IF NOT EXISTS "Donation_status_createdAt_idx" ON "Donation"("status", "createdAt");

CREATE INDEX IF NOT EXISTS "Donation_ipHash_createdAt_idx" ON "Donation"("ipHash", "createdAt");

CREATE INDEX IF NOT EXISTS "Donation_emailHash_createdAt_idx" ON "Donation"("emailHash", "createdAt");

CREATE INDEX IF NOT EXISTS "Donation_deviceHash_createdAt_idx" ON "Donation"("deviceHash", "createdAt");

CREATE UNIQUE INDEX IF NOT EXISTS "DonationRefund_stripeRefundId_key" ON "DonationRefund"("stripeRefundId");

CREATE UNIQUE INDEX IF NOT EXISTS "DonationRefund_requestKey_key" ON "DonationRefund"("requestKey");

CREATE INDEX IF NOT EXISTS "DonationRefund_donationId_idx" ON "DonationRefund"("donationId");

CREATE UNIQUE INDEX IF NOT EXISTS "GiftRiskEvent_eventKey_key" ON "GiftRiskEvent"("eventKey");

CREATE INDEX IF NOT EXISTS "GiftRiskEvent_kind_subject_subjectHash_createdAt_idx" ON "GiftRiskEvent"("kind", "subject", "subjectHash", "createdAt");

CREATE INDEX IF NOT EXISTS "GiftRiskEvent_createdAt_idx" ON "GiftRiskEvent"("createdAt");

CREATE INDEX IF NOT EXISTS "ConsoleRequestNonce_createdAt_idx" ON "ConsoleRequestNonce"("createdAt");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'DonationRefund_donationId_fkey') THEN
    ALTER TABLE "DonationRefund" ADD CONSTRAINT "DonationRefund_donationId_fkey" FOREIGN KEY ("donationId") REFERENCES "Donation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
  END IF;
END $$;

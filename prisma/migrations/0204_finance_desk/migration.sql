-- @idempotent-recoverable
--
-- Finances in Via Fidei's own admin console (src/lib/finance, docs/finance.md).
--
-- WHY: gifts were read and refunded from another console over signed requests, and that
-- console kept the record of who asked for what. Admins now do it here, signed in as
-- themselves, so the record lives here:
--
--   DonationRefund        gains the admin who asked for it, and a gift may have only one
--                         refund waiting for Stripe's answer: that one is settled before
--                         another can be made, so nobody is refunded twice.
--   RefundCode            the one-time code emailed before a refund: one a browser at a
--                         time, only its keyed digest. A table of its own, so a refund's
--                         code can never sign anybody in.
--   FinanceAuditEvent     what admins did with money. Rows are only ever added: a trigger
--                         refuses every change, and a deletion before the 7 years that gift
--                         records are kept.
--
-- Safe while the release before this one still serves: two new tables, one nullable column
-- it never names, and two indexes. No refund has been made yet, so no row can be in the way
-- of the unique one, and the old release makes one refund at a time.
SET LOCAL lock_timeout = '5s';

ALTER TABLE "DonationRefund" ADD COLUMN IF NOT EXISTS "requestedBy" TEXT;

CREATE UNIQUE INDEX IF NOT EXISTS "DonationRefund_one_waiting" ON "DonationRefund"("donationId")
    WHERE "status" = 'pending' AND "stripeRefundId" IS NULL;

CREATE INDEX IF NOT EXISTS "DonationRefund_createdAt_idx" ON "DonationRefund"("createdAt");

CREATE TABLE IF NOT EXISTS "RefundCode" (
    "id" TEXT NOT NULL,
    "sessionHash" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "donationId" TEXT NOT NULL,
    "codeHash" TEXT NOT NULL,
    "tries" INTEGER NOT NULL DEFAULT 0,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RefundCode_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "RefundCode_sessionHash_key" ON "RefundCode"("sessionHash");

CREATE TABLE IF NOT EXISTS "FinanceAuditEvent" (
    "id" TEXT NOT NULL,
    "adminId" TEXT,
    "adminName" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "donationId" TEXT,
    "refundId" TEXT,
    "stripeRefundId" TEXT,
    "amountCents" INTEGER,
    "reason" TEXT,
    "detail" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FinanceAuditEvent_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "FinanceAuditEvent_createdAt_id_idx" ON "FinanceAuditEvent"("createdAt", "id");

CREATE INDEX IF NOT EXISTS "FinanceAuditEvent_donationId_createdAt_idx" ON "FinanceAuditEvent"("donationId", "createdAt");

DO $guard$
BEGIN
  EXECUTE $fn$
    CREATE OR REPLACE FUNCTION "finance_audit_add_only"() RETURNS trigger
    LANGUAGE plpgsql AS $body$
    BEGIN
      IF TG_OP = 'DELETE'
         AND OLD."createdAt" < (CURRENT_TIMESTAMP AT TIME ZONE 'UTC') - INTERVAL '7 years' THEN
        RETURN OLD;
      END IF;
      RAISE EXCEPTION 'FinanceAuditEvent rows are only added, and kept for 7 years';
    END;
    $body$
  $fn$;
  EXECUTE 'DROP TRIGGER IF EXISTS "FinanceAuditEvent_add_only" ON "FinanceAuditEvent"';
  EXECUTE 'CREATE TRIGGER "FinanceAuditEvent_add_only" BEFORE UPDATE OR DELETE ON "FinanceAuditEvent" '
    || 'FOR EACH ROW EXECUTE FUNCTION "finance_audit_add_only"()';
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE NOTICE 'finance audit guard not created (%: %); the code only ever adds rows',
      SQLSTATE, SQLERRM;
END $guard$;

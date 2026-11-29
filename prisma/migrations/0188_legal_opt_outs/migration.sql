-- @idempotent-recoverable
--
-- Arbitration opt-outs (Via Fidei Agreement section 21(l)).
--
-- WHY: an opt-out arrives by email to support@averentium.com and becomes an Averentium
-- Console ticket, but tickets are deleted 3 years after their last activity, and sooner
-- when a member is erased. The Agreement keeps "records of your agreement and of any
-- opt-out" while the account exists and 5 years after it is deleted (section 37), and
-- section 21(n) says an opt-out survives deletion. So each opt-out is recorded here, by
-- an admin, from the ticket: the account (if one matched), a keyed fingerprint of the
-- email address it came from (never the address), the version, the date it was
-- received, the member's first acceptance (to judge the 30 days) and the ticket number.
--
-- Evidence, so append-only: a trigger refuses any change except setting accountDeletedAt
-- (when the account is deleted), and any delete before 5 years after the account was
-- deleted (or, with no account, 5 years after the opt-out was received).
--
-- Deploy safety: one new, empty table, its indexes and its trigger, each created only if
-- missing (trigger replaced in place, in a guarded block). No existing table is touched.
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS "LegalOptOut" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'arbitration',
    "userId" TEXT,
    "emailHmac" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL,
    "firstAcceptedAt" TIMESTAMP(3),
    "ticketRef" TEXT,
    "recordedBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "accountDeletedAt" TIMESTAMP(3),
    CONSTRAINT "LegalOptOut_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "LegalOptOut_userId_idx" ON "LegalOptOut"("userId");
CREATE INDEX IF NOT EXISTS "LegalOptOut_emailHmac_idx" ON "LegalOptOut"("emailHmac");
CREATE INDEX IF NOT EXISTS "LegalOptOut_accountDeletedAt_idx" ON "LegalOptOut"("accountDeletedAt");
CREATE INDEX IF NOT EXISTS "LegalOptOut_receivedAt_idx" ON "LegalOptOut"("receivedAt");

DO $guard$
BEGIN
  EXECUTE $fn$
    CREATE OR REPLACE FUNCTION "legal_opt_out_guard"() RETURNS trigger
    LANGUAGE plpgsql AS $body$
    BEGIN
      IF TG_OP = 'DELETE' THEN
        IF (OLD."accountDeletedAt" IS NOT NULL
            AND OLD."accountDeletedAt" < (CURRENT_TIMESTAMP - INTERVAL '5 years'))
           OR (OLD."userId" IS NULL
            AND OLD."receivedAt" < (CURRENT_TIMESTAMP - INTERVAL '5 years')) THEN
          RETURN OLD;
        END IF;
        RAISE EXCEPTION 'LegalOptOut rows are kept until 5 years after the account is deleted';
      END IF;
      IF NEW."id" IS DISTINCT FROM OLD."id"
         OR NEW."kind" IS DISTINCT FROM OLD."kind"
         OR NEW."userId" IS DISTINCT FROM OLD."userId"
         OR NEW."emailHmac" IS DISTINCT FROM OLD."emailHmac"
         OR NEW."version" IS DISTINCT FROM OLD."version"
         OR NEW."receivedAt" IS DISTINCT FROM OLD."receivedAt"
         OR NEW."firstAcceptedAt" IS DISTINCT FROM OLD."firstAcceptedAt"
         OR NEW."ticketRef" IS DISTINCT FROM OLD."ticketRef"
         OR NEW."recordedBy" IS DISTINCT FROM OLD."recordedBy"
         OR NEW."createdAt" IS DISTINCT FROM OLD."createdAt" THEN
        RAISE EXCEPTION 'LegalOptOut rows cannot be changed, except accountDeletedAt';
      END IF;
      RETURN NEW;
    END;
    $body$
  $fn$;
  EXECUTE 'DROP TRIGGER IF EXISTS "LegalOptOut_guard" ON "LegalOptOut"';
  EXECUTE 'CREATE TRIGGER "LegalOptOut_guard" BEFORE UPDATE OR DELETE ON "LegalOptOut" '
    || 'FOR EACH ROW EXECUTE FUNCTION "legal_opt_out_guard"()';
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE NOTICE 'opt-out guard not created (%: %); the code keeps the rows append-only',
      SQLSTATE, SQLERRM;
END $guard$;

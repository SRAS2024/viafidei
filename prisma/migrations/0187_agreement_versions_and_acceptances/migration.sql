-- @idempotent-recoverable
--
-- The Via Fidei Agreement: its published versions and each person's acceptance.
--
-- WHY: the one Agreement (terms, privacy, giving) is accepted with a click at sign-up and
-- once by every existing member at their next sign-in, on the website and in the apps.
-- The exact words of each version are kept here (with their SHA-256), and each acceptance
-- records the version, the hash of the text shown, the language, the platform, the
-- consents and a keyed fingerprint of the network address (Agreement section 31(k)).
--
-- Both tables are evidence, so they are append-only: a trigger refuses any change to a
-- version, and any change to an acceptance except setting accountDeletedAt (done when
-- the account is deleted; the row is purged 5 years later, Agreement section 37).
--
-- Deploy safety: two new, empty tables, their indexes and triggers, each created only if
-- missing (triggers replaced in place, in a guarded block), so a retried deploy cannot fail. No existing
-- table is touched.
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS "AgreementVersion" (
    "id" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "englishSha256" TEXT NOT NULL,
    "effectiveAt" TIMESTAMP(3) NOT NULL,
    "material" BOOLEAN NOT NULL DEFAULT true,
    "changeSummary" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AgreementVersion_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "AgreementVersion_version_locale_key"
    ON "AgreementVersion"("version", "locale");

CREATE TABLE IF NOT EXISTS "AgreementAcceptance" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "shownLocale" TEXT NOT NULL,
    "shownSha256" TEXT NOT NULL,
    "locale" TEXT NOT NULL,
    "consents" JSONB NOT NULL,
    "method" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "appVersion" TEXT,
    "ipHmac" TEXT,
    "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "accountDeletedAt" TIMESTAMP(3),
    CONSTRAINT "AgreementAcceptance_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "AgreementAcceptance_userId_version_idx"
    ON "AgreementAcceptance"("userId", "version");
CREATE INDEX IF NOT EXISTS "AgreementAcceptance_acceptedAt_idx"
    ON "AgreementAcceptance"("acceptedAt");
CREATE INDEX IF NOT EXISTS "AgreementAcceptance_accountDeletedAt_idx"
    ON "AgreementAcceptance"("accountDeletedAt");

-- The guards (append-only), inside one guarded block: a role that may not create
-- functions or triggers leaves the tables usable, and the code never updates or deletes
-- a version nor changes an acceptance except accountDeletedAt (src/lib/legal/acceptance.ts).
DO $guard$
BEGIN
  -- A version's words never change and are never removed.
  EXECUTE $fn$
    CREATE OR REPLACE FUNCTION "agreement_version_immutable"() RETURNS trigger
    LANGUAGE plpgsql AS $body$
    BEGIN
      RAISE EXCEPTION 'AgreementVersion rows cannot be changed or deleted; publish a new version';
    END;
    $body$
  $fn$;
  EXECUTE 'DROP TRIGGER IF EXISTS "AgreementVersion_immutable" ON "AgreementVersion"';
  EXECUTE 'CREATE TRIGGER "AgreementVersion_immutable" BEFORE UPDATE OR DELETE ON "AgreementVersion" '
    || 'FOR EACH ROW EXECUTE FUNCTION "agreement_version_immutable"()';

  -- An acceptance may only gain accountDeletedAt, and may only be deleted once its
  -- account has been gone for 5 years (the retention sweep).
  EXECUTE $fn$
    CREATE OR REPLACE FUNCTION "agreement_acceptance_guard"() RETURNS trigger
    LANGUAGE plpgsql AS $body$
    BEGIN
      IF TG_OP = 'DELETE' THEN
        IF OLD."accountDeletedAt" IS NOT NULL
           AND OLD."accountDeletedAt" < (CURRENT_TIMESTAMP - INTERVAL '5 years') THEN
          RETURN OLD;
        END IF;
        RAISE EXCEPTION 'AgreementAcceptance rows are kept until 5 years after the account is deleted';
      END IF;
      IF NEW."id" IS DISTINCT FROM OLD."id"
         OR NEW."userId" IS DISTINCT FROM OLD."userId"
         OR NEW."version" IS DISTINCT FROM OLD."version"
         OR NEW."sha256" IS DISTINCT FROM OLD."sha256"
         OR NEW."shownLocale" IS DISTINCT FROM OLD."shownLocale"
         OR NEW."shownSha256" IS DISTINCT FROM OLD."shownSha256"
         OR NEW."locale" IS DISTINCT FROM OLD."locale"
         OR NEW."consents" IS DISTINCT FROM OLD."consents"
         OR NEW."method" IS DISTINCT FROM OLD."method"
         OR NEW."platform" IS DISTINCT FROM OLD."platform"
         OR NEW."appVersion" IS DISTINCT FROM OLD."appVersion"
         OR NEW."ipHmac" IS DISTINCT FROM OLD."ipHmac"
         OR NEW."acceptedAt" IS DISTINCT FROM OLD."acceptedAt" THEN
        RAISE EXCEPTION 'AgreementAcceptance rows cannot be changed, except accountDeletedAt';
      END IF;
      RETURN NEW;
    END;
    $body$
  $fn$;
  EXECUTE 'DROP TRIGGER IF EXISTS "AgreementAcceptance_guard" ON "AgreementAcceptance"';
  EXECUTE 'CREATE TRIGGER "AgreementAcceptance_guard" BEFORE UPDATE OR DELETE ON "AgreementAcceptance" '
    || 'FOR EACH ROW EXECUTE FUNCTION "agreement_acceptance_guard"()';
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE NOTICE 'agreement guards not created (%: %); the code keeps the rows append-only',
      SQLSTATE, SQLERRM;
END $guard$;

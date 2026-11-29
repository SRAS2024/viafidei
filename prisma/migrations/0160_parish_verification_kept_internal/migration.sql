-- @idempotent-recoverable
--
-- Parish verification, kept internal (owner item 10, 2026-11-28).
--
-- WHY: the directory's 271,768 listings came almost entirely from OpenStreetMap, and their
-- street lines and postal codes are often Nominatim's guesses. The owner asked that every
-- listing be checked against the parish's or its diocese's own pages, that details which
-- cannot be confirmed be withheld, and that the sources and dates of each check stay
-- internal. The application now shows a street, postal code, coordinates (directions) or
-- contact detail ONLY when its name is in the payload's "verifiedFields" list
-- (src/lib/content-shared/parish-confirmed.ts); the list holds field names only.
--
-- This migration:
--   1. creates "ParishFieldVerification": one row per parish and field, with the value read,
--      the official page it was read from, when, and the verdict. No public query reads it.
--   2. creates "ParishSource": the registry of official sources (terms checked, counts),
--      which is also the coverage ledger.
--   3. creates "ParishRemoval": every listing withdrawn on official evidence (not in
--      communion, not Catholic, closed, duplicate), with the evidence and a full backup of
--      the row, so each removal can be undone.
--   4. stamps "verifiedFields" on Blessed Trinity, Jacksonville (corrected by 0191) and
--      records its checks of 2026-11-28, the same ones src/lib/admin-worker/parish-verified.ts
--      holds.
--
-- Deploy safety: three new empty tables and one guarded single-row update. Everything is
-- created only if missing; the row changes only while it holds exactly 0191's address and has
-- no "verifiedFields" yet.
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS "ParishFieldVerification" (
    "id" TEXT NOT NULL,
    "contentId" TEXT NOT NULL,
    "field" TEXT NOT NULL,
    "value" JSONB,
    "verdict" TEXT NOT NULL,
    "sourceKind" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "officialId" TEXT,
    "checkedAt" TIMESTAMP(3) NOT NULL,
    "evidenceHash" TEXT,
    "evidenceExcerpt" TEXT,
    "method" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ParishFieldVerification_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "ParishFieldVerification_contentId_field_key"
  ON "ParishFieldVerification"("contentId", "field");
CREATE INDEX IF NOT EXISTS "ParishFieldVerification_officialId_idx"
  ON "ParishFieldVerification"("officialId");

CREATE TABLE IF NOT EXISTS "ParishSource" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "countryCode" TEXT NOT NULL,
    "jurisdiction" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "listUrl" TEXT NOT NULL,
    "termsUrl" TEXT,
    "termsStatus" TEXT NOT NULL DEFAULT 'unknown',
    "robotsOk" BOOLEAN,
    "adapter" TEXT,
    "lastRunAt" TIMESTAMP(3),
    "recordCount" INTEGER NOT NULL DEFAULT 0,
    "matchedCount" INTEGER NOT NULL DEFAULT 0,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ParishSource_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "ParishSource_key_key" ON "ParishSource"("key");

CREATE TABLE IF NOT EXISTS "ParishRemoval" (
    "id" TEXT NOT NULL,
    "contentId" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "evidenceUrl" TEXT NOT NULL,
    "evidenceExcerpt" TEXT,
    "mergedIntoId" TEXT,
    "backup" JSONB NOT NULL,
    "removedBy" TEXT NOT NULL,
    "removedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "restoredAt" TIMESTAMP(3),
    CONSTRAINT "ParishRemoval_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "ParishRemoval_contentId_key" ON "ParishRemoval"("contentId");

-- Blessed Trinity, Jacksonville: the confirmed fields' names on the row.
UPDATE "PublishedContent" AS content
SET "payload" = content."payload"
      || '{"verifiedFields": ["address", "postalCode", "location", "phone", "email", "website", "diocese"]}'::jsonb,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."slug" = 'blessed-trinity-catholic-church-jacksonville'
  AND content."payload"->>'address' = '10472 Beach Boulevard'
  AND content."payload"->>'postalCode' = '32246'
  AND NOT (content."payload" ? 'verifiedFields');

-- ... and the checks behind them (internal).
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId",
   "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field,
       checks.value, 'confirmed', checks.kind, checks.url, 'dosafl:blessed-trinity-catholic-church',
       TIMESTAMP '2026-11-28 12:00:00', 'hand'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES
  ('address',    '"10472 Beach Boulevard"'::jsonb,     'diocese',     'https://dosafl.com/parish/blessed-trinity-catholic-church/'),
  ('postalCode', '"32246"'::jsonb,                     'diocese',     'https://dosafl.com/parish/blessed-trinity-catholic-church/'),
  ('location',   '[30.28597796362, -81.54194211731]'::jsonb, 'map_building', 'https://www.openstreetmap.org/way/429919351'),
  ('phone',      '"(904) 641-1414"'::jsonb,            'diocese',     'https://dosafl.com/parish/blessed-trinity-catholic-church/'),
  ('email',      '"office@btccjax.org"'::jsonb,        'parish_site', 'https://btccjax.org'),
  ('website',    '"https://btccjax.org"'::jsonb,       'diocese',     'https://dosafl.com/parish/blessed-trinity-catholic-church/'),
  ('diocese',    '"Diocese of St. Augustine"'::jsonb,  'parish_site', 'https://btccjax.org')
) AS checks(field, value, kind, url)
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."slug" = 'blessed-trinity-catholic-church-jacksonville'
  AND content."payload"->>'address' = '10472 Beach Boulevard'
ON CONFLICT ("contentId", "field") DO NOTHING;

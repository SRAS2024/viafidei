-- @idempotent-recoverable
--
-- Links that survive a slug change.
--
-- WHY: an item's slug is its URL, its favorites key and its pray-along key. When the
-- worker renames a row or republishes it under another slug, or a duplicate parish is
-- merged into the one kept, every shared link, bookmark and app link to the old slug
-- broke. "ContentSlugAlias" remembers each old slug and the item it now means; every
-- detail page and API lookup follows it (308 to the current URL).
--
-- A trigger writes the alias on EVERY slug change, whatever code path makes it (the
-- worker's rename and republish branches, a data migration, an admin edit), so no
-- caller can forget. A live row that later takes a slug back wins over its alias
-- (lookups try the live row first).
--
-- Deploy safety: a new empty table and an AFTER UPDATE OF "slug" row trigger; no
-- existing row is read or written. Everything is created only if missing.
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS "ContentSlugAlias" (
    "id" TEXT NOT NULL,
    "contentType" "ChecklistContentType" NOT NULL,
    "slug" TEXT NOT NULL,
    "contentId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ContentSlugAlias_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "ContentSlugAlias_contentType_slug_key"
  ON "ContentSlugAlias"("contentType", "slug");
CREATE INDEX IF NOT EXISTS "ContentSlugAlias_contentId_idx" ON "ContentSlugAlias"("contentId");

-- Guarded like 0055: a function and a trigger are schema objects, and a role without
-- CREATE on schema public must not fail the deploy. Without the trigger the code twin
-- still records renames (recordSlugRename in src/lib/data/slug-aliases.ts, called by the
-- worker's rename and republish branches).
DO $guard$
BEGIN
  EXECUTE $fn$
    CREATE OR REPLACE FUNCTION "PublishedContent_slug_alias_fn"() RETURNS trigger
    LANGUAGE plpgsql AS $body$
    BEGIN
      IF NEW."slug" IS DISTINCT FROM OLD."slug" THEN
        INSERT INTO "ContentSlugAlias" ("id", "contentType", "slug", "contentId", "reason", "createdAt", "updatedAt")
        VALUES (gen_random_uuid()::text, OLD."contentType", OLD."slug", OLD."id", 'renamed', now(), now())
        ON CONFLICT ("contentType", "slug")
          DO UPDATE SET "contentId" = EXCLUDED."contentId", "reason" = 'renamed', "updatedAt" = now();
      END IF;
      RETURN NEW;
    END $body$
  $fn$;

  EXECUTE 'DROP TRIGGER IF EXISTS "PublishedContent_slug_alias_tgr" ON "PublishedContent"';
  EXECUTE 'CREATE TRIGGER "PublishedContent_slug_alias_tgr" '
       || 'AFTER UPDATE OF "slug" ON "PublishedContent" '
       || 'FOR EACH ROW EXECUTE FUNCTION "PublishedContent_slug_alias_fn"()';
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE NOTICE 'slug alias trigger not created (%: %); renames are recorded by the code instead',
      SQLSTATE, SQLERRM;
END $guard$;

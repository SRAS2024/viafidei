-- @idempotent-recoverable
--
-- Three indexes, so the parish sitemaps, the parish directory's pages and /sources read an
-- index instead of the whole PublishedContent table, and autovacuum settings that keep the
-- table's visibility map fresh enough for those scans to stay index-only.
--
-- WHY: every sitemap chunk (src/lib/data/sitemap.ts: by id, OFFSET n x 40,000), every page
-- of the plain parish directory (src/lib/data/published.ts, listParishPage) and every
-- /sources rebuild (src/lib/data/sources.ts: "contentType" <> 'PARISH') was a sequential
-- scan of the whole table (about 470 MB), and the first two sorted it as well: together
-- about 97% of the database's reads.
--
-- 1. "PublishedContent_type_pub_id_cover_idx" gives the sitemap chunks their rows in id
--    order from the index alone. It is deliberately not partial: Prisma binds "isPublished"
--    as a parameter, and a generic plan cannot use a partial index's predicate.
-- 2. "PublishedContent_parish_directory_idx" gives the plain directory its order. Its
--    expression MUST stay identical to the plain-directory ORDER BY in
--    src/lib/data/published.ts (listParishPage):
--      CASE WHEN "title" ~ '^[A-Za-z]' THEN 0 ELSE 1 END, "title" ASC, "id" ASC
--    Change one and the other must change with it (in a new migration), or the directory
--    goes back to sorting every parish for every page.
-- 3. "PublishedContent_published_non_parish_idx" serves /sources, whose
--    "contentType" <> 'PARISH' filter no ordinary btree index can serve.
--
-- Like the partial indexes of 0054_published_content_query_columns, these are raw SQL that
-- schema.prisma does not describe (it cannot express an INCLUDE, an expression or a partial
-- index). Nothing compares the database's indexes with the schema: scripts/validate-db.js
-- checks the tables, columns and applied migrations, and CI runs no drift check.
--
-- Autovacuum: by default it waits until a fifth of a table's rows have changed, about
-- 56,000 on PublishedContent, which sees some 60 updates a day, so its visibility map went
-- stale and even an index-only scan read the heap. Fixed thresholds vacuum after 500 dead
-- rows (or 5,000 inserts) instead. ALTER TABLE ... SET can run any number of times.
--
-- Deploy safety: production has these indexes and settings before this deploy. The
-- indexes were built by hand with CREATE INDEX CONCURRENTLY outside a transaction, which
-- cannot be used here because prisma migrate deploy runs this file in one transaction,
-- and the settings were set by hand at the same time. So every statement below runs only
-- when what it makes is missing, and in production this file takes no lock on either
-- table. That matters: a CREATE INDEX IF NOT EXISTS that finds its index still takes a
-- SHARE lock on the table before it looks, so it waits for every open write to
-- PublishedContent, holds back the writes that queue behind it, and after lock_timeout
-- fails the file. A failed file is recorded as failed, the new container does not start,
-- and the old container's own start (scripts/migrate-deploy.sh) refuses a failed
-- migration it does not have, so until a later start succeeded the old container could
-- not restart either. ALTER TABLE ... SET takes SHARE UPDATE EXCLUSIVE, which waits for a
-- VACUUM or ANALYZE of the table. In a new database (CI, local) the indexes are built
-- here, on a table small enough for that to take moments, and lock_timeout bounds the
-- wait: if a long write holds the table there, this file fails fast and the next start
-- re-runs it (migrate-deploy.sh self-heals a migration marked @idempotent-recoverable).
SET LOCAL lock_timeout = '5s';

DO $$
BEGIN
  IF to_regclass('"PublishedContent_type_pub_id_cover_idx"') IS NULL THEN
    CREATE INDEX IF NOT EXISTS "PublishedContent_type_pub_id_cover_idx" ON "PublishedContent" ("contentType", "isPublished", "id") INCLUDE ("slug", "updatedAt");
  END IF;
  IF to_regclass('"PublishedContent_parish_directory_idx"') IS NULL THEN
    CREATE INDEX IF NOT EXISTS "PublishedContent_parish_directory_idx" ON "PublishedContent" ((CASE WHEN "title" ~ '^[A-Za-z]' THEN 0 ELSE 1 END), "title", "id") WHERE "contentType" = 'PARISH' AND "isPublished";
  END IF;
  IF to_regclass('"PublishedContent_published_non_parish_idx"') IS NULL THEN
    CREATE INDEX IF NOT EXISTS "PublishedContent_published_non_parish_idx" ON "PublishedContent" ("contentType") WHERE "isPublished" AND "contentType" <> 'PARISH';
  END IF;
  IF NOT (COALESCE((SELECT reloptions FROM pg_class WHERE oid = '"PublishedContent"'::regclass), '{}') @> ARRAY['autovacuum_vacuum_scale_factor=0', 'autovacuum_vacuum_threshold=500', 'autovacuum_vacuum_insert_scale_factor=0', 'autovacuum_vacuum_insert_threshold=5000', 'autovacuum_analyze_scale_factor=0.02']) THEN
    ALTER TABLE "PublishedContent" SET (autovacuum_vacuum_scale_factor = 0, autovacuum_vacuum_threshold = 500, autovacuum_vacuum_insert_scale_factor = 0, autovacuum_vacuum_insert_threshold = 5000, autovacuum_analyze_scale_factor = 0.02);
  END IF;
  IF NOT (COALESCE((SELECT reloptions FROM pg_class WHERE oid = '"ParishFieldVerification"'::regclass), '{}') @> ARRAY['autovacuum_vacuum_scale_factor=0', 'autovacuum_vacuum_threshold=500', 'autovacuum_analyze_scale_factor=0.05']) THEN
    ALTER TABLE "ParishFieldVerification" SET (autovacuum_vacuum_scale_factor = 0, autovacuum_vacuum_threshold = 500, autovacuum_analyze_scale_factor = 0.05);
  END IF;
END $$;

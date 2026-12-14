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
-- Deploy safety: production gets these indexes before this deploy, built by hand with
-- CREATE INDEX CONCURRENTLY outside a transaction, so each CREATE INDEX IF NOT EXISTS below
-- finds its index there and does nothing. CONCURRENTLY cannot be used here, because
-- prisma migrate deploy runs this file in one transaction. In a new database (CI, local)
-- the indexes are built here, on a table small enough for that to take moments. Even the
-- no-op takes a SHARE lock on PublishedContent (it holds back writes, never reads) until
-- the file commits, and ALTER TABLE ... SET takes SHARE UPDATE EXCLUSIVE, so the wait for
-- them is bounded: if a long write holds the table, this file fails fast, the old
-- container keeps serving, and the next start re-runs it (scripts/migrate-deploy.sh
-- self-heals a migration marked @idempotent-recoverable).
SET LOCAL lock_timeout = '5s';

CREATE INDEX IF NOT EXISTS "PublishedContent_type_pub_id_cover_idx" ON "PublishedContent" ("contentType", "isPublished", "id") INCLUDE ("slug", "updatedAt");
CREATE INDEX IF NOT EXISTS "PublishedContent_parish_directory_idx" ON "PublishedContent" ((CASE WHEN "title" ~ '^[A-Za-z]' THEN 0 ELSE 1 END), "title", "id") WHERE "contentType" = 'PARISH' AND "isPublished";
CREATE INDEX IF NOT EXISTS "PublishedContent_published_non_parish_idx" ON "PublishedContent" ("contentType") WHERE "isPublished" AND "contentType" <> 'PARISH';

ALTER TABLE "PublishedContent" SET (autovacuum_vacuum_scale_factor = 0, autovacuum_vacuum_threshold = 500, autovacuum_vacuum_insert_scale_factor = 0, autovacuum_vacuum_insert_threshold = 5000, autovacuum_analyze_scale_factor = 0.02);
ALTER TABLE "ParishFieldVerification" SET (autovacuum_vacuum_scale_factor = 0, autovacuum_vacuum_threshold = 500, autovacuum_analyze_scale_factor = 0.05);

-- @idempotent-recoverable
--
-- Favorites that follow their item, and settings that follow a member.
--
-- WHY: a favorite was keyed by slug only, so a renamed slug silently hid it. Each
-- favorite now also keeps the item's id ("contentId"), filled in here for every
-- existing favorite whose item exists; lists follow the id and bring the slug up to
-- date. A member's prayer-language choice (Latin, Greek, or their own language) and,
-- in the apps, their parish (id + slug) are kept on the profile so they are the same
-- on every device.
--
-- Deploy safety: four nullable columns with no default (no rewrite) and one index,
-- added only if missing. The backfill touches only favorites with no id yet (a few
-- dozen rows in production) and is a no-op when re-run.
SET LOCAL lock_timeout = '5s';

ALTER TABLE "UserSavedContent" ADD COLUMN IF NOT EXISTS "contentId" TEXT;
CREATE INDEX IF NOT EXISTS "UserSavedContent_contentId_idx" ON "UserSavedContent"("contentId");

UPDATE "UserSavedContent" s
   SET "contentId" = p."id"
  FROM "PublishedContent" p
 WHERE s."contentId" IS NULL
   AND p."contentType" = s."contentType"
   AND p."slug" = s."contentSlug";

ALTER TABLE "Profile" ADD COLUMN IF NOT EXISTS "prayerLanguage" TEXT;
ALTER TABLE "Profile" ADD COLUMN IF NOT EXISTS "myParishId" TEXT;
ALTER TABLE "Profile" ADD COLUMN IF NOT EXISTS "myParishSlug" TEXT;

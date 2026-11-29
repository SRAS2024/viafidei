-- @idempotent-recoverable
--
-- Blessed Beatrice d'Este, named as the Church names her.
--
-- WHY: she was live as "Saint Beatrice d'Este". She is Beatrice II d'Este, a Benedictine nun of
-- Ferrara who died in 1262; her monastery at Ferrara records that she was proclaimed Blessed in
-- 1270, and she has not been canonized. Her title, stage and subtitle now say Blessed, as the site's
-- other Blesseds do; her slug, and every link to it, stays. Her stage is in
-- STAGE_CORRECTIONS (src/lib/admin-worker/structured/saint-facts.ts), so neither the repair
-- sweep nor the import puts "Saint" back. The checklist item's name moves with the title, as
-- in migrations 0082, 0126, 0128, 0133, 0138, 0140 and 0190. The version goes up by one (the app API's
-- change feed), the freshness marker is cleared, and the search vector follows by its
-- trigger.
--
-- Deploy safety: targeted updates, no schema change. Safe to run again: the row changes only
-- while it still has the old title; afterwards the guard no longer matches.
SET LOCAL lock_timeout = '5s';

UPDATE "PublishedContent" AS content
SET "title" = 'Blessed Beatrice d''Este',
    "subtitle" = CASE
      WHEN content."subtitle" = 'Religious · Feast January 19' THEN 'Blessed · Religious · Feast January 19'
      ELSE content."subtitle"
    END,
    "payload" = content."payload"
      || jsonb_build_object('canonizationStatus', 'beatified'::text)
      || CASE
        WHEN content."payload"->>'title' = 'Saint Beatrice d''Este'
          THEN '{"title":"Blessed Beatrice d''Este"}'::jsonb
        ELSE '{}'::jsonb
      END
      || CASE
        WHEN content."payload"->>'canonicalName' = 'Saint Beatrice d''Este'
          THEN '{"canonicalName":"Beatrice d''Este"}'::jsonb
        ELSE '{}'::jsonb
      END,
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-beatrice-d-este-q3822690'
  AND content."title" = 'Saint Beatrice d''Este';

UPDATE "ChecklistItem" AS item
SET "canonicalName" = 'Blessed Beatrice d''Este',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE item."contentType" = 'SAINT'::"ChecklistContentType"
  AND item."canonicalSlug" = 'saint-beatrice-d-este-q3822690'
  AND item."canonicalName" = 'Saint Beatrice d''Este';

-- @idempotent-recoverable
--
-- Blessed María Emilia Riquelme, named as the Church names her.
--
-- WHY: she was live as "Venerable María Emilia Riquelme". She was beatified at Granada on
-- 9 November 2019 under Pope Francis (https://www.causesanti.va/it/santi-e-beati/
-- maria-emilia-riquelme-y-zayas.html). Her title, stage and subtitle now say Blessed, as the
-- site's other Blesseds do; her slug, and every link to it, stays. Her stage is in STAGE_CORRECTIONS (src/lib/admin-worker/structured/
-- saint-facts.ts), so neither the repair sweep nor the import puts "Venerable" back. The
-- checklist item's name moves with the title, as in migrations 0082, 0126, 0128 and 0190. The
-- version goes up by one (the app API's change feed), the freshness marker is cleared, and
-- the search vector follows by its trigger.
--
-- Deploy safety: targeted updates, no schema change. Safe to run again: the row changes only
-- while it still has the old title; afterwards the guard no longer matches.
SET LOCAL lock_timeout = '5s';

UPDATE "PublishedContent" AS content
SET "title" = 'Blessed María Emilia Riquelme',
    "subtitle" = CASE
      WHEN content."subtitle" LIKE 'Venerable · %' THEN 'Blessed · ' || substr(content."subtitle", length('Venerable · ') + 1)
      ELSE content."subtitle"
    END,
    "payload" = content."payload"
      || jsonb_build_object('canonizationStatus', 'beatified'::text)
      || CASE
        WHEN content."payload"->>'title' = 'Venerable María Emilia Riquelme'
          THEN '{"title":"Blessed María Emilia Riquelme"}'::jsonb
        ELSE '{}'::jsonb
      END
      || CASE
        WHEN content."payload"->>'canonicalName' = 'Venerable María Emilia Riquelme'
          THEN '{"canonicalName":"María Emilia Riquelme"}'::jsonb
        ELSE '{}'::jsonb
      END,
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-maria-emilia-riquelme'
  AND content."title" = 'Venerable María Emilia Riquelme';

UPDATE "ChecklistItem" AS item
SET "canonicalName" = 'Blessed María Emilia Riquelme',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE item."contentType" = 'SAINT'::"ChecklistContentType"
  AND item."canonicalSlug" = 'saint-maria-emilia-riquelme'
  AND item."canonicalName" = 'Venerable María Emilia Riquelme';

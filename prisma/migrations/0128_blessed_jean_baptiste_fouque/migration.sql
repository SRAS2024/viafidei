-- @idempotent-recoverable
--
-- Blessed Jean-Baptiste Fouque, named as the Church names him.
--
-- WHY: he was live as "Venerable Jean-Baptiste Fouque". He was declared Venerable on
-- 21 December 2016 and beatified at Marseille on 30 September 2018 under Pope Francis
-- (https://www.causesanti.va/it/santi-e-beati/jean-baptiste-fouque.html). His title, stage
-- and subtitle now say Blessed, as the site's other Blesseds do; his slug, and every link to
-- it, stays. His stage is in STAGE_CORRECTIONS (src/lib/admin-worker/structured/
-- saint-facts.ts), so neither the repair sweep nor the import puts "Venerable" back. The
-- checklist item's name moves with the title, as in migrations 0082, 0126 and 0190. The
-- version goes up by one (the app API's change feed), the freshness marker is cleared, and
-- the search vector follows by its trigger.
--
-- Deploy safety: targeted updates, no schema change. Safe to run again: the row changes only
-- while it still has the old title; afterwards the guard no longer matches.
SET LOCAL lock_timeout = '5s';

UPDATE "PublishedContent" AS content
SET "title" = 'Blessed Jean-Baptiste Fouque',
    "subtitle" = CASE
      WHEN content."subtitle" LIKE 'Venerable · %' THEN 'Blessed · ' || substr(content."subtitle", length('Venerable · ') + 1)
      ELSE content."subtitle"
    END,
    "payload" = content."payload"
      || jsonb_build_object('canonizationStatus', 'beatified'::text)
      || CASE
        WHEN content."payload"->>'title' = 'Venerable Jean-Baptiste Fouque'
          THEN '{"title":"Blessed Jean-Baptiste Fouque"}'::jsonb
        ELSE '{}'::jsonb
      END
      || CASE
        WHEN content."payload"->>'canonicalName' = 'Venerable Jean-Baptiste Fouque'
          THEN '{"canonicalName":"Jean-Baptiste Fouque"}'::jsonb
        ELSE '{}'::jsonb
      END,
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-jean-baptiste-fouque'
  AND content."title" = 'Venerable Jean-Baptiste Fouque';

UPDATE "ChecklistItem" AS item
SET "canonicalName" = 'Blessed Jean-Baptiste Fouque',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE item."contentType" = 'SAINT'::"ChecklistContentType"
  AND item."canonicalSlug" = 'saint-jean-baptiste-fouque'
  AND item."canonicalName" = 'Venerable Jean-Baptiste Fouque';

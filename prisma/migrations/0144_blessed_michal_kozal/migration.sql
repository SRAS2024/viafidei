-- @idempotent-recoverable
--
-- Blessed Michał Kozal, named as the Church names him.
--
-- WHY: he was live as "Saint Michał Kozal". The auxiliary bishop of Włocławek, who died at
-- Dachau in 1943, was beatified by Saint John Paul II in 1987 (the Holy See's list of John Paul
-- II's beatifications, https://www.vatican.va/news_services/liturgy/saints/
-- ns_lit_doc_list_blesseds-jp-ii_en.html); he has not been canonized. His title, stage and
-- subtitle now say Blessed, as the site's
-- other Blesseds do; his slug, and every link to it, stays. His stage is in
-- STAGE_CORRECTIONS (src/lib/admin-worker/structured/saint-facts.ts), so neither the repair
-- sweep nor the import puts "Saint" back. The checklist item's name moves with the title, as
-- in migrations 0082, 0126, 0128, 0133, 0138, 0140, 0142 and 0190. The version goes up by one (the app API's
-- change feed), the freshness marker is cleared, and the search vector follows by its
-- trigger.
--
-- Deploy safety: targeted updates, no schema change. Safe to run again: the row changes only
-- while it still has the old title; afterwards the guard no longer matches.
SET LOCAL lock_timeout = '5s';

UPDATE "PublishedContent" AS content
SET "title" = 'Blessed Michał Kozal',
    "subtitle" = CASE
      WHEN content."subtitle" = 'Bishop · Feast January 26' THEN 'Blessed · Bishop · Feast January 26'
      ELSE content."subtitle"
    END,
    "payload" = content."payload"
      || jsonb_build_object('canonizationStatus', 'beatified'::text)
      || CASE
        WHEN content."payload"->>'title' = 'Saint Michał Kozal'
          THEN '{"title":"Blessed Michał Kozal"}'::jsonb
        ELSE '{}'::jsonb
      END
      || CASE
        WHEN content."payload"->>'canonicalName' = 'Saint Michał Kozal'
          THEN '{"canonicalName":"Michał Kozal"}'::jsonb
        ELSE '{}'::jsonb
      END,
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-micha-kozal'
  AND content."title" = 'Saint Michał Kozal';

UPDATE "ChecklistItem" AS item
SET "canonicalName" = 'Blessed Michał Kozal',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE item."contentType" = 'SAINT'::"ChecklistContentType"
  AND item."canonicalSlug" = 'saint-micha-kozal'
  AND item."canonicalName" = 'Saint Michał Kozal';

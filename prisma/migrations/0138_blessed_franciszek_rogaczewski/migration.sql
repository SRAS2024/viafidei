-- @idempotent-recoverable
--
-- Blessed Franciszek Rogaczewski, named as the Church names him.
--
-- WHY: he was live as "Saint Franciszek Rogaczewski". He is one of the 108 Polish martyrs of
-- the Second World War whom Saint John Paul II beatified in Warsaw on 13 June 1999 (the
-- Holy See's list of John Paul II's beatifications,
-- https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_list_blesseds-jp-ii_en.html);
-- he has not been canonized. His title, stage and subtitle now say Blessed, as the site's
-- other Blesseds do; his slug, and every link to it, stays. His stage is in
-- STAGE_CORRECTIONS (src/lib/admin-worker/structured/saint-facts.ts), so neither the repair
-- sweep nor the import puts "Saint" back. The checklist item's name moves with the title, as
-- in migrations 0082, 0126, 0128, 0133 and 0190. The version goes up by one (the app API's
-- change feed), the freshness marker is cleared, and the search vector follows by its
-- trigger.
--
-- Deploy safety: targeted updates, no schema change. Safe to run again: the row changes only
-- while it still has the old title; afterwards the guard no longer matches.
SET LOCAL lock_timeout = '5s';

UPDATE "PublishedContent" AS content
SET "title" = 'Blessed Franciszek Rogaczewski',
    "subtitle" = CASE
      WHEN content."subtitle" = 'Martyr · Feast January 11' THEN 'Blessed · Martyr · Feast January 11'
      ELSE content."subtitle"
    END,
    "payload" = content."payload"
      || jsonb_build_object('canonizationStatus', 'beatified'::text)
      || CASE
        WHEN content."payload"->>'title' = 'Saint Franciszek Rogaczewski'
          THEN '{"title":"Blessed Franciszek Rogaczewski"}'::jsonb
        ELSE '{}'::jsonb
      END
      || CASE
        WHEN content."payload"->>'canonicalName' = 'Saint Franciszek Rogaczewski'
          THEN '{"canonicalName":"Franciszek Rogaczewski"}'::jsonb
        ELSE '{}'::jsonb
      END,
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-franciszek-rogaczewski'
  AND content."title" = 'Saint Franciszek Rogaczewski';

UPDATE "ChecklistItem" AS item
SET "canonicalName" = 'Blessed Franciszek Rogaczewski',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE item."contentType" = 'SAINT'::"ChecklistContentType"
  AND item."canonicalSlug" = 'saint-franciszek-rogaczewski'
  AND item."canonicalName" = 'Saint Franciszek Rogaczewski';

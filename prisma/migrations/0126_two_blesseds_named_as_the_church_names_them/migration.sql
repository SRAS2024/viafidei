-- @idempotent-recoverable
--
-- Two Blesseds named as the Church names them.
--
-- WHY: Louise-Thérèse de Montaignac was live as "Saint Louise Thérèse de Montaignac". Saint
-- John Paul II beatified her on 4 November 1990 (the Holy See's list of his beatifications,
-- https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_list_blesseds-jp-ii_en.html,
-- and https://www.causesanti.va/it/santi-e-beati/louise-therese-de-montaignac-de-chauvance.html);
-- she has not been canonized. Tiburcio Arnáiz Muñoz was live as "Venerable"; he was declared
-- Venerable on 10 October 2016 and beatified at Málaga on 20 October 2018, both under Pope
-- Francis (https://www.causesanti.va/it/santi-e-beati/tiburcio-arnaiz-munoz.html). Each now
-- says Blessed in its title, stage and subtitle, as the site's other Blesseds do; slugs, and
-- every link to them, stay. Their biographies are not changed here.
--
-- The worker re-derives a structured saint's stage and title from Wikidata: both stages are
-- in STAGE_CORRECTIONS (src/lib/admin-worker/structured/saint-facts.ts), so neither the repair
-- sweep nor the import puts the old stage back. The checklist item's name moves with the
-- title, as in migrations 0082 and 0190. The version goes up by one (the app API's change
-- feed), the freshness marker is cleared, and the search vector follows by its trigger.
--
-- Deploy safety: targeted updates, no schema change. Safe to run again: a row changes only
-- while it still has the old title; afterwards the guard no longer matches.
SET LOCAL lock_timeout = '5s';

UPDATE "PublishedContent" AS content
SET "title" = 'Blessed Louise Thérèse de Montaignac',
    "subtitle" = CASE
      WHEN content."subtitle" = 'Religious founder · Feast June 27' THEN 'Blessed · Religious founder · Feast June 27'
      ELSE content."subtitle"
    END,
    "payload" = content."payload"
      || jsonb_build_object('canonizationStatus', 'beatified'::text)
      || CASE
        WHEN content."payload"->>'title' = 'Saint Louise Thérèse de Montaignac'
          THEN '{"title":"Blessed Louise Thérèse de Montaignac"}'::jsonb
        ELSE '{}'::jsonb
      END
      || CASE
        WHEN content."payload"->>'canonicalName' = 'Saint Louise Thérèse de Montaignac'
          THEN '{"canonicalName":"Louise Thérèse de Montaignac"}'::jsonb
        ELSE '{}'::jsonb
      END,
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-louise-therese-de-montaignac'
  AND content."title" = 'Saint Louise Thérèse de Montaignac';

UPDATE "ChecklistItem" AS item
SET "canonicalName" = 'Blessed Louise Thérèse de Montaignac',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE item."contentType" = 'SAINT'::"ChecklistContentType"
  AND item."canonicalSlug" = 'saint-louise-therese-de-montaignac'
  AND item."canonicalName" = 'Saint Louise Thérèse de Montaignac';

UPDATE "PublishedContent" AS content
SET "title" = 'Blessed Tiburcio Arnaiz Muñoz',
    "subtitle" = CASE
      WHEN content."subtitle" = 'Venerable · Religious · Feast July 18' THEN 'Blessed · Religious · Feast July 18'
      ELSE content."subtitle"
    END,
    "payload" = content."payload"
      || jsonb_build_object('canonizationStatus', 'beatified'::text)
      || CASE
        WHEN content."payload"->>'title' = 'Venerable Tiburcio Arnaiz Muñoz'
          THEN '{"title":"Blessed Tiburcio Arnaiz Muñoz"}'::jsonb
        ELSE '{}'::jsonb
      END
      || CASE
        WHEN content."payload"->>'canonicalName' = 'Venerable Tiburcio Arnaiz Muñoz'
          THEN '{"canonicalName":"Tiburcio Arnaiz Muñoz"}'::jsonb
        ELSE '{}'::jsonb
      END,
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-tiburcio-arnaiz-munoz'
  AND content."title" = 'Venerable Tiburcio Arnaiz Muñoz';

UPDATE "ChecklistItem" AS item
SET "canonicalName" = 'Blessed Tiburcio Arnaiz Muñoz',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE item."contentType" = 'SAINT'::"ChecklistContentType"
  AND item."canonicalSlug" = 'saint-tiburcio-arnaiz-munoz'
  AND item."canonicalName" = 'Venerable Tiburcio Arnaiz Muñoz';

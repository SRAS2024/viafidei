-- @idempotent-recoverable
--
-- Two titles named as the Church names them: Saint Maria Domenica Mantovani, Blessed Helena Stollenwerk.
--
-- WHY: Maria Domenica Mantovani was live as "Blessed"; she was beatified by Saint John Paul II on
-- 27 April 2003 and canonized by Pope Francis on 15 May 2022
-- (https://press.vatican.va/content/salastampa/en/bollettino/pubblico/2022/05/15/220515a.html,
-- https://www.causesanti.va/it/santi-e-beati/maria-domenica-mantovani.html). Helena Stollenwerk was
-- live as "Saint"; she was beatified by Saint John Paul II on 7 May 1995 and has not been canonized
-- (https://www.causesanti.va/it/santi-e-beati/maria-helena-stollenwerk.html). Each title, stage and
-- subtitle now says what the Church says; slugs, and every link to them, stay. Both stages are in
-- STAGE_CORRECTIONS (src/lib/admin-worker/structured/saint-facts.ts). Checklist item names move
-- with the titles. Version +1, freshness marker cleared, search vector by trigger.
--
-- Deploy safety: targeted updates, no schema change. Safe to run again: a row changes only while
-- it still has the old title; afterwards the guard no longer matches.
SET LOCAL lock_timeout = '5s';

UPDATE "PublishedContent" AS content
SET "title" = 'Saint Maria Domenica Mantovani',
    "subtitle" = CASE WHEN content."subtitle" LIKE 'Blessed · %' THEN substr(content."subtitle", length('Blessed · ') + 1) ELSE content."subtitle" END,
    "payload" = content."payload"
      || jsonb_build_object('canonizationStatus', 'canonized'::text)
      || CASE WHEN content."payload"->>'title' = 'Blessed Maria Domenica Mantovani' THEN jsonb_build_object('title', 'Saint Maria Domenica Mantovani'::text) ELSE '{}'::jsonb END
      || CASE WHEN content."payload"->>'canonicalName' = 'Blessed Maria Domenica Mantovani' THEN jsonb_build_object('canonicalName', 'Maria Domenica Mantovani'::text) ELSE '{}'::jsonb END,
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-maria-domenica-mantovani'
  AND content."title" = 'Blessed Maria Domenica Mantovani';

UPDATE "ChecklistItem" AS item
SET "canonicalName" = 'Saint Maria Domenica Mantovani',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE item."contentType" = 'SAINT'::"ChecklistContentType"
  AND item."canonicalSlug" = 'saint-maria-domenica-mantovani'
  AND item."canonicalName" = 'Blessed Maria Domenica Mantovani';

UPDATE "PublishedContent" AS content
SET "title" = 'Blessed Helena Stollenwerk',
    "subtitle" = CASE WHEN content."subtitle" NOT LIKE 'Blessed · %' THEN 'Blessed · ' || content."subtitle" ELSE content."subtitle" END,
    "payload" = content."payload"
      || jsonb_build_object('canonizationStatus', 'beatified'::text)
      || CASE WHEN content."payload"->>'title' = 'Saint Helena Stollenwerk' THEN jsonb_build_object('title', 'Blessed Helena Stollenwerk'::text) ELSE '{}'::jsonb END
      || CASE WHEN content."payload"->>'canonicalName' = 'Saint Helena Stollenwerk' THEN jsonb_build_object('canonicalName', 'Helena Stollenwerk'::text) ELSE '{}'::jsonb END,
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-helena-stollenwerk'
  AND content."title" = 'Saint Helena Stollenwerk';

UPDATE "ChecklistItem" AS item
SET "canonicalName" = 'Blessed Helena Stollenwerk',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE item."contentType" = 'SAINT'::"ChecklistContentType"
  AND item."canonicalSlug" = 'saint-helena-stollenwerk'
  AND item."canonicalName" = 'Saint Helena Stollenwerk';

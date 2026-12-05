-- @idempotent-recoverable
--
-- Three Blesseds named as the Church names them: Peter Donders, Nikolaus Gross, Teresio Olivelli.
--
-- WHY:
--   Peter Donders was live as "Saint Peter Donders"; beatified by Saint John Paul II in St Peter's Square on 23 May 1982 by the Apostolic Letter Ex quo Christus (https://www.vatican.va/content/john-paul-ii/la/apost_letters/1982/documents/hf_jp-ii_apl_19820523_ex-quo-christus.html); not canonized.
--   Nikolaus Gross was live as "Saint Nikolaus Gross"; beatified as a martyr by Saint John Paul II on 7 October 2001 (https://www.causesanti.va/it/santi-e-beati/nikolaus-gross.html); not canonized.
--   Teresio Olivelli was live as "Venerable Teresio Olivelli · Religious founder · Feast January 17"; beatified at Vigevano on 3 February 2018 under Pope Francis as a lay faithful and martyr, with his memorial on 16 January (https://www.causesanti.va/it/santi-e-beati/teresio-olivelli.html: "Fedele laico e martire"; "Memoria Liturgica: 16 gennaio"; 17 January 1945 is the day he died). He founded no religious institute, only the clandestine paper Il Ribelle, so he is filed as a martyr and his feast moves to 16 January.
-- Each title, stage and subtitle now says Blessed, as the site's other Blesseds do; slugs, and
-- every link to them, stay. Their stages are in STAGE_CORRECTIONS
-- (src/lib/admin-worker/structured/saint-facts.ts), so neither the repair sweep nor the import
-- puts the old stage back. Checklist item names move with the titles (as in 0082, 0126, 0128,
-- 0133, 0138, 0190). Version +1, freshness marker cleared, search vector by trigger.
--
-- Deploy safety: targeted updates, no schema change. Safe to run again: a row changes only
-- while it still has the old title; afterwards the guard no longer matches.
SET LOCAL lock_timeout = '5s';

UPDATE "PublishedContent" AS content
SET "title" = 'Blessed Peter Donders',
    "subtitle" = CASE WHEN content."subtitle" = 'Missionary · Feast January 14' THEN 'Blessed · Missionary · Feast January 14' ELSE content."subtitle" END,
    "payload" = content."payload"
      || jsonb_build_object('canonizationStatus', 'beatified'::text)
      || CASE WHEN content."payload"->>'title' = 'Saint Peter Donders' THEN jsonb_build_object('title', 'Blessed Peter Donders'::text) ELSE '{}'::jsonb END
      || CASE WHEN content."payload"->>'canonicalName' = 'Saint Peter Donders' THEN jsonb_build_object('canonicalName', 'Peter Donders'::text) ELSE '{}'::jsonb END,
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-peter-donders'
  AND content."title" = 'Saint Peter Donders';

UPDATE "ChecklistItem" AS item
SET "canonicalName" = 'Blessed Peter Donders',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE item."contentType" = 'SAINT'::"ChecklistContentType"
  AND item."canonicalSlug" = 'saint-peter-donders'
  AND item."canonicalName" = 'Saint Peter Donders';

UPDATE "PublishedContent" AS content
SET "title" = 'Blessed Nikolaus Gross',
    "subtitle" = CASE WHEN content."subtitle" = 'Martyr · Feast January 15' THEN 'Blessed · Martyr · Feast January 15' ELSE content."subtitle" END,
    "payload" = content."payload"
      || jsonb_build_object('canonizationStatus', 'beatified'::text)
      || CASE WHEN content."payload"->>'title' = 'Saint Nikolaus Gross' THEN jsonb_build_object('title', 'Blessed Nikolaus Gross'::text) ELSE '{}'::jsonb END
      || CASE WHEN content."payload"->>'canonicalName' = 'Saint Nikolaus Gross' THEN jsonb_build_object('canonicalName', 'Nikolaus Gross'::text) ELSE '{}'::jsonb END,
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-nikolaus-gross'
  AND content."title" = 'Saint Nikolaus Gross';

UPDATE "ChecklistItem" AS item
SET "canonicalName" = 'Blessed Nikolaus Gross',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE item."contentType" = 'SAINT'::"ChecklistContentType"
  AND item."canonicalSlug" = 'saint-nikolaus-gross'
  AND item."canonicalName" = 'Saint Nikolaus Gross';

UPDATE "PublishedContent" AS content
SET "title" = 'Blessed Teresio Olivelli',
    "subtitle" = CASE WHEN content."subtitle" = 'Venerable · Religious founder · Feast January 17' THEN 'Blessed · Martyr · Feast January 16' ELSE content."subtitle" END,
    "subtype" = CASE WHEN content."payload"->>'saintType' = 'founder' THEN 'martyr' ELSE content."subtype" END,
    "feastMonth" = CASE WHEN content."payload"->>'feastDay' = '01-17' THEN 1 ELSE content."feastMonth" END,
    "feastDayOfMonth" = CASE WHEN content."payload"->>'feastDay' = '01-17' THEN 16 ELSE content."feastDayOfMonth" END,
    "payload" = content."payload"
      || jsonb_build_object('canonizationStatus', 'beatified'::text)
      || CASE WHEN content."payload"->>'saintType' = 'founder' THEN jsonb_build_object('saintType', 'martyr'::text) ELSE '{}'::jsonb END
      || CASE WHEN content."payload"->>'feastDay' = '01-17' THEN jsonb_build_object('feastDay', '01-16'::text, 'feastMonth', 1, 'feastDayOfMonth', 16) ELSE '{}'::jsonb END
      || CASE WHEN content."payload"->>'title' = 'Venerable Teresio Olivelli' THEN jsonb_build_object('title', 'Blessed Teresio Olivelli'::text) ELSE '{}'::jsonb END
      || CASE WHEN content."payload"->>'canonicalName' = 'Venerable Teresio Olivelli' THEN jsonb_build_object('canonicalName', 'Teresio Olivelli'::text) ELSE '{}'::jsonb END,
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-teresio-olivelli'
  AND content."title" = 'Venerable Teresio Olivelli';

UPDATE "ChecklistItem" AS item
SET "canonicalName" = 'Blessed Teresio Olivelli',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE item."contentType" = 'SAINT'::"ChecklistContentType"
  AND item."canonicalSlug" = 'saint-teresio-olivelli'
  AND item."canonicalName" = 'Venerable Teresio Olivelli';

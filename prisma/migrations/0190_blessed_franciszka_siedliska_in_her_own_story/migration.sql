-- @idempotent-recoverable
--
-- Blessed Franciszka Siedliska, named and told as the Church and her congregation tell it.
--
-- WHY: she was live as "Saint Franciszka Siedliska" ("Religious founder · Feast November 21"
-- under her name), with a biography quoted from Wikipedia and its credit line. She is
-- Blessed: Saint John Paul II beatified her in St Peter's Square on 23 April 1989 (his
-- homily of that day,
-- https://www.vatican.va/content/john-paul-ii/it/homilies/1989/documents/hf_jp-ii_hom_19890423_cinque-beati.html,
-- and the Holy See's list of his beatifications,
-- https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_list_blesseds-jp-ii_en.html,
-- "Maria of Jesus Siedliska (Apr. 23)"); she has not been canonized. Wikidata gives her both
-- "blessed" and "Catholic saint", and the import took the higher. Her title, stage and
-- subtitle now say Blessed, as the site's other Blesseds do ("Blessed Maria Merkert",
-- "Blessed · Religious founder · Feast November 14"); her slug, and every link to it, stays.
-- Her biography is new text written by the editors from the Vatican's pages and her
-- congregation's own (src/lib/admin-worker/structured/hand-written-saints.ts lists each
-- page and what it supports); the Wikipedia article leaves her citations, and
-- provenance "original" ends the Wikipedia credit line. Her Wikidata citation stays.
--
-- The worker re-derives a structured saint's stage and title from Wikidata and the stored
-- bare name: her stage is in STAGE_CORRECTIONS (src/lib/admin-worker/structured/
-- saint-facts.ts) and the bare name stored here gives back this title, so neither the
-- repair sweep nor the import puts "Saint" back; the hygiene sweep's subtitle is the one
-- stored here. The checklist item's name moves with the title, as in migration 0082.
-- Her biography's translations are stored by migration 0193.
--
-- The freshness marker of the changed row is cleared (the next update through the
-- application stamps it again), and the search vector follows by its trigger.
--
-- Deploy safety: one targeted update and its checklist item, no schema change. Safe to run
-- again: the row changes only while it is still called "Saint" and still holds the
-- Wikipedia biography; afterwards the guard no longer matches.
SET LOCAL lock_timeout = '5s';

UPDATE "PublishedContent" AS content
SET "title" = 'Blessed Franciszka Siedliska',
    "subtitle" = CASE
      WHEN content."subtitle" = 'Religious founder · Feast November 21' THEN 'Blessed · Religious founder · Feast November 21'
      ELSE content."subtitle"
    END,
    "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'canonizationStatus', 'beatified'::text,
        'biography', 'Franciszka Siedliska was born on 12 November 1842 at Roszkowa Wola, near Warsaw, into a wealthy Polish noble family. In 1873 she travelled to Rome to ask the blessing of Pope Pius IX, and there, in 1875, she founded the Congregation of the Sisters of the Holy Family of Nazareth; her name in religion is Mary of Jesus the Good Shepherd. She gave her sisters the hidden life of the Holy Family at Nazareth as their model and "Thy will be done" as their motto, and sent them to serve families, children without religious upbringing, the poor, the sick and the elderly. In 1885 she and a group of her sisters went to Chicago to serve Polish immigrant children and families. She died in Rome on 21 November 1902, the feast of the Presentation of Mary. Pope John Paul II beatified her in Rome on 23 April 1989.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/john-paul-ii/it/homilies/1989/documents/hf_jp-ii_hom_19890423_cinque-beati.html","https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_list_blesseds-jp-ii_en.html","https://www.vatican.va/content/john-paul-ii/pl/speeches/1989/april/documents/hf_jp-ii_spe_19890424_pellegrini-siedliska.html","https://www.nazarethfamily.org/?page_id=1164","https://nazarethfamily.org/?p=9803","https://nazarethcsfn.org/about-us/history","https://www.holyfamily.edu/about/news-and-media/news/remembering-foundress-sisters-holy-family-nazareth-frances-siedliska-blessed-mary-jesus-good"]'::jsonb
      )
      || CASE
        WHEN content."payload"->>'canonicalName' = 'Saint Franciszka Siedliska'
          THEN '{"canonicalName":"Franciszka Siedliska"}'::jsonb
        ELSE '{}'::jsonb
      END
      || CASE
        WHEN content."payload"->>'title' = 'Saint Franciszka Siedliska'
          THEN '{"title":"Blessed Franciszka Siedliska"}'::jsonb
        ELSE '{}'::jsonb
      END,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-franciszka-siedliska'
  AND content."title" = 'Saint Franciszka Siedliska'
  AND content."payload"->>'biography' LIKE 'Maria Franciszka Siedliska, CSFN, known in religion as Maria of Jesus the Good Shepherd%';

UPDATE "ChecklistItem" AS item
SET "canonicalName" = 'Blessed Franciszka Siedliska',
    "updatedAt" = CURRENT_TIMESTAMP
WHERE item."contentType" = 'SAINT'::"ChecklistContentType"
  AND item."canonicalSlug" = 'saint-franciszka-siedliska'
  AND item."canonicalName" = 'Saint Franciszka Siedliska';

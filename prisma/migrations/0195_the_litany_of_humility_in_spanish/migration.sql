-- @idempotent-recoverable
--
-- The Spanish of the Litany of Humility's sixteen changed sentences.
--
-- WHY: migration 0194 changed each invocation's response from "deliver me, O Jesus." to
-- "deliver me, Jesus." Content is translated sentence by sentence, each translation stored
-- under a hash of its English (src/lib/translation/segments.ts), so a changed sentence never
-- shows its old translation, and until something translates the new English, Spanish readers
-- would see those sixteen lines in English; the machine translator is stopped. The editors have
-- written the Spanish in src/lib/translation/editor/2026-12-06.ts: the sentence the page
-- already showed for each invocation, answering "líbrame, Jesús." as the English now answers.
-- This statement stores them as finished rows, keyed exactly as the pages look them up. The
-- rows of the old sentences stay where they are and are no longer asked for. Other languages
-- are unchanged: they show the English, as before.
--
-- The statement is generated (scripts/translation/editor-translations-sql.ts litany), and
-- tests/db/editor-translations-migration.test.ts checks that it is what the code generates.
--
-- Deploy safety: one insert of 16 small rows, no schema change. Safe to run again: a row
-- that already holds the same finished text is left as it is.
SET LOCAL lock_timeout = '5s';

INSERT INTO "ContentTranslation"
  ("id", "lang", "sourceHash", "kind", "sourceLang", "source", "protect", "text", "model",
   "status", "attempts", "createdAt", "updatedAt")
SELECT 'editor-' || md5(given."lang" || ':' || given."sourceHash"), given."lang", given."sourceHash",
       given."kind", given."sourceLang", given."source", given."protect", given."text",
       'editors@2026-12-06', 'done', 0, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM (VALUES
  ('es', 'ed774c86ee13757a704cf49f518b285a1d846f1443d932703d148e3fa29696fc', 'text', 'en', 'From the desire of being esteemed, deliver me, Jesus.', ARRAY[]::text[], 'Del deseo de ser estimado, líbrame, Jesús.'),
  ('es', '8ee0f5045c14af5aed62e7091cd8151e177ee26348c7b8ed58bde3ead1ac4904', 'text', 'en', 'From the desire of being loved, deliver me, Jesus.', ARRAY[]::text[], 'Del deseo de ser amado, líbrame, Jesús.'),
  ('es', '09cb8528545a48fe22926424f4d8a04fc7e12804cad8460bb314f1123f2b1007', 'text', 'en', 'From the desire of being extolled, deliver me, Jesus.', ARRAY[]::text[], 'Del deseo de ser exaltado, líbrame, Jesús.'),
  ('es', '460d750e2f6a7b6e037f50816201ccfc51af2f8cf8362ecd468235205bab89f5', 'text', 'en', 'From the desire of being honored, deliver me, Jesus.', ARRAY[]::text[], 'Del deseo de ser honrado, líbrame, Jesús.'),
  ('es', 'ae7dfda357a126a836e21d14163e3ce5b2c40d16f7720deedd31a14ef77c0255', 'text', 'en', 'From the desire of being praised, deliver me, Jesus.', ARRAY[]::text[], 'Del deseo de ser alabado, líbrame, Jesús.'),
  ('es', 'decc060fb427af1717bd83097284c436ec62d156eb85f498a97129f1e116a532', 'text', 'en', 'From the desire of being preferred to others, deliver me, Jesus.', ARRAY[]::text[], 'Del deseo de ser preferido a los demás, líbrame, Jesús.'),
  ('es', '1b7499a17a586a5f54e3a109b7871a3536a53956e7dadae6f663d09f39423c98', 'text', 'en', 'From the desire of being consulted, deliver me, Jesus.', ARRAY[]::text[], 'Del deseo de ser consultado, líbrame, Jesús.'),
  ('es', 'ac35ebf5a8aaa863ea25921b559d0e0f472e0a5dc68c027f9058e5fcc77cbc50', 'text', 'en', 'From the desire of being approved, deliver me, Jesus.', ARRAY[]::text[], 'Del deseo de ser aprobado, líbrame, Jesús.'),
  ('es', '91a3bed521d76195afab207f635dffe4452274bad391c7a99d36d0bd01f9207c', 'text', 'en', 'From the fear of being humiliated, deliver me, Jesus.', ARRAY[]::text[], 'Del temor de ser humillado, líbrame, Jesús.'),
  ('es', '5b663dcf3ac48c9f8c2fec38754edeb955e5bf8613195be5c9372f4cb3e9cf46', 'text', 'en', 'From the fear of being despised, deliver me, Jesus.', ARRAY[]::text[], 'Del temor de ser despreciado, líbrame, Jesús.'),
  ('es', '624c19f285c8c2597a067dfbc8525820407a3b368c5842b7534eca870c53c7a7', 'text', 'en', 'From the fear of suffering rebukes, deliver me, Jesus.', ARRAY[]::text[], 'Del temor de sufrir reprensiones, líbrame, Jesús.'),
  ('es', '832753b6c5ae474db2a8ea452b9026327970000b1f94466e1e8f675086e327b6', 'text', 'en', 'From the fear of being calumniated, deliver me, Jesus.', ARRAY[]::text[], 'Del temor de ser calumniado, líbrame, Jesús.'),
  ('es', 'db672101c544ad7a2bee3797e097e750b0ba677520a6e223997f7a23e321f624', 'text', 'en', 'From the fear of being forgotten, deliver me, Jesus.', ARRAY[]::text[], 'Del temor de ser olvidado, líbrame, Jesús.'),
  ('es', '4491ac241373b71c4f5b21eeb02d7da75f57244df00184b244d35fbd7f392a1e', 'text', 'en', 'From the fear of being ridiculed, deliver me, Jesus.', ARRAY[]::text[], 'Del temor de ser ridiculizado, líbrame, Jesús.'),
  ('es', '63832738794c6e2c671641a71590eb42a658fdec816f543d684df4021e090b88', 'text', 'en', 'From the fear of being wronged, deliver me, Jesus.', ARRAY[]::text[], 'Del temor de ser agraviado, líbrame, Jesús.'),
  ('es', 'c54147b9f6861e60dc0c024847f867c252d90ad3e9072838029a7828741ade5c', 'text', 'en', 'From the fear of being suspected, deliver me, Jesus.', ARRAY[]::text[], 'Del temor de ser sospechado, líbrame, Jesús.')
) AS given("lang", "sourceHash", "kind", "sourceLang", "source", "protect", "text")
ON CONFLICT ("lang", "sourceHash") DO UPDATE SET
  "text" = EXCLUDED."text", "model" = EXCLUDED."model", "status" = 'done',
  "claimedAt" = NULL, "claimedBy" = NULL, "updatedAt" = CURRENT_TIMESTAMP
WHERE "ContentTranslation"."text" IS DISTINCT FROM EXCLUDED."text"
   OR "ContentTranslation"."status" IS DISTINCT FROM 'done';

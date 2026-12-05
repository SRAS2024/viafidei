-- @idempotent-recoverable
--
-- Four Warsaw churches put back: address maintenance had hidden each under a different
-- church at the same street address.
--
-- WHY: on 2026-11-01 the worker's address maintenance (parish-refresh.ts) unpublished a later
-- row whenever it shared a numbered address key with an earlier one within 250 m, without
-- comparing names, kinds or rites. In Warsaw that hid four churches under chapels or a
-- convent at their addresses (no member held any of them as a favorite or parish):
--   - Kościół parafialny pw. św. Zygmunta, under "Dom zakonny Sióstr Salezjanek" (25 m);
--   - Kościół pw. Świętego Józefa Oblubieńca NMP, under "Kaplica Wieczystej Adoracji" (19 m);
--   - Katedra polowa Wojska Polskiego NMP Królowej Polski (the Field Cathedral of the Polish
--     Army), under "Kaplica domowa" (27 m);
--   - Kościół pw. Posłania Uczniów Pańskich, under "Kaplica" (56 m).
-- The worker now merges only a pair with the same name, kind and rite within 250 m
-- (src/lib/parish-verification/duplicates.ts), so it will not hide them again.
--
-- Each row is snapshotted into PublishedContentVersion, republished, its _meta.dedup moved to
-- _meta.restored, and the restore logged. Only while the row is still unpublished under exactly
-- that keeper. No ContentSlugAlias or favorite pointed elsewhere (checked read-only, 2026-12-04).
--
-- Deploy safety: four guarded single-row updates; safe to run again (a restored row no longer
-- matches).
SET LOCAL lock_timeout = '5s';

CREATE TEMP TABLE parish_restore_0167 ON COMMIT DROP AS
SELECT content."id", content."slug"
  FROM "PublishedContent" AS content
  JOIN (VALUES
    ('cmts3r707179ejzzf7coumzfl', 'koscio-parafialny-pw-sw-zygmunta-warszawa', 'dom-zakonny-siostr-salezjanek-warsaw'),
    ('cmts3rcj017a5jzzf5gox52b8', 'koscio-pw-swietego-jozefa-oblubienca-najswietszej-maryi-panny-warszawa', 'kaplica-wieczystej-adoracji'),
    ('cmts3s2hg17dwjzzf1xybpd48', 'katedra-polowa-wojska-polskiego-najswietszej-maryi-panny-krolowej-polski-warszaw', 'kaplica-domowa-warsaw'),
    ('cmts3zupo19z6jzzfdsxsqqt0', 'koscio-pw-pos-ania-uczniow-panskich-warszawa', 'kaplica-warsaw')
  ) AS wrong("id", "slug", "keeperSlug")
    ON content."id" = wrong."id" AND content."slug" = wrong."slug"
 WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
   AND NOT content."isPublished"
   AND content."payload"->'_meta'->'dedup'->>'rule' = 'address-key+within-250m'
   AND content."payload"->'_meta'->'dedup'->>'keeperSlug' = wrong."keeperSlug";

INSERT INTO "PublishedContentVersion"
  ("id", "publishedContentId", "contentType", "slug", "version", "title", "subtitle", "payload",
   "contentChecksum", "changeSummary", "reason", "changeKind", "qualityScore", "evidenceCount", "createdAt")
SELECT 'pcv_' || md5(content."id" || ':0167'), content."id", 'PARISH', content."slug", content."version",
       content."title", content."subtitle", content."payload", content."contentChecksum",
       'restore: wrongly merged under a different church at the same address',
       'migration 0167', 'restore', 1, 1, CURRENT_TIMESTAMP
  FROM "PublishedContent" AS content
  JOIN parish_restore_0167 AS r ON r."id" = content."id"
ON CONFLICT ("id") DO NOTHING;

UPDATE "PublishedContent" AS content
   SET "isPublished" = true,
       "unpublishedAt" = NULL,
       "payload" = jsonb_set(
         content."payload" #- '{_meta,dedup}',
         '{_meta,restored}',
         jsonb_build_object('at', '2026-12-04', 'reason',
           'wrongly merged under a different church at the same address (migration 0167)',
           'wasDedup', content."payload"->'_meta'->'dedup'),
         true),
       "contentChecksum" = NULL,
       "version" = content."version" + 1,
       "updatedAt" = CURRENT_TIMESTAMP
  FROM parish_restore_0167 AS r
 WHERE content."id" = r."id";

INSERT INTO "AdminWorkerLog" ("id", "severity", "category", "eventName", "message", "contentType", "relatedEntityId", "safeMetadata", "createdAt")
SELECT 'awl_' || md5(r."id" || ':0167'), 'INFO', 'PUBLISHING', 'parish_wrong_merge_restored',
       'Republished ' || r."slug" || ': wrongly merged under a different church at the same address (migration 0167).',
       'PARISH', r."id", jsonb_build_object('migration', '0167', 'slug', r."slug"), CURRENT_TIMESTAMP
  FROM parish_restore_0167 AS r
ON CONFLICT ("id") DO NOTHING;

-- @idempotent-recoverable
--
-- Two listings withdrawn from the parish directory on their own bodies' evidence.
--
-- WHY: the owner's standing yes of 2026-11-28 covers listings an official source proves are
-- not Catholic parishes in communion with Rome; each removal is backed up and logged.
--
--   1. "St. Michael the Archangel Catholic Church", 1950 Bartram Rd, Jacksonville, Florida
--      (slug st-michael-the-archangel-catholic-church-jacksonville). Its own site,
--      https://www.stmichaelcatholic.org/, read 2026-11-28, says it "is a Catholic chapel
--      serviced by the Society of Saint Pius X". The SSPX is not in full communion
--      (the directory's own rule, src/lib/admin-worker/communion-verifier.ts); it is not a
--      parish of the Diocese of St. Augustine (its diocesan list, dosafl.com, has no such
--      parish).
--   2. "K.K.K.T", Mwanza, Tanzania (slug k-k-k-t-mwanza). KKKT is Kanisa la Kiinjili la
--      Kilutheri Tanzania, the Evangelical Lutheran Church in Tanzania, which names itself
--      so on its own site (https://elct.or.tz/index.php/gender-justice-program/, read
--      2026-11-28: "the women of KKKT"). A Lutheran church, not a Catholic one.
--
-- How: as 0073 and 0080, unpublish (never delete) and reject the checklist item, so neither
-- the OpenStreetMap sweep nor the dedup restore brings the listing back. First, each row is
-- copied whole (with its checklist item) into "ParishRemoval" with the evidence: restoring
-- that backup undoes the removal.
--
-- Deploy safety: three guarded statements on two rows, matched by id, slug and title while
-- still published. Safe to run again: a withdrawn row no longer matches.
SET LOCAL lock_timeout = '5s';

WITH withdrawn("id", "slug", "title", "reason", "evidenceUrl", "evidenceExcerpt") AS (VALUES
  ('cmvwmk4dt0qdzirm6me43c6xy', 'st-michael-the-archangel-catholic-church-jacksonville',
   'St. Michael the Archangel Catholic Church', 'not_in_communion',
   'https://www.stmichaelcatholic.org/',
   'St. Michael the Archangel is a Catholic chapel serviced by the Society of Saint Pius X.'),
  ('cmvwmettk053rirm6ilkwx1j5', 'k-k-k-t-mwanza', 'K.K.K.T', 'not_catholic',
   'https://elct.or.tz/index.php/gender-justice-program/',
   'Evangelical Lutheran Church in Tanzania: "the women of KKKT".')
)
INSERT INTO "ParishRemoval"
  ("id", "contentId", "slug", "title", "reason", "evidenceUrl", "evidenceExcerpt", "backup",
   "removedBy")
SELECT 'prm_' || md5(content."id"), content."id", content."slug", content."title",
       withdrawn."reason", withdrawn."evidenceUrl", withdrawn."evidenceExcerpt",
       jsonb_build_object(
         'publishedContent', to_jsonb(content.*),
         'checklistItem', (SELECT to_jsonb(item.*) FROM "ChecklistItem" AS item
                           WHERE item."id" = content."checklistItemId")
       ),
       'migration 0161 (owner''s standing yes, 2026-11-28)'
FROM withdrawn
JOIN "PublishedContent" AS content
  ON content."id" = withdrawn."id"
 AND content."slug" = withdrawn."slug"
 AND content."title" = withdrawn."title"
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."isPublished"
ON CONFLICT ("contentId") DO NOTHING;

WITH withdrawn("id", "slug", "title", "reason") AS (VALUES
  ('cmvwmk4dt0qdzirm6me43c6xy', 'st-michael-the-archangel-catholic-church-jacksonville',
   'St. Michael the Archangel Catholic Church',
   'Withdrawn: a chapel of the Society of Saint Pius X, not a parish in communion with Rome (its own site, stmichaelcatholic.org, 2026-11-28).'),
  ('cmvwmettk053rirm6ilkwx1j5', 'k-k-k-t-mwanza', 'K.K.K.T',
   'Withdrawn: a church of the Evangelical Lutheran Church in Tanzania (KKKT), not a Catholic church (elct.or.tz, 2026-11-28).')
)
UPDATE "ChecklistItem" AS item
SET "approvalStatus" = 'REJECTED'::"ChecklistApprovalStatus",
    "rejectedAt" = CURRENT_TIMESTAMP,
    "rejectedReason" = withdrawn."reason",
    "updatedAt" = CURRENT_TIMESTAMP
FROM withdrawn, "PublishedContent" AS content
WHERE item."approvalStatus" <> 'REJECTED'::"ChecklistApprovalStatus"
  AND item."id" = content."checklistItemId"
  AND content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = withdrawn."id"
  AND content."slug" = withdrawn."slug"
  AND content."title" = withdrawn."title";

WITH withdrawn("id", "slug", "title") AS (VALUES
  ('cmvwmk4dt0qdzirm6me43c6xy', 'st-michael-the-archangel-catholic-church-jacksonville',
   'St. Michael the Archangel Catholic Church'),
  ('cmvwmettk053rirm6ilkwx1j5', 'k-k-k-t-mwanza', 'K.K.K.T')
)
UPDATE "PublishedContent" AS content
SET "isPublished" = false,
    "unpublishedAt" = CURRENT_TIMESTAMP,
    "updatedAt" = CURRENT_TIMESTAMP
FROM withdrawn
WHERE content."isPublished"
  AND content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = withdrawn."id"
  AND content."slug" = withdrawn."slug"
  AND content."title" = withdrawn."title";

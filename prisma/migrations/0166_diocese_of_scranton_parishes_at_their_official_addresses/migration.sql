-- @idempotent-recoverable
--
-- The parishes of the Diocese of Scranton (north-east Pennsylvania) at the addresses, telephone numbers and websites their
-- diocese gives (owner item 10).
--
-- WHY: as for 0162-0165, the directory's streets and postal codes came from OpenStreetMap and
-- Nominatim and were often guesses. The Diocese of Scranton's parish finder (https://www.dioceseofscranton.org/find-a-parish/, read 2026-11-28 by
-- scripts/parishes/verify-diocese.ts --source=us-diocese-scranton; robots.txt disallows only /wp-admin/) lists its parishes with address,
-- telephone and website.
--
-- Each row was matched by agreeing signals (src/lib/parish-verification/match.ts): the same
-- name and town, or website or telephone, and the directory's own point within 1.5 km of the
-- official address (US Census Geocoder); a match farther off needs a website or telephone
-- match too. Doubted rows (mostly same names in other towns) are NOT here: 16 rows are.
--
-- Each update stores the official values and the names of the confirmed fields
-- ("verifiedFields"); the internal "ParishFieldVerification" table records each field's page
-- and date; the diocese is registered in "ParishSource".
--
-- Deploy safety: one targeted update per row, matched by id and slug and only while it still
-- holds exactly the street and postal code read from production on 2026-11-28 and has no
-- "verifiedFields" yet. Safe to run again.
SET LOCAL lock_timeout = '5s';

-- queen-of-the-apostles-parish-avoca = https://www.dioceseofscranton.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"715 Hawthorne Street","postalCode":"18641","diocese":"Diocese of Scranton","phone":"(570) 457-3412","website":"https://stmaryavoca.com/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '715 hawthorne st 18641 pa',
    "subtitle" = 'Parish · Avoca, PA, United States · Diocese of Scranton',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmz90j2fj9irm61fwm4whe'
  AND content."slug" = 'queen-of-the-apostles-parish-avoca'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '715 Hawthorne Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '18641'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofscranton.org/find-a-parish/', 'us-diocese-scranton:queen-of-the-apostles-parish-avoca', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"715 Hawthorne Street"'::jsonb), ('postalCode', '"18641"'::jsonb), ('diocese', '"Diocese of Scranton"'::jsonb), ('phone', '"(570) 457-3412"'::jsonb), ('website', '"https://stmaryavoca.com/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmz90j2fj9irm61fwm4whe' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- our-lady-queen-of-peace-brodheadsville = https://www.dioceseofscranton.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"1402 Route 209","postalCode":"18322","diocese":"Diocese of Scranton","phone":"(610) 681-6137","website":"http://qopchurch.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '1402 209 route 18322 pa',
    "subtitle" = 'Parish · Brodheadsville, PA, United States · Diocese of Scranton',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwm29h21ijkhsv04ijp85yf'
  AND content."slug" = 'our-lady-queen-of-peace-brodheadsville'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '1402 Route 209'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '18322'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofscranton.org/find-a-parish/', 'us-diocese-scranton:our-lady-queen-of-peace-parish-brodheadsville', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"1402 Route 209"'::jsonb), ('postalCode', '"18322"'::jsonb), ('diocese', '"Diocese of Scranton"'::jsonb), ('phone', '"(610) 681-6137"'::jsonb), ('website', '"http://qopchurch.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwm29h21ijkhsv04ijp85yf' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-gregory-clarks-green = https://www.dioceseofscranton.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"330 North Abington Road","postalCode":"18411","diocese":"Diocese of Scranton","phone":"(570) 587-4808","website":"http://www.thechurchofstgregory.com","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '330 abington n rd 18411 pa',
    "subtitle" = 'Parish · Clarks Green, PA, United States · Diocese of Scranton',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpokadda3qirm65jnixj0m'
  AND content."slug" = 'saint-gregory-clarks-green'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '330 North Abington Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '18411'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofscranton.org/find-a-parish/', 'us-diocese-scranton:saint-gregory-parish-clarks-green', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"330 North Abington Road"'::jsonb), ('postalCode', '"18411"'::jsonb), ('diocese', '"Diocese of Scranton"'::jsonb), ('phone', '"(570) 587-4808"'::jsonb), ('website', '"http://www.thechurchofstgregory.com"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpokadda3qirm65jnixj0m' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- good-shepherd-church-drums = https://www.dioceseofscranton.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"87 South Hunter Highway","postalCode":"18222","diocese":"Diocese of Scranton","phone":"(570) 788-3141","website":"https://sites.google.com/view/good-shepherd-church-drums-pa/home","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '87 hunter hwy s 18222 pa',
    "subtitle" = 'Parish · Drums, PA, United States · Diocese of Scranton',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpderac1csirm6qrtsqgo0'
  AND content."slug" = 'good-shepherd-church-drums'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '87 South Hunter Highway'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '18222'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofscranton.org/find-a-parish/', 'us-diocese-scranton:good-shepherd-parish-drums', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"87 South Hunter Highway"'::jsonb), ('postalCode', '"18222"'::jsonb), ('diocese', '"Diocese of Scranton"'::jsonb), ('phone', '"(570) 788-3141"'::jsonb), ('website', '"https://sites.google.com/view/good-shepherd-church-drums-pa/home"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpderac1csirm6qrtsqgo0' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- st-john-s-east-stroudsburg = https://www.dioceseofscranton.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"5171 Milford Road","postalCode":"18302","diocese":"Diocese of Scranton","phone":"(570) 223-9144","website":"http://www.churchofstjohn.com","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '5171 milford rd 18302 pa',
    "subtitle" = 'Parish · East Stroudsburg, PA, United States · Diocese of Scranton',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwm3e9g1n0mhsv0m2yr66pu'
  AND content."slug" = 'st-john-s-east-stroudsburg'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '5171 Milford Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '18302'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofscranton.org/find-a-parish/', 'us-diocese-scranton:saint-john-parish-east-stroudsburg', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"5171 Milford Road"'::jsonb), ('postalCode', '"18302"'::jsonb), ('diocese', '"Diocese of Scranton"'::jsonb), ('phone', '"(570) 223-9144"'::jsonb), ('website', '"http://www.churchofstjohn.com"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwm3e9g1n0mhsv0m2yr66pu' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- st-matthew-s-church-east-stroudsburg = https://www.dioceseofscranton.org/find-a-parish/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"78 Ridgeway Street","postalCode":"18301","diocese":"Diocese of Scranton","phone":"(570) 421-2342","website":"http://www.stmatthewspa.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '78 ridgeway st 18301 pa',
    "subtitle" = 'Parish · East Stroudsburg, PA, United States · Diocese of Scranton',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpoku0da5zirm62smr3ovs'
  AND content."slug" = 'st-matthew-s-church-east-stroudsburg'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '78 Ridgeway Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '18301'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofscranton.org/find-a-parish/', 'us-diocese-scranton:saint-matthew-parish-east-stroudsburg', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"78 Ridgeway Street"'::jsonb), ('postalCode', '"18301"'::jsonb), ('diocese', '"Diocese of Scranton"'::jsonb), ('phone', '"(570) 421-2342"'::jsonb), ('website', '"http://www.stmatthewspa.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpoku0da5zirm62smr3ovs' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-rita-church-gouldsboro = https://www.dioceseofscranton.org/find-a-parish/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"512 Main Street","postalCode":"18424","diocese":"Diocese of Scranton","phone":"(570) 842-4995","website":"http://www.stritaspa.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '512 main st 18424 pa',
    "subtitle" = 'Parish · Gouldsboro, PA, United States · Diocese of Scranton',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwn3zpl2yr1irm6kgcnzxyg'
  AND content."slug" = 'saint-rita-church-gouldsboro'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '512 Main Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '18424'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofscranton.org/find-a-parish/', 'us-diocese-scranton:saint-rita-parish-gouldsboro', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"512 Main Street"'::jsonb), ('postalCode', '"18424"'::jsonb), ('diocese', '"Diocese of Scranton"'::jsonb), ('phone', '"(570) 842-4995"'::jsonb), ('website', '"http://www.stritaspa.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwn3zpl2yr1irm6kgcnzxyg' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- exaltation-of-the-holy-cross-wilkes-barre = https://www.dioceseofscranton.org/find-a-parish/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"420 Main Road","postalCode":"18706","diocese":"Diocese of Scranton","phone":"(570) 823-6242","website":"http://www.exhc.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '420 main rd 18706 pa',
    "subtitle" = 'Parish · Wilkes-Barre, PA, United States · Diocese of Scranton',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwm2jth1jouhsv044k3l0am'
  AND content."slug" = 'exaltation-of-the-holy-cross-wilkes-barre'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '420 Main Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '18706'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofscranton.org/find-a-parish/', 'us-diocese-scranton:exaltation-of-the-holy-cross-parish-hanover-township', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"420 Main Road"'::jsonb), ('postalCode', '"18706"'::jsonb), ('diocese', '"Diocese of Scranton"'::jsonb), ('phone', '"(570) 823-6242"'::jsonb), ('website', '"http://www.exhc.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwm2jth1jouhsv044k3l0am' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- the-church-of-saint-ignatius-loyola-kingston = https://www.dioceseofscranton.org/find-a-parish/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"339 North Maple Avenue","postalCode":"18704","diocese":"Diocese of Scranton","phone":"(570) 288-6446","website":"http://www.stignatiuspa.com","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '339 ave maple n 18704 pennsylvania',
    "subtitle" = 'Parish · Kingston, Pennsylvania, United States · Diocese of Scranton',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwoxk6uaa04irm67kamhp5y'
  AND content."slug" = 'the-church-of-saint-ignatius-loyola-kingston'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '339 North Maple Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '18704'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofscranton.org/find-a-parish/', 'us-diocese-scranton:saint-ignatius-loyola-parish-kingston', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"339 North Maple Avenue"'::jsonb), ('postalCode', '"18704"'::jsonb), ('diocese', '"Diocese of Scranton"'::jsonb), ('phone', '"(570) 288-6446"'::jsonb), ('website', '"http://www.stignatiuspa.com"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwoxk6uaa04irm67kamhp5y' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- holy-child-parish-mansfield = https://www.dioceseofscranton.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"240 South Main Street","postalCode":"16933","diocese":"Diocese of Scranton","phone":"(570) 662-3568","website":"https://holychildparish.com/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '240 main s st 16933 pa',
    "subtitle" = 'Parish · Mansfield, PA, United States · Diocese of Scranton',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlueit0oevhsv0ui6xybtw'
  AND content."slug" = 'holy-child-parish-mansfield'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '237 South Main Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '16933'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofscranton.org/find-a-parish/', 'us-diocese-scranton:holy-child-parish-mansfield', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"240 South Main Street"'::jsonb), ('postalCode', '"16933"'::jsonb), ('diocese', '"Diocese of Scranton"'::jsonb), ('phone', '"(570) 662-3568"'::jsonb), ('website', '"https://holychildparish.com/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlueit0oevhsv0ui6xybtw' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-joseph-s-church-matamoras = https://www.dioceseofscranton.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"309 Avenue F","postalCode":"18336","diocese":"Diocese of Scranton","phone":"(570) 491-2618","website":"https://www.stjosephsmatamoras.com/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '309 ave f 18336 pa',
    "subtitle" = 'Parish · Matamoras, PA, United States · Diocese of Scranton',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlwusm0x3uhsv0x8gmk87h'
  AND content."slug" = 'saint-joseph-s-church-matamoras'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '307 Avenue F'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '18336'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofscranton.org/find-a-parish/', 'us-diocese-scranton:saint-joseph-parish-matamoras', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"309 Avenue F"'::jsonb), ('postalCode', '"18336"'::jsonb), ('diocese', '"Diocese of Scranton"'::jsonb), ('phone', '"(570) 491-2618"'::jsonb), ('website', '"https://www.stjosephsmatamoras.com/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlwusm0x3uhsv0x8gmk87h' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- all-saints-parish-plymouth = https://www.dioceseofscranton.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"66 Willow Street","postalCode":"18651","diocese":"Diocese of Scranton","phone":"(570) 779-5323","website":"https://larksvilleplymouthcatholiccommunity.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '66 st willow 18651 pa',
    "subtitle" = 'Parish · Plymouth, PA, United States · Diocese of Scranton',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwm0t6n1ct4hsv03fph9yl3'
  AND content."slug" = 'all-saints-parish-plymouth'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '66 Willow Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '18651'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofscranton.org/find-a-parish/', 'us-diocese-scranton:all-saints-parish-plymouth', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"66 Willow Street"'::jsonb), ('postalCode', '"18651"'::jsonb), ('diocese', '"Diocese of Scranton"'::jsonb), ('phone', '"(570) 779-5323"'::jsonb), ('website', '"https://larksvilleplymouthcatholiccommunity.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwm0t6n1ct4hsv03fph9yl3' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-peter-s-cathedral-scranton = https://www.dioceseofscranton.org/find-a-parish/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"315 Wyoming Avenue","postalCode":"18503","diocese":"Diocese of Scranton","phone":"(570) 344-7231","website":"https://www.stpeterscathedral.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '315 ave wyoming 18503 pa',
    "subtitle" = 'Cathedral · Scranton, PA, United States · Diocese of Scranton',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwoz7baagm9irm64080etgu'
  AND content."slug" = 'saint-peter-s-cathedral-scranton'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '315 Wyoming Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '18503'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofscranton.org/find-a-parish/', 'us-diocese-scranton:cathedral-of-saint-peter-parish-scranton', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"315 Wyoming Avenue"'::jsonb), ('postalCode', '"18503"'::jsonb), ('diocese', '"Diocese of Scranton"'::jsonb), ('phone', '"(570) 344-7231"'::jsonb), ('website', '"https://www.stpeterscathedral.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwoz7baagm9irm64080etgu' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- our-lady-of-hope-wilkes-barre = https://www.dioceseofscranton.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"40 Park Avenue","postalCode":"18702","diocese":"Diocese of Scranton","phone":"(570) 852-5303","website":"http://www.ourladyofhope.us","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '40 ave park 18702 pa',
    "subtitle" = 'Parish · Wilkes-Barre, PA, United States · Diocese of Scranton',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwm2l4r1ju7hsv0drz9u8nd'
  AND content."slug" = 'our-lady-of-hope-wilkes-barre'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '40 Park Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '18702'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofscranton.org/find-a-parish/', 'us-diocese-scranton:our-lady-of-hope-parish-wilkes-barre', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"40 Park Avenue"'::jsonb), ('postalCode', '"18702"'::jsonb), ('diocese', '"Diocese of Scranton"'::jsonb), ('phone', '"(570) 852-5303"'::jsonb), ('website', '"http://www.ourladyofhope.us"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwm2l4r1ju7hsv0drz9u8nd' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- st-andrew-parish-wilkes-barre = https://www.dioceseofscranton.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"316 Parrish Street","postalCode":"18702","diocese":"Diocese of Scranton","phone":"(570) 823-1948","website":"http://www.standrewwilkesbarre.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '316 parrish st 18702 pa',
    "subtitle" = 'Parish · Wilkes-Barre, PA, United States · Diocese of Scranton',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwm2ksr1jsvhsv0n9w6nj1o'
  AND content."slug" = 'st-andrew-parish-wilkes-barre'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '316 Parrish Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '18702'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofscranton.org/find-a-parish/', 'us-diocese-scranton:saint-andrew-parish-wilkes-barre', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"316 Parrish Street"'::jsonb), ('postalCode', '"18702"'::jsonb), ('diocese', '"Diocese of Scranton"'::jsonb), ('phone', '"(570) 823-1948"'::jsonb), ('website', '"http://www.standrewwilkesbarre.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwm2ksr1jsvhsv0n9w6nj1o' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- st-boniface-catholic-church-williamsport = https://www.dioceseofscranton.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"326 Washington Boulevard","postalCode":"17701","diocese":"Diocese of Scranton","phone":"(570) 326-1544","website":"https://www.stbonifacecatholic.com/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '326 blvd washington 17701 pa',
    "subtitle" = 'Parish · Williamsport, PA, United States · Diocese of Scranton',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpjeqpcpeeirm6u8fsw7ow'
  AND content."slug" = 'st-boniface-catholic-church-williamsport'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '326 Washington Boulevard'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '17701'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofscranton.org/find-a-parish/', 'us-diocese-scranton:saint-boniface-parish-williamsport', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"326 Washington Boulevard"'::jsonb), ('postalCode', '"17701"'::jsonb), ('diocese', '"Diocese of Scranton"'::jsonb), ('phone', '"(570) 326-1544"'::jsonb), ('website', '"https://www.stbonifacecatholic.com/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpjeqpcpeeirm6u8fsw7ow' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

INSERT INTO "ParishSource" ("id", "key", "countryCode", "jurisdiction", "kind", "listUrl", "termsUrl",
  "termsStatus", "robotsOk", "adapter", "lastRunAt", "recordCount", "matchedCount", "notes")
VALUES ('psrc_' || md5('us-diocese-scranton'), 'us-diocese-scranton', 'US', 'Diocese of Scranton',
  'diocese', 'https://www.dioceseofscranton.org/find-a-parish/', 'https://www.dioceseofscranton.org/robots.txt', 'ok', true,
  'src/lib/parish-verification/dpi-gis.ts', TIMESTAMP '2026-11-29 12:00:00', 98, 16,
  'robots.txt disallows only /wp-admin/ (read 2026-11-28). The public parish finder page is read once, by script, to check listed facts.')
ON CONFLICT ("key") DO NOTHING;

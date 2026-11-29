-- @idempotent-recoverable
--
-- The parishes of the Diocese of Wilmington (Delaware and Maryland's Eastern Shore) at the addresses, telephone numbers and websites their
-- diocese gives (owner item 10).
--
-- WHY: as for 0162-0165, the directory's streets and postal codes came from OpenStreetMap and
-- Nominatim and were often guesses. The Diocese of Wilmington's parish finder (https://www.cdow.org/find-a-parish/, read 2026-11-28 by
-- scripts/parishes/verify-diocese.ts --source=us-diocese-wilmington; robots.txt disallows only /wp-admin/) lists its parishes with address,
-- telephone and website.
--
-- Each row was matched by agreeing signals (src/lib/parish-verification/match.ts): the same
-- name and town, or website or telephone, and the directory's own point within 1.5 km of the
-- official address (US Census Geocoder); a match farther off needs a website or telephone
-- match too. Doubted rows (mostly same names in other towns) are NOT here: 26 rows are.
--
-- Each update stores the official values and the names of the confirmed fields
-- ("verifiedFields"); the internal "ParishFieldVerification" table records each field's page
-- and date; the diocese is registered in "ParishSource".
--
-- Deploy safety: one targeted update per row, matched by id and slug and only while it still
-- holds exactly the street and postal code read from production on 2026-11-28 and has no
-- "verifiedFields" yet. Safe to run again.
SET LOCAL lock_timeout = '5s';

-- cathedral-of-saint-peter-wilmington = https://www.cdow.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"6th and West Streets","postalCode":"19801","diocese":"Diocese of Wilmington","phone":"(302) 652&ndash;0743","website":"http://www.downtowncatholic.com/the-cathedral-of-saint-peter.html","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '6th and streets w 19801 de',
    "subtitle" = 'Cathedral · Wilmington, DE, United States · Diocese of Wilmington',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpaf0xbpbvirm6jd376pen'
  AND content."slug" = 'cathedral-of-saint-peter-wilmington'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '500 North West Street at West 6th Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '19801'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.cdow.org/find-a-parish/', 'us-diocese-wilmington:183', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"6th and West Streets"'::jsonb), ('postalCode', '"19801"'::jsonb), ('diocese', '"Diocese of Wilmington"'::jsonb), ('phone', '"(302) 652&ndash;0743"'::jsonb), ('website', '"http://www.downtowncatholic.com/the-cathedral-of-saint-peter.html"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpaf0xbpbvirm6jd376pen' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- corpus-christi-church-elsmere = https://www.cdow.org/find-a-parish/ (name+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"905 New Road","postalCode":"19805","diocese":"Diocese of Wilmington","phone":"(302) 994-2922","website":"http://www.stmatthewsde.com/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '905 new rd 19805 delaware',
    "subtitle" = 'Parish · Elsmere, Delaware, United States · Diocese of Wilmington',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwp5d9zb5ajirm6exudjaan'
  AND content."slug" = 'corpus-christi-church-elsmere'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '905 New Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '19805'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.cdow.org/find-a-parish/', 'us-diocese-wilmington:106', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"905 New Road"'::jsonb), ('postalCode', '"19805"'::jsonb), ('diocese', '"Diocese of Wilmington"'::jsonb), ('phone', '"(302) 994-2922"'::jsonb), ('website', '"http://www.stmatthewsde.com/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwp5d9zb5ajirm6exudjaan' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- church-of-the-good-shepherd-perryville = https://www.cdow.org/find-a-parish/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"831 Aiken Avenue","postalCode":"21903","diocese":"Diocese of Wilmington","phone":"(410) 642-6534","website":"https://www.goodshepherdcecilmd.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '831 aiken ave 21903 md',
    "subtitle" = 'Parish · Perryville, MD, United States · Diocese of Wilmington',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpmfx5d1ioirm6dten7oa1'
  AND content."slug" = 'church-of-the-good-shepherd-perryville'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '831 Aiken Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '21903'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.cdow.org/find-a-parish/', 'us-diocese-wilmington:152', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"831 Aiken Avenue"'::jsonb), ('postalCode', '"21903"'::jsonb), ('diocese', '"Diocese of Wilmington"'::jsonb), ('phone', '"(410) 642-6534"'::jsonb), ('website', '"https://www.goodshepherdcecilmd.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpmfx5d1ioirm6dten7oa1' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- church-of-the-holy-child-wilmington = https://www.cdow.org/find-a-parish/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"2500 Naamans Road","postalCode":"19810","diocese":"Diocese of Wilmington","phone":"(302) 475-6486","website":"https://www.chcparish.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '2500 naamans rd 19810 de',
    "subtitle" = 'Parish · Wilmington, DE, United States · Diocese of Wilmington',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwp77lvbcroirm6bgqnw4jt'
  AND content."slug" = 'church-of-the-holy-child-wilmington'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '2500 Naamans Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '19810'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.cdow.org/find-a-parish/', 'us-diocese-wilmington:105', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"2500 Naamans Road"'::jsonb), ('postalCode', '"19810"'::jsonb), ('diocese', '"Diocese of Wilmington"'::jsonb), ('phone', '"(302) 475-6486"'::jsonb), ('website', '"https://www.chcparish.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwp77lvbcroirm6bgqnw4jt' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- holy-rosary-roman-catholic-church-claymont = https://www.cdow.org/find-a-parish/ (name+town+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"3200 Philadelphia Pike","postalCode":"19703","diocese":"Diocese of Wilmington","phone":"(302) 798-2904","website":"https://www.hrparish.com/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '3200 philadelphia pike 19703 de',
    "subtitle" = 'Parish · Claymont, DE, United States · Diocese of Wilmington',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwluumc0pulhsv0betu4f36'
  AND content."slug" = 'holy-rosary-roman-catholic-church-claymont'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '3200 Philadelphia Pike'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '19703'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.cdow.org/find-a-parish/', 'us-diocese-wilmington:108', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"3200 Philadelphia Pike"'::jsonb), ('postalCode', '"19703"'::jsonb), ('diocese', '"Diocese of Wilmington"'::jsonb), ('phone', '"(302) 798-2904"'::jsonb), ('website', '"https://www.hrparish.com/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwluumc0pulhsv0betu4f36' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- immaculate-conception-church-elkton = https://www.cdow.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"454 Bow Street Extension","postalCode":"21921","diocese":"Diocese of Wilmington","phone":"(410) 398-1100","website":"https://www.iccelkton.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '454 bow extension st 21921 md',
    "subtitle" = 'Parish · Elkton, MD, United States · Diocese of Wilmington',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxf7j0zbqhsv04gwp6hhe'
  AND content."slug" = 'immaculate-conception-church-elkton'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '455 Bow Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '21921-5476'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.cdow.org/find-a-parish/', 'us-diocese-wilmington:153', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"454 Bow Street Extension"'::jsonb), ('postalCode', '"21921"'::jsonb), ('diocese', '"Diocese of Wilmington"'::jsonb), ('phone', '"(410) 398-1100"'::jsonb), ('website', '"https://www.iccelkton.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxf7j0zbqhsv04gwp6hhe' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-anthony-of-padua-roman-catholic-church-wilmington = https://www.cdow.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"901 N Dupont St.","postalCode":"19805","diocese":"Diocese of Wilmington","phone":"(302) 421-3700","website":"https://sapde.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '901 dupont n st 19805 de',
    "subtitle" = 'Parish · Wilmington, DE, United States · Diocese of Wilmington',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwo0edj6kpfirm6wa2ylgrk'
  AND content."slug" = 'saint-anthony-of-padua-roman-catholic-church-wilmington'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '901 North Dupont Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '19805'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.cdow.org/find-a-parish/', 'us-diocese-wilmington:114', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"901 N Dupont St."'::jsonb), ('postalCode', '"19805"'::jsonb), ('diocese', '"Diocese of Wilmington"'::jsonb), ('phone', '"(302) 421-3700"'::jsonb), ('website', '"https://sapde.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwo0edj6kpfirm6wa2ylgrk' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-benedict-roman-catholic-church-ridgely = https://www.cdow.org/find-a-parish/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"408 Central Ave.","postalCode":"21660","diocese":"Diocese of Wilmington","phone":"(410) 634-2253","website":"https://www.beparish.com/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '408 ave central 21660 md',
    "subtitle" = 'Parish · Ridgely, MD, United States · Diocese of Wilmington',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpk01ecrtxirm68gutw9jr'
  AND content."slug" = 'saint-benedict-roman-catholic-church-ridgely'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '408 Central Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '21660'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.cdow.org/find-a-parish/', 'us-diocese-wilmington:150', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"408 Central Ave."'::jsonb), ('postalCode', '"21660"'::jsonb), ('diocese', '"Diocese of Wilmington"'::jsonb), ('phone', '"(410) 634-2253"'::jsonb), ('website', '"https://www.beparish.com/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpk01ecrtxirm68gutw9jr' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-elizabeth-roman-catholic-church-wilmington = https://www.cdow.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"1500 Cedar Street","postalCode":"19805","diocese":"Diocese of Wilmington","phone":"(302) 652-3626","website":"https://www.steparish.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '1500 cedar st 19805 de',
    "subtitle" = 'Parish · Wilmington, DE, United States · Diocese of Wilmington',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpj8zgcos6irm6zfbfh89s'
  AND content."slug" = 'saint-elizabeth-roman-catholic-church-wilmington'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '1500 Cedar Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '19805'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.cdow.org/find-a-parish/', 'us-diocese-wilmington:116', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"1500 Cedar Street"'::jsonb), ('postalCode', '"19805"'::jsonb), ('diocese', '"Diocese of Wilmington"'::jsonb), ('phone', '"(302) 652-3626"'::jsonb), ('website', '"https://www.steparish.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpj8zgcos6irm6zfbfh89s' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-elizabeth-of-hungary-church-denton = https://www.cdow.org/find-a-parish/ (name+town+website+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"106 So. First Street","postalCode":"21629","diocese":"Diocese of Wilmington","phone":"(410) 634-2253","website":"https://www.beparish.com/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '106 first so st 21629 md',
    "subtitle" = 'Parish · Denton, MD, United States · Diocese of Wilmington',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpjbvgcp3sirm63pk1wzzm'
  AND content."slug" = 'saint-elizabeth-of-hungary-church-denton'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '108 South 1st Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '21629'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.cdow.org/find-a-parish/', 'us-diocese-wilmington:151', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"106 So. First Street"'::jsonb), ('postalCode', '"21629"'::jsonb), ('diocese', '"Diocese of Wilmington"'::jsonb), ('phone', '"(410) 634-2253"'::jsonb), ('website', '"https://www.beparish.com/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpjbvgcp3sirm63pk1wzzm' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-hedwig-s-roman-catholic-church-wilmington = https://www.cdow.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"408 S. Harrison Street","postalCode":"19805","diocese":"Diocese of Wilmington","phone":"(302) 594-1400","website":"https://www.sthedwigde.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '408 harrison s st 19805 de',
    "subtitle" = 'Parish · Wilmington, DE, United States · Diocese of Wilmington',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmicto0jatirm6s66eepsm'
  AND content."slug" = 'saint-hedwig-s-roman-catholic-church-wilmington'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '408 South Harrison Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '19805'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.cdow.org/find-a-parish/', 'us-diocese-wilmington:118', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"408 S. Harrison Street"'::jsonb), ('postalCode', '"19805"'::jsonb), ('diocese', '"Diocese of Wilmington"'::jsonb), ('phone', '"(302) 594-1400"'::jsonb), ('website', '"https://www.sthedwigde.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmicto0jatirm6s66eepsm' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-helena-s-roman-catholic-church-wilmington = https://www.cdow.org/find-a-parish/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"602 Philadelphia Pike","postalCode":"19809","diocese":"Diocese of Wilmington","phone":"(302) 764-0325","website":"https://sainthelenas.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '602 philadelphia pike 19809 delaware',
    "subtitle" = 'Parish · Wilmington, Delaware, United States · Diocese of Wilmington',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmmqe610xfirm6v4jp97gy'
  AND content."slug" = 'saint-helena-s-roman-catholic-church-wilmington'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '602 Philadelphia Pike'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '19809'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.cdow.org/find-a-parish/', 'us-diocese-wilmington:119', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"602 Philadelphia Pike"'::jsonb), ('postalCode', '"19809"'::jsonb), ('diocese', '"Diocese of Wilmington"'::jsonb), ('phone', '"(302) 764-0325"'::jsonb), ('website', '"https://sainthelenas.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmmqe610xfirm6v4jp97gy' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-john-the-apostle-milford = https://www.cdow.org/find-a-parish/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"506 Seabury Ave.","postalCode":"19963","diocese":"Diocese of Wilmington","phone":"(302) 422-5123","website":"https://www.stjohnsmilford.com/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '506 ave seabury 19963 de',
    "subtitle" = 'Parish · Milford, DE, United States · Diocese of Wilmington',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwn2yqf2un8irm6lkzout9b'
  AND content."slug" = 'saint-john-the-apostle-milford'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '506 Seabury Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '19963'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.cdow.org/find-a-parish/', 'us-diocese-wilmington:146', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"506 Seabury Ave."'::jsonb), ('postalCode', '"19963"'::jsonb), ('diocese', '"Diocese of Wilmington"'::jsonb), ('phone', '"(302) 422-5123"'::jsonb), ('website', '"https://www.stjohnsmilford.com/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwn2yqf2un8irm6lkzout9b' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-john-the-beloved-parish-wilmington = https://www.cdow.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"907 Milltown Road","postalCode":"19808","diocese":"Diocese of Wilmington","phone":"(302) 999-0211","website":"https://www.sjbde.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '907 milltown rd 19808 de',
    "subtitle" = 'Parish · Wilmington, DE, United States · Diocese of Wilmington',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwp5tjob73zirm6sy8020rz'
  AND content."slug" = 'saint-john-the-beloved-parish-wilmington'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '907 Milltown Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '19808'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.cdow.org/find-a-parish/', 'us-diocese-wilmington:121', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"907 Milltown Road"'::jsonb), ('postalCode', '"19808"'::jsonb), ('diocese', '"Diocese of Wilmington"'::jsonb), ('phone', '"(302) 999-0211"'::jsonb), ('website', '"https://www.sjbde.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwp5tjob73zirm6sy8020rz' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-joseph-catholic-church-wilmington = https://www.cdow.org/find-a-parish/ (name+town+website+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"1012 N. French Street","postalCode":"19801","diocese":"Diocese of Wilmington","phone":"(302) 658-4535","website":"https://www.stjosephfrenchst.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '1012 french n st 19801 delaware',
    "subtitle" = 'Parish · Wilmington, Delaware, United States · Diocese of Wilmington',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwoiegp8kd8irm603gqkwz3'
  AND content."slug" = 'saint-joseph-catholic-church-wilmington'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '1012 North French Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '19801'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.cdow.org/find-a-parish/', 'us-diocese-wilmington:123', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"1012 N. French Street"'::jsonb), ('postalCode', '"19801"'::jsonb), ('diocese', '"Diocese of Wilmington"'::jsonb), ('phone', '"(302) 658-4535"'::jsonb), ('website', '"https://www.stjosephfrenchst.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwoiegp8kd8irm603gqkwz3' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-joseph-on-the-brandywine-wilmington = https://www.cdow.org/find-a-parish/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"10 Old Church Road","postalCode":"19807","diocese":"Diocese of Wilmington","phone":"(302) 658-7017","website":"https://www.stjosephonthebrandywine.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '10 church old rd 19807 de',
    "subtitle" = 'Parish · Wilmington, DE, United States · Diocese of Wilmington',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwok4fo8r68irm6tv53hmgg'
  AND content."slug" = 'saint-joseph-on-the-brandywine-wilmington'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '10 Old Church Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '19807'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.cdow.org/find-a-parish/', 'us-diocese-wilmington:124', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"10 Old Church Road"'::jsonb), ('postalCode', '"19807"'::jsonb), ('diocese', '"Diocese of Wilmington"'::jsonb), ('phone', '"(302) 658-7017"'::jsonb), ('website', '"https://www.stjosephonthebrandywine.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwok4fo8r68irm6tv53hmgg' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-jude-mission-church-north-east = https://www.cdow.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"928 Turkey Pt Rd.","postalCode":"21901","diocese":"Diocese of Wilmington","phone":"(410) 398-1100","website":"https://churches.cecilcounty.net/saint-judes-mission-church/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '928 pt rd turkey 21901 md',
    "subtitle" = 'Parish · North East, MD, United States · Diocese of Wilmington',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxf950zbyhsv0zhjrzwh5'
  AND content."slug" = 'saint-jude-mission-church-north-east'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '928 Turkey Point Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '21901'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.cdow.org/find-a-parish/', 'us-diocese-wilmington:157', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"928 Turkey Pt Rd."'::jsonb), ('postalCode', '"21901"'::jsonb), ('diocese', '"Diocese of Wilmington"'::jsonb), ('phone', '"(410) 398-1100"'::jsonb), ('website', '"https://churches.cecilcounty.net/saint-judes-mission-church/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxf950zbyhsv0zhjrzwh5' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- st-jude-the-apostle-church-lewes = https://www.cdow.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"152 Tulip Drive","postalCode":"19958","diocese":"Diocese of Wilmington","phone":"(302) 644-7300","website":"https://www.stjudelewes.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '152 dr tulip 19958 de',
    "subtitle" = 'Parish · Lewes, DE, United States · Diocese of Wilmington',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwp5ewtb5hdirm6tr6ipt37'
  AND content."slug" = 'st-jude-the-apostle-church-lewes'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '154 Tulip Drive'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '19958'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.cdow.org/find-a-parish/', 'us-diocese-wilmington:143', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"152 Tulip Drive"'::jsonb), ('postalCode', '"19958"'::jsonb), ('diocese', '"Diocese of Wilmington"'::jsonb), ('phone', '"(302) 644-7300"'::jsonb), ('website', '"https://www.stjudelewes.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwp5ewtb5hdirm6tr6ipt37' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-luke-catholic-church-ocean-city = https://www.cdow.org/find-a-parish/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"100th & Coastal Hwy.","postalCode":"21842","diocese":"Diocese of Wilmington","phone":"(410) 250-0300","website":"https://www.stlukeoc.com/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '100th and coastal hwy 21842 md',
    "subtitle" = 'Parish · Ocean City, MD, United States · Diocese of Wilmington',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpgi2ycdp1irm6o17crbwm'
  AND content."slug" = 'saint-luke-catholic-church-ocean-city'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '9903 Coastal Highway'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '21842'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.cdow.org/find-a-parish/', 'us-diocese-wilmington:180', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"100th & Coastal Hwy."'::jsonb), ('postalCode', '"21842"'::jsonb), ('diocese', '"Diocese of Wilmington"'::jsonb), ('phone', '"(410) 250-0300"'::jsonb), ('website', '"https://www.stlukeoc.com/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpgi2ycdp1irm6o17crbwm' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- st-mary-magdalen-catholic-church-wilmington = https://www.cdow.org/find-a-parish/ (name+town+website+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"7 Sharpley Road","postalCode":"19803","diocese":"Diocese of Wilmington","phone":"(302) 652-6800","website":"https://www.smmchurch.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '7 rd sharpley 19803 de',
    "subtitle" = 'Parish · Wilmington, DE, United States · Diocese of Wilmington',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpqic3di33irm6ex5g63gc'
  AND content."slug" = 'st-mary-magdalen-catholic-church-wilmington'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '7 Sharpley Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '19803'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.cdow.org/find-a-parish/', 'us-diocese-wilmington:128', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"7 Sharpley Road"'::jsonb), ('postalCode', '"19803"'::jsonb), ('diocese', '"Diocese of Wilmington"'::jsonb), ('phone', '"(302) 652-6800"'::jsonb), ('website', '"https://www.smmchurch.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpqic3di33irm6ex5g63gc' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- st-mary-of-the-assumption-hockessin = https://www.cdow.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"7200 Lancaster Pk.","postalCode":"19707","diocese":"Diocese of Wilmington","phone":"(302) 239-7100","website":"https://www.smachurch.com/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '7200 lancaster pk 19707 de',
    "subtitle" = 'Parish · Hockessin, DE, United States · Diocese of Wilmington',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlpk4h070hhsv0av0xq6bx'
  AND content."slug" = 'st-mary-of-the-assumption-hockessin'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '7200 Lancaster Pike'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '19707'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.cdow.org/find-a-parish/', 'us-diocese-wilmington:126', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"7200 Lancaster Pk."'::jsonb), ('postalCode', '"19707"'::jsonb), ('diocese', '"Diocese of Wilmington"'::jsonb), ('phone', '"(302) 239-7100"'::jsonb), ('website', '"https://www.smachurch.com/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlpk4h070hhsv0av0xq6bx' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-mary-of-the-immaculate-conception-church-wilmington = https://www.cdow.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"600 E 6th St.","postalCode":"19801","diocese":"Diocese of Wilmington","phone":"(302) 652-0743","website":"https://catholicmasses.org/united-states/79637/delaware/wilmington/roman-latin/st-mary-of-the-immaculate-conception/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '600 6th e st 19801 de',
    "subtitle" = 'Parish · Wilmington, DE, United States · Diocese of Wilmington',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwoiek38kdjirm6imnjqwow'
  AND content."slug" = 'saint-mary-of-the-immaculate-conception-church-wilmington'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '600 East 6th Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '19801'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.cdow.org/find-a-parish/', 'us-diocese-wilmington:127', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"600 E 6th St."'::jsonb), ('postalCode', '"19801"'::jsonb), ('diocese', '"Diocese of Wilmington"'::jsonb), ('phone', '"(302) 652-0743"'::jsonb), ('website', '"https://catholicmasses.org/united-states/79637/delaware/wilmington/roman-latin/st-mary-of-the-immaculate-conception/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwoiek38kdjirm6imnjqwow' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-nicholas-ukrainian-catholic-church-wilmington = https://www.cdow.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"800 W Lea Boulevard","postalCode":"19802","phone":"(302) 762-5511","website":"http://www.st-nicholas-church.org/","verifiedFields":["address","postalCode","phone","website"]}'::jsonb,
    "addressKey" = '800 blvd lea w 19802 de',
    "subtitle" = 'Parish · Wilmington, DE, United States',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmkdnr0rekirm6wnpmtew1'
  AND content."slug" = 'saint-nicholas-ukrainian-catholic-church-wilmington'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '800 West Lea Boulevard'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '19802'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.cdow.org/find-a-parish/', 'us-diocese-wilmington:130', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"800 W Lea Boulevard"'::jsonb), ('postalCode', '"19802"'::jsonb), ('phone', '"(302) 762-5511"'::jsonb), ('website', '"http://www.st-nicholas-church.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmkdnr0rekirm6wnpmtew1' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-peter-the-apostle-church-historic-new-castle = https://www.cdow.org/find-a-parish/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"521 Harmony Street","postalCode":"19720","diocese":"Diocese of Wilmington","phone":"(302) 328-2335","website":"https://www.sphsnc.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '521 harmony st 19720 de',
    "subtitle" = 'Parish · Historic New Castle, DE, United States · Diocese of Wilmington',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpf7gnc8jkirm6z7bobdc1'
  AND content."slug" = 'saint-peter-the-apostle-church-historic-new-castle'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '521 Harmony Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '19720'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.cdow.org/find-a-parish/', 'us-diocese-wilmington:134', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"521 Harmony Street"'::jsonb), ('postalCode', '"19720"'::jsonb), ('diocese', '"Diocese of Wilmington"'::jsonb), ('phone', '"(302) 328-2335"'::jsonb), ('website', '"https://www.sphsnc.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpf7gnc8jkirm6z7bobdc1' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-rose-of-lima-catholic-church-chesapeake-city = https://www.cdow.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"301 Lock St","postalCode":"21915","diocese":"Diocese of Wilmington","phone":"(302) 378-5800","website":"https://www.stjosephmiddletown.com/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '301 lock st 21915 md',
    "subtitle" = 'Parish · Chesapeake City, MD, United States · Diocese of Wilmington',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxf7i0zbphsv08x9oxpm4'
  AND content."slug" = 'saint-rose-of-lima-catholic-church-chesapeake-city'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '301 Lock Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '21915'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.cdow.org/find-a-parish/', 'us-diocese-wilmington:159', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"301 Lock St"'::jsonb), ('postalCode', '"21915"'::jsonb), ('diocese', '"Diocese of Wilmington"'::jsonb), ('phone', '"(302) 378-5800"'::jsonb), ('website', '"https://www.stjosephmiddletown.com/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxf7i0zbphsv08x9oxpm4' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-teresa-catholic-church-port-deposit = https://www.cdow.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"162 North Main Street","postalCode":"21904","diocese":"Diocese of Wilmington","phone":"(410) 642-6534","website":"https://www.goodshepherdcecilmd.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '162 main n st 21904 md',
    "subtitle" = 'Parish · Port Deposit, MD, United States · Diocese of Wilmington',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpow3wdbfrirm62n95o7ox'
  AND content."slug" = 'saint-teresa-catholic-church-port-deposit'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '164 North Main Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '21904'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.cdow.org/find-a-parish/', 'us-diocese-wilmington:160', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"162 North Main Street"'::jsonb), ('postalCode', '"21904"'::jsonb), ('diocese', '"Diocese of Wilmington"'::jsonb), ('phone', '"(410) 642-6534"'::jsonb), ('website', '"https://www.goodshepherdcecilmd.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpow3wdbfrirm62n95o7ox' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

INSERT INTO "ParishSource" ("id", "key", "countryCode", "jurisdiction", "kind", "listUrl", "termsUrl",
  "termsStatus", "robotsOk", "adapter", "lastRunAt", "recordCount", "matchedCount", "notes")
VALUES ('psrc_' || md5('us-diocese-wilmington'), 'us-diocese-wilmington', 'US', 'Diocese of Wilmington',
  'diocese', 'https://www.cdow.org/find-a-parish/', 'https://www.cdow.org/robots.txt', 'ok', true,
  'src/lib/parish-verification/dpi-gis.ts', TIMESTAMP '2026-11-29 12:00:00', 79, 26,
  'robots.txt disallows only /wp-admin/ (read 2026-11-28). The public parish finder page is read once, by script, to check listed facts.')
ON CONFLICT ("key") DO NOTHING;

-- @idempotent-recoverable
--
-- The parishes of the Diocese of Orlando (central Florida) at the addresses, telephone
-- numbers, email addresses and websites their diocese gives (owner item 10).
--
-- WHY: as for the Diocese of St. Augustine (0162), the directory's streets and postal codes
-- came from OpenStreetMap and Nominatim and were often guesses (St. Margaret Mary, Winter
-- Park, "Lyman Avenue"; St. Vincent de Paul, Wildwood, "Triumph Circle"). The Diocese of
-- Orlando's parish finder (https://www.orlandodiocese.org/find-a-parish/, read 2026-11-28 by
-- scripts/parishes/verify-diocese.ts --source=us-diocese-orlando; robots.txt disallows only
-- /wp-admin/) lists 99 parishes with their address, contact details and the diocese's own
-- coordinates.
--
-- Each row was matched by agreeing signals (src/lib/parish-verification/match.ts): the same
-- name and town, or website or telephone, and the directory's own point within 1.5 km of the
-- diocese's coordinates; all 48 here are within 1.2 km. Doubted rows (St. Jude: 24 km off;
-- same names elsewhere) are NOT here. The three Eastern Catholic parishes the diocese lists
-- (Maronite, Syro-Malabar, Byzantine) get no Latin diocese.
--
-- Each update stores the official values and the names of the confirmed fields
-- ("verifiedFields"); the internal "ParishFieldVerification" table records each field's page
-- and date; the diocese is registered in "ParishSource".
--
-- Deploy safety: one targeted update per row, matched by id and slug and only while it still
-- holds exactly the street and postal code read from production on 2026-11-28 and has no
-- "verifiedFields" yet. Safe to run again.
SET LOCAL lock_timeout = '5s';

-- all-souls-catholic-church-sanford = https://www.orlandodiocese.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"3280 W. 1st. Street","postalCode":"32771","diocese":"Diocese of Orlando","phone":"407-322-3795","website":"http://www.asccsanford.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '1st 3280 st w 32771 fl',
    "subtitle" = 'Parish · Sanford, FL, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwoal7i7p58irm6uf5477tv'
  AND content."slug" = 'all-souls-catholic-church-sanford'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '3280 FL 46'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32771'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:1', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"3280 W. 1st. Street"'::jsonb), ('postalCode', '"32771"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"407-322-3795"'::jsonb), ('website', '"http://www.asccsanford.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwoal7i7p58irm6uf5477tv' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- annunciation-catholic-church-altamonte-springs = https://www.orlandodiocese.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"1020 Montgomery Rd.","postalCode":"32714","diocese":"Diocese of Orlando","phone":"(407) 869-9472","website":"https://annunciationorlando.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '1020 montgomery rd 32714 fl',
    "subtitle" = 'Parish · Altamonte Springs, FL, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpnfznd5k8irm6v4gr1rm4'
  AND content."slug" = 'annunciation-catholic-church-altamonte-springs'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '1020 Montgomery Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32714'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:2', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"1020 Montgomery Rd."'::jsonb), ('postalCode', '"32714"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(407) 869-9472"'::jsonb), ('website', '"https://annunciationorlando.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpnfznd5k8irm6v4gr1rm4' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- ascension-catholic-church-melbourne = https://www.orlandodiocese.org/find-a-parish/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"2950 North Harbor City Blvd.","postalCode":"32935","diocese":"Diocese of Orlando","phone":"(321) 254-1595","website":"https://www.ascensioncatholic.net/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '2950 blvd city harbor n 32935 florida',
    "subtitle" = 'Parish · Melbourne, Florida, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxksi0zythsv0ckw8a8j8'
  AND content."slug" = 'ascension-catholic-church-melbourne'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '2950 North Harbor City Boulevard'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32935'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:4', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"2950 North Harbor City Blvd."'::jsonb), ('postalCode', '"32935"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(321) 254-1595"'::jsonb), ('website', '"https://www.ascensioncatholic.net/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxksi0zythsv0ckw8a8j8' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- basilica-of-saint-paul-daytona-beach = https://www.orlandodiocese.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"317 Mullally St","postalCode":"32114","diocese":"Diocese of Orlando","phone":"(386) 252-5422","website":"https://www.stpauldaytona.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '317 mullally st 32114 florida',
    "subtitle" = 'Minor basilica · Daytona Beach, Florida, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmiqb30ktiirm6g5cjd8q3'
  AND content."slug" = 'basilica-of-saint-paul-daytona-beach'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '317 Mullally Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32114'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:6', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"317 Mullally St"'::jsonb), ('postalCode', '"32114"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(386) 252-5422"'::jsonb), ('website', '"https://www.stpauldaytona.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmiqb30ktiirm6g5cjd8q3' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- blessed-trinity-catholic-church-ocala = https://www.orlandodiocese.org/find-a-parish/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"5 S.E. 17th St.","postalCode":"34471","diocese":"Diocese of Orlando","phone":"(352) 629-8092","website":"http://www.blessedtrinity.org","countryCode":"US","country":"United States","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '17th 5 e s st 34471 fl',
    "subtitle" = 'Parish · Ocala, FL, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxi920zochsv0aqea1nhc'
  AND content."slug" = 'blessed-trinity-catholic-church-ocala'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '5 Southeast 17th Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34471'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:9', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"5 S.E. 17th St."'::jsonb), ('postalCode', '"34471"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(352) 629-8092"'::jsonb), ('website', '"http://www.blessedtrinity.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxi920zochsv0aqea1nhc' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- blessed-trinity-catholic-church-conway = https://www.orlandodiocese.org/find-a-parish/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"4545 Anderson Rd","postalCode":"32812","diocese":"Diocese of Orlando","phone":"(407) 277-1702","website":"https://btccorl.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '4545 anderson rd 32812 florida',
    "subtitle" = 'Parish · Conway, Florida, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmhxn30hk3irm626lmjisc'
  AND content."slug" = 'blessed-trinity-catholic-church-conway'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Carisudo Court'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32812'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:10', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"4545 Anderson Rd"'::jsonb), ('postalCode', '"32812"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(407) 277-1702"'::jsonb), ('website', '"https://btccorl.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmhxn30hk3irm626lmjisc' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- epiphany-catholic-church-church-port-orange = https://www.orlandodiocese.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"201 Lafayette Street","postalCode":"32127","diocese":"Diocese of Orlando","phone":"(386) 767-6111","website":"https://www.ccepiphany.com/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '201 lafayette st 32127 florida',
    "subtitle" = 'Parish · Port Orange, Florida, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpwjxfe5w7irm6z65lqbg8'
  AND content."slug" = 'epiphany-catholic-church-church-port-orange'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '201 Lafayette Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32127'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:13', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"201 Lafayette Street"'::jsonb), ('postalCode', '"32127"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(386) 767-6111"'::jsonb), ('website', '"https://www.ccepiphany.com/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpwjxfe5w7irm6z65lqbg8' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- christ-the-king-catholic-church-32192 = https://www.orlandodiocese.org/find-a-parish/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"14045 N. Hwy 301","postalCode":"32113","diocese":"Diocese of Orlando","phone":"352-595-5605","city":"Citra","verifiedFields":["address","postalCode","diocese","phone"]}'::jsonb,
    "addressKey" = '14045 301 hwy n 32113 florida',
    "subtitle" = 'Parish · Citra, Florida, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxk1q0zvnhsv0y5cpoi32'
  AND content."slug" = 'christ-the-king-catholic-church-32192'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'US 301'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32192'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:11', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"14045 N. Hwy 301"'::jsonb), ('postalCode', '"32113"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"352-595-5605"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxk1q0zvnhsv0y5cpoi32' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- corpus-christi-catholic-church-celebration = https://www.orlandodiocese.org/find-a-parish/ (name+town+website+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"1050 Celebration Ave","postalCode":"34747","diocese":"Diocese of Orlando","phone":"(321) 939-1491","website":"http://www.celebrationcatholic.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '1050 ave celebration 34747 fl',
    "subtitle" = 'Parish · Celebration, FL, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwoos4k9aa8irm6uiuwcu8y'
  AND content."slug" = 'corpus-christi-catholic-church-celebration'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '1050 Celebration Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34747'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:16', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"1050 Celebration Ave"'::jsonb), ('postalCode', '"34747"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(321) 939-1491"'::jsonb), ('website', '"http://www.celebrationcatholic.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwoos4k9aa8irm6uiuwcu8y' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- good-shepherd-catholic-church-azalea-park = https://www.orlandodiocese.org/find-a-parish/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"5900 Oleander Dr.","postalCode":"32807","diocese":"Diocese of Orlando","phone":"(407) 277-3939","website":"http://gs.church/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '5900 dr oleander 32807 florida',
    "subtitle" = 'Parish · Azalea Park, Florida, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlximx0zpuhsv0vo39y8pf'
  AND content."slug" = 'good-shepherd-catholic-church-azalea-park'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Heather Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32807'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:18', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"5900 Oleander Dr."'::jsonb), ('postalCode', '"32807"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(407) 277-3939"'::jsonb), ('website', '"http://gs.church/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlximx0zpuhsv0vo39y8pf' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- holy-cross-catholic-church = https://www.orlandodiocese.org/find-a-parish/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"12600 Marsfield Ave","postalCode":"32837","diocese":"Diocese of Orlando","phone":"407-438-0990","website":"http://www.holycrossorlando.org/","city":"Orlando","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '12600 ave marsfield 32837 florida',
    "subtitle" = 'Parish · Orlando, Florida, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmhhgp0frxirm6tks6p42s'
  AND content."slug" = 'holy-cross-catholic-church'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Marsfield Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32837'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:19', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"12600 Marsfield Ave"'::jsonb), ('postalCode', '"32837"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"407-438-0990"'::jsonb), ('website', '"http://www.holycrossorlando.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmhhgp0frxirm6tks6p42s' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- holy-family-catholic-church-orlando = https://www.orlandodiocese.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"5125 South Apopka Vineland Rd","postalCode":"32819","diocese":"Diocese of Orlando","phone":"(407) 876-2211","website":"http://www.holyfamilyorlando.com/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '5125 apopka rd s vineland 32819 florida',
    "subtitle" = 'Parish · Orlando, Florida, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmequp04rnirm6bcnr4waj'
  AND content."slug" = 'holy-family-catholic-church-orlando'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '5125 Apopka Vineland Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32819'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:21', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"5125 South Apopka Vineland Rd"'::jsonb), ('postalCode', '"32819"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(407) 876-2211"'::jsonb), ('website', '"http://www.holyfamilyorlando.com/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmequp04rnirm6bcnr4waj' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- holy-name-of-jesus = https://www.orlandodiocese.org/find-a-parish/ (name+website+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"3050 North Hwy. A1A","postalCode":"32903","diocese":"Diocese of Orlando","phone":"(321) 773-2783","website":"https://www.hnj.org/","city":"Indialantic","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '3050 a1a hwy n 32903 florida',
    "subtitle" = 'Parish · Indialantic, Florida, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlq9yu09oahsv0jecc28i8'
  AND content."slug" = 'holy-name-of-jesus'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Hurley Drive'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32903'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:22', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"3050 North Hwy. A1A"'::jsonb), ('postalCode', '"32903"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(321) 773-2783"'::jsonb), ('website', '"https://www.hnj.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlq9yu09oahsv0jecc28i8' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- holy-redeemer-catholic-church-kissimmee = https://www.orlandodiocese.org/find-a-parish/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"1603 N. Thacker Ave.","postalCode":"34741","diocese":"Diocese of Orlando","phone":"(407)847-2500","website":"https://www.hredeemer.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '1603 ave n thacker 34741 fl',
    "subtitle" = 'Parish · Kissimmee, FL, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxijs0zpkhsv0e7in51z8'
  AND content."slug" = 'holy-redeemer-catholic-church-kissimmee'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '1603 Thacker Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34741'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:23', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"1603 N. Thacker Ave."'::jsonb), ('postalCode', '"34741"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(407)847-2500"'::jsonb), ('website', '"https://www.hredeemer.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxijs0zpkhsv0e7in51z8' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- holy-spirit-catholic-church-mims = https://www.orlandodiocese.org/find-a-parish/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"2309 Holder Rd","postalCode":"32754","diocese":"Diocese of Orlando","phone":"(321) 269-2282","website":"http://holyspiritmims.com","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '2309 holder rd 32754 florida',
    "subtitle" = 'Parish · Mims, Florida, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwnlp1v4y4lirm6kx63f7j0'
  AND content."slug" = 'holy-spirit-catholic-church-mims'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '2399 Holder Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32754'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:25', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"2309 Holder Rd"'::jsonb), ('postalCode', '"32754"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(321) 269-2282"'::jsonb), ('website', '"http://holyspiritmims.com"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwnlp1v4y4lirm6kx63f7j0' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- incarnation-catholic-church-orlando = https://www.orlandodiocese.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"1515 Edgewater Drive","postalCode":"32804","diocese":"Diocese of Orlando","phone":"(407) 843-2886","website":"https://www.incarnationcc.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '1515 dr edgewater 32804 florida',
    "subtitle" = 'Parish · Orlando, Florida, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmi30r0i6hirm6sf3ctcg8'
  AND content."slug" = 'incarnation-catholic-church-orlando'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Eastin Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32804'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:28', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"1515 Edgewater Drive"'::jsonb), ('postalCode', '"32804"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(407) 843-2886"'::jsonb), ('website', '"https://www.incarnationcc.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmi30r0i6hirm6sf3ctcg8' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- basilica-of-mary-queen-of-the-universe-orlando = https://www.orlandodiocese.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"8300 Vineland Ave","postalCode":"32821","diocese":"Diocese of Orlando","phone":"(407) 239-6600","website":"http://www.mqus.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '8300 ave vineland 32821 fl',
    "subtitle" = 'Minor basilica · Orlando, FL, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwn1qs52pq3irm6czwpi3in'
  AND content."slug" = 'basilica-of-mary-queen-of-the-universe-orlando'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '8300 Vineland Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32821'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:5', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"8300 Vineland Ave"'::jsonb), ('postalCode', '"32821"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(407) 239-6600"'::jsonb), ('website', '"http://www.mqus.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwn1qs52pq3irm6czwpi3in' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- most-precious-blood-oviedo = https://www.orlandodiocese.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"113 Lockwood Blvd.","postalCode":"32765","diocese":"Diocese of Orlando","phone":"(407) 365-3231","website":"http://www.oviedocatholic.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '113 blvd lockwood 32765 fl',
    "subtitle" = 'Parish · Oviedo, FL, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwo46ty6zvkirm6kk39flaf'
  AND content."slug" = 'most-precious-blood-oviedo'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '113 Lockwood Boulevard'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32765'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:30', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"113 Lockwood Blvd."'::jsonb), ('postalCode', '"32765"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(407) 365-3231"'::jsonb), ('website', '"http://www.oviedocatholic.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwo46ty6zvkirm6kk39flaf' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- nativity-catholic-church = https://www.orlandodiocese.org/find-a-parish/ (name+website+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"3255 N. Ronald Reagan Blvd","postalCode":"32750","diocese":"Diocese of Orlando","phone":"407-322-3961","website":"http://www.nativity.org","city":"Longwood","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '3255 blvd n reagan ronald 32750 florida',
    "subtitle" = 'Parish · Longwood, Florida, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwloiw1035ahsv06u1a1kkt'
  AND content."slug" = 'nativity-catholic-church'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Ronald Reagan Boulevard'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32795'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:31', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"3255 N. Ronald Reagan Blvd"'::jsonb), ('postalCode', '"32750"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"407-322-3961"'::jsonb), ('website', '"http://www.nativity.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwloiw1035ahsv06u1a1kkt' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- our-lady-of-grace-palm-bay = https://www.orlandodiocese.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"300 Malabar Road SE","postalCode":"32907","diocese":"Diocese of Orlando","phone":"(321) 725-3066","website":"http://ourladyofgracechurch.com/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '300 malabar rd se 32907 florida',
    "subtitle" = 'Parish · Palm Bay, Florida, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlywn415auhsv0mwgv4ped'
  AND content."slug" = 'our-lady-of-grace-palm-bay'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Antiquera Street Southeast'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32909'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:33', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"300 Malabar Road SE"'::jsonb), ('postalCode', '"32907"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(321) 725-3066"'::jsonb), ('website', '"http://ourladyofgracechurch.com/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlywn415auhsv0mwgv4ped' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- our-lady-of-hope-catholic-church-port-orange = https://www.orlandodiocese.org/find-a-parish/ (name+town+website+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"4675 S. Clyde Morris Blvd.","postalCode":"32129","diocese":"Diocese of Orlando","phone":"386-788-6144","website":"http://www.ladyofhope.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '4675 blvd clyde morris s 32129 fl',
    "subtitle" = 'Parish · Port Orange, FL, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmfob108hgirm6peorwdyh'
  AND content."slug" = 'our-lady-of-hope-catholic-church-port-orange'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '4675 Clyde Morris Boulevard'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32129'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:34', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"4675 S. Clyde Morris Blvd."'::jsonb), ('postalCode', '"32129"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"386-788-6144"'::jsonb), ('website', '"http://www.ladyofhope.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmfob108hgirm6peorwdyh' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- our-lady-of-lourdes-church-daytona-beach = https://www.orlandodiocese.org/find-a-parish/ (name+town+website+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"201 University Blvd.","postalCode":"32118","diocese":"Diocese of Orlando","phone":"386-255-0433","website":"http://www.ourladyoflourdesdaytona.com","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '201 blvd university 32118 fl',
    "subtitle" = 'Parish · Daytona Beach, FL, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxiro0zqihsv05cgq7f4o'
  AND content."slug" = 'our-lady-of-lourdes-church-daytona-beach'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '201 University Blvd;University Boulevard'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32118'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:35', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"201 University Blvd."'::jsonb), ('postalCode', '"32118"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"386-255-0433"'::jsonb), ('website', '"http://www.ourladyoflourdesdaytona.com"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxiro0zqihsv05cgq7f4o' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- our-lady-of-the-lakes-deltona = https://www.orlandodiocese.org/find-a-parish/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"1310 Maximillian Street","postalCode":"32725","diocese":"Diocese of Orlando","phone":"(386) 574-2131","website":"http://www.ourladyofthelakes.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '1310 maximillian st 32725 fl',
    "subtitle" = 'Parish · Deltona, FL, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpqffldhqwirm66rdo3p9r'
  AND content."slug" = 'our-lady-of-the-lakes-deltona'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '1310 Maximillian Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32725'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:37', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"1310 Maximillian Street"'::jsonb), ('postalCode', '"32725"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(386) 574-2131"'::jsonb), ('website', '"http://www.ourladyofthelakes.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpqffldhqwirm66rdo3p9r' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- our-lady-of-the-springs-catholic-church-ocala = https://www.orlandodiocese.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"4047 NE 21st Street","postalCode":"34470","diocese":"Diocese of Orlando","phone":"(352) 236-2230","website":"http://www.ourladyofthesprings.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '21st 4047 ne st 34470 florida',
    "subtitle" = 'Parish · Ocala, Florida, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwn0fjm2kcjirm681va05kc'
  AND content."slug" = 'our-lady-of-the-springs-catholic-church-ocala'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Northeast 21st Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34470'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:38', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"4047 NE 21st Street"'::jsonb), ('postalCode', '"34470"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(352) 236-2230"'::jsonb), ('website', '"http://www.ourladyofthesprings.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwn0fjm2kcjirm681va05kc' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- our-lady-star-of-the-sea-new-smyrna-beach = https://www.orlandodiocese.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"4000 S. Atlantic Avenue","postalCode":"32169","diocese":"Diocese of Orlando","phone":"386-427-4530","website":"http://ourladystar.com/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '4000 atlantic ave s 32169 florida',
    "subtitle" = 'Parish · New Smyrna Beach, Florida, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmfo8q08h8irm6027bpr33'
  AND content."slug" = 'our-lady-star-of-the-sea-new-smyrna-beach'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '4000 South Atlantic Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32169'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:39', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"4000 S. Atlantic Avenue"'::jsonb), ('postalCode', '"32169"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"386-427-4530"'::jsonb), ('website', '"http://ourladystar.com/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmfo8q08h8irm6027bpr33' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- prince-of-peace-ormond-beach = https://www.orlandodiocese.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"600 South Nova Rd.","postalCode":"32174","diocese":"Diocese of Orlando","phone":"(386) 672-5272","website":"http://www.princeofpeaceormond.com/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '600 nova rd s 32174 fl',
    "subtitle" = 'Parish · Ormond Beach, FL, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpbcjubt1tirm6fvigq5c9'
  AND content."slug" = 'prince-of-peace-ormond-beach'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '600 Nova Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32174'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:40', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"600 South Nova Rd."'::jsonb), ('postalCode', '"32174"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(386) 672-5272"'::jsonb), ('website', '"http://www.princeofpeaceormond.com/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpbcjubt1tirm6fvigq5c9' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- queen-of-peace-catholic-church-ocala = https://www.orlandodiocese.org/find-a-parish/ (name+town+website+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"6455 SW State Rd. 200","postalCode":"34476","diocese":"Diocese of Orlando","phone":"(352) 854-2181","website":"http://www.ocalaqueenofpeace.com","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '200 6455 rd state sw 34476 fl',
    "subtitle" = 'Parish · Ocala, FL, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmn288129sirm62qfk3gbx'
  AND content."slug" = 'queen-of-peace-catholic-church-ocala'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '6455 Southwest State Road 200'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34476'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:41', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"6455 SW State Rd. 200"'::jsonb), ('postalCode', '"34476"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(352) 854-2181"'::jsonb), ('website', '"http://www.ocalaqueenofpeace.com"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmn288129sirm62qfk3gbx' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- resurrection-catholic-church-lakeland = https://www.orlandodiocese.org/find-a-parish/ (name+town+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"333 Terrace Way","postalCode":"33813","diocese":"Diocese of Orlando","phone":"(863) 646-3556","website":"http://www.rcclakeland.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '333 terrace way 33813 florida',
    "subtitle" = 'Parish · Lakeland, Florida, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmpiuy1ca6irm66su0umyp'
  AND content."slug" = 'resurrection-catholic-church-lakeland'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '3855 South Florida Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33813'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:15', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"333 Terrace Way"'::jsonb), ('postalCode', '"33813"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(863) 646-3556"'::jsonb), ('website', '"http://www.rcclakeland.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmpiuy1ca6irm66su0umyp' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- san-jose-catholic-mission-emporia = https://www.orlandodiocese.org/find-a-parish/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"165 Emporia Road","postalCode":"32105","diocese":"Diocese of Orlando","phone":"(386) 822-6000","verifiedFields":["address","postalCode","diocese","phone"]}'::jsonb,
    "addressKey" = '165 emporia rd 32105 florida',
    "subtitle" = 'Parish · Emporia, Florida, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxkdq0zx3hsv083esbju2'
  AND content."slug" = 'san-jose-catholic-mission-emporia'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Emporia Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32105'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:44', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"165 Emporia Road"'::jsonb), ('postalCode', '"32105"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(386) 822-6000"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxkdq0zx3hsv083esbju2' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- st-ann-s-catholic-church-debary = https://www.orlandodiocese.org/find-a-parish/ (name+town+website+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"26 Dogwood Trail","postalCode":"32713","diocese":"Diocese of Orlando","phone":"(386) 668-8270","website":"http://www.stannsdebary.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '26 dogwood trail 32713 fl',
    "subtitle" = 'Parish · Debary, FL, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmm6b40yo6irm65ymceyfg'
  AND content."slug" = 'st-ann-s-catholic-church-debary'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '26 Dogwood Trail'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32713'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:48', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"26 Dogwood Trail"'::jsonb), ('postalCode', '"32713"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(386) 668-8270"'::jsonb), ('website', '"http://www.stannsdebary.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmm6b40yo6irm65ymceyfg' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-augustine-catholic-church-casselberry = https://www.orlandodiocese.org/find-a-parish/ (name+town+website+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"375 N. Sunset Dr.","postalCode":"32707","diocese":"Diocese of Orlando","phone":"(407) 695-3262","website":"https://staugch.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '375 dr n sunset 32707 fl',
    "subtitle" = 'Parish · Casselberry, FL, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxikl0zpnhsv0gkembmmk'
  AND content."slug" = 'saint-augustine-catholic-church-casselberry'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '375 Sunset Drive N'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32707'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:51', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"375 N. Sunset Dr."'::jsonb), ('postalCode', '"32707"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(407) 695-3262"'::jsonb), ('website', '"https://staugch.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxikl0zpnhsv0gkembmmk' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-charles-borromeo-catholic-church-orlando = https://www.orlandodiocese.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"4001 Edgewater Dr.","postalCode":"32804","diocese":"Diocese of Orlando","phone":"(407) 293-9556","website":"http://www.stcharlesorlando.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '4001 dr edgewater 32804 fl',
    "subtitle" = 'Parish · Orlando, FL, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwp41zyazzgirm63ssnubu9'
  AND content."slug" = 'saint-charles-borromeo-catholic-church-orlando'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '4001 Edgewater Drive'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32804'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:54', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"4001 Edgewater Dr."'::jsonb), ('postalCode', '"32804"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(407) 293-9556"'::jsonb), ('website', '"http://www.stcharlesorlando.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwp41zyazzgirm63ssnubu9' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-james-cathedral-orlando = https://www.orlandodiocese.org/find-a-parish/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"215 N. Orange Ave.","postalCode":"32801","diocese":"Diocese of Orlando","phone":"(407) 422-2005","website":"http://www.stjamesorlando.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '215 ave n orange 32801 fl',
    "subtitle" = 'Cathedral · Orlando, FL, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmhvyx0hdxirm64ecufdo3'
  AND content."slug" = 'saint-james-cathedral-orlando'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '215 North Orange Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32801'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:63', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"215 N. Orange Ave."'::jsonb), ('postalCode', '"32801"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(407) 422-2005"'::jsonb), ('website', '"http://www.stjamesorlando.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmhvyx0hdxirm64ecufdo3' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-john-the-evangelist-catholic-church-viera = https://www.orlandodiocese.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"5655 Stadium Parkway","postalCode":"32940","diocese":"Diocese of Orlando","phone":"(321) 637-9650","website":"https://www.stjohnviera.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '5655 pkwy stadium 32940 florida',
    "subtitle" = 'Parish · Viera, Florida, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmg4ti0acmirm6oha8q4n2'
  AND content."slug" = 'saint-john-the-evangelist-catholic-church-viera'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Stadium Parkway'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32955'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:65', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"5655 Stadium Parkway"'::jsonb), ('postalCode', '"32940"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(321) 637-9650"'::jsonb), ('website', '"https://www.stjohnviera.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmg4ti0acmirm6oha8q4n2' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-john-vianney-catholic-church-orlando = https://www.orlandodiocese.org/find-a-parish/ (name+town+website+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"6200 South Orange Blosson Trail","postalCode":"32809","diocese":"Diocese of Orlando","phone":"(407) 855-5391","website":"http://www.sjvorlando.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '6200 blosson orange s trail 32809 fl',
    "subtitle" = 'Parish · Orlando, FL, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmfura098airm6bf28w9oj'
  AND content."slug" = 'saint-john-vianney-catholic-church-orlando'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '6200 South Orange Blossom Trail'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32809'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:67', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"6200 South Orange Blosson Trail"'::jsonb), ('postalCode', '"32809"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(407) 855-5391"'::jsonb), ('website', '"http://www.sjvorlando.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmfura098airm6bf28w9oj' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-joseph-of-the-forest-catholic-church-lynn = https://www.orlandodiocese.org/find-a-parish/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"17301 Hwy. 40 E.","postalCode":"34488","diocese":"Diocese of Orlando","phone":"(352) 625-4222","website":"http://www.ourladyofthesprings.org/st-joseph-of-the-forest-mission.html","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '17301 40 e hwy 34488 florida',
    "subtitle" = 'Parish · Lynn, Florida, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxkdv0zx5hsv0y1uryu05'
  AND content."slug" = 'saint-joseph-of-the-forest-catholic-church-lynn'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Southeast 6th Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '22179'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:72', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"17301 Hwy. 40 E."'::jsonb), ('postalCode', '"34488"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(352) 625-4222"'::jsonb), ('website', '"http://www.ourladyofthesprings.org/st-joseph-of-the-forest-mission.html"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxkdv0zx5hsv0y1uryu05' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-lawrence-catholic-church-bushnell = https://www.orlandodiocese.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"320 E. Dade Ave.","postalCode":"33513","diocese":"Diocese of Orlando","phone":"(352) 793-7788","website":"http://stlawrencebushnell.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '320 ave dade e 33513 florida',
    "subtitle" = 'Parish · Bushnell, Florida, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxk4o0zw2hsv0y3nd4kmz'
  AND content."slug" = 'saint-lawrence-catholic-church-bushnell'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'East Belt Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33513'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:75', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"320 E. Dade Ave."'::jsonb), ('postalCode', '"33513"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(352) 793-7788"'::jsonb), ('website', '"http://stlawrencebushnell.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxk4o0zw2hsv0y3nd4kmz' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-margaret-mary-catholic-church-winter-park = https://www.orlandodiocese.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"526 North Park Ave.","postalCode":"32789","diocese":"Diocese of Orlando","phone":"(407) 647-3392","website":"http://www.stmargaretmary.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '526 ave n park 32789 florida',
    "subtitle" = 'Parish · Winter Park, Florida, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxikj0zpmhsv0f5f7il1o'
  AND content."slug" = 'saint-margaret-mary-catholic-church-winter-park'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Lyman Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32789'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:78', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"526 North Park Ave."'::jsonb), ('postalCode', '"32789"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(407) 647-3392"'::jsonb), ('website', '"http://www.stmargaretmary.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxikj0zpmhsv0f5f7il1o' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- st-mary-magdalen-catholic-church-altamonte-springs = https://www.orlandodiocese.org/find-a-parish/ (name+town+website+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"861 Maitland Ave.","postalCode":"32701","diocese":"Diocese of Orlando","phone":"(407) 831-1212","website":"http://www.StMaryMagdalen.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '861 ave maitland 32701 fl',
    "subtitle" = 'Parish · Altamonte Springs, FL, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwn7tty3edkirm624qneq8w'
  AND content."slug" = 'st-mary-magdalen-catholic-church-altamonte-springs'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '861 Maitland Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32701'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:82', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"861 Maitland Ave."'::jsonb), ('postalCode', '"32701"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(407) 831-1212"'::jsonb), ('website', '"http://www.StMaryMagdalen.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwn7tty3edkirm624qneq8w' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-mary-of-the-lakes-catholic-church-eustis = https://www.orlandodiocese.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"218 Ocklawaha Ave","postalCode":"32726","diocese":"Diocese of Orlando","phone":"(352) 483-3500","website":"http://www.stmaryofthelakesparish.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '218 ave ocklawaha 32726 fl',
    "subtitle" = 'Parish · Eustis, FL, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmtyk11u5wirm6xbtsx8xx'
  AND content."slug" = 'saint-mary-of-the-lakes-catholic-church-eustis'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '218 Oklawaha Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32726'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:81', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"218 Ocklawaha Ave"'::jsonb), ('postalCode', '"32726"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(352) 483-3500"'::jsonb), ('website', '"http://www.stmaryofthelakesparish.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmtyk11u5wirm6xbtsx8xx' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-patrick-catholic-church-tangerine = https://www.orlandodiocese.org/find-a-parish/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"6803 Old Hwy 441","postalCode":"32757","diocese":"Diocese of Orlando","phone":"(352) 383-8556","website":"http://stpatrickmtdora.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '441 6803 hwy old 32757 florida',
    "subtitle" = 'Parish · Tangerine, Florida, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwp4ugtb36qirm65ae1mr4a'
  AND content."slug" = 'saint-patrick-catholic-church-tangerine'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Old Highway 441'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32777'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:87', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"6803 Old Hwy 441"'::jsonb), ('postalCode', '"32757"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(352) 383-8556"'::jsonb), ('website', '"http://stpatrickmtdora.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwp4ugtb36qirm65ae1mr4a' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-rose-of-lima-catholic-church-kissimmee = https://www.orlandodiocese.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"3880 Pleasant Hill Rd","postalCode":"34746","diocese":"Diocese of Orlando","phone":"407-932-5004","website":"http://saintroseoflimacc.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '3880 hill pleasant rd 34746 fl',
    "subtitle" = 'Parish · Kissimmee, FL, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwp63xvb89oirm6vhki7te2'
  AND content."slug" = 'saint-rose-of-lima-catholic-church-kissimmee'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '3880 Pleasant Hill Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34746'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:92', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"3880 Pleasant Hill Rd"'::jsonb), ('postalCode', '"34746"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"407-932-5004"'::jsonb), ('website', '"http://saintroseoflimacc.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwp63xvb89oirm6vhki7te2' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-stephen-catholic-church-winter-springs = https://www.orlandodiocese.org/find-a-parish/ (name+town+website+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"575 Tuskawilla Rd.","postalCode":"32708","diocese":"Diocese of Orlando","phone":"(407) 699-5683","website":"http://www.st-stephen.com/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '575 rd tuskawilla 32708 fl',
    "subtitle" = 'Parish · Winter Springs, FL, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmkk8n0s4rirm6yz7wmk3j'
  AND content."slug" = 'saint-stephen-catholic-church-winter-springs'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '575 Tuskawilla Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32708'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:93', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"575 Tuskawilla Rd."'::jsonb), ('postalCode', '"32708"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(407) 699-5683"'::jsonb), ('website', '"http://www.st-stephen.com/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmkk8n0s4rirm6yz7wmk3j' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-teresa-catholic-church-titusville = https://www.orlandodiocese.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"203 Ojibway Ave.","postalCode":"32780","diocese":"Diocese of Orlando","phone":"(321) 268-3441","website":"http://www.saintteresatitusville.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '203 ave ojibway 32780 florida',
    "subtitle" = 'Parish · Titusville, Florida, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxj8p0zshhsv00ipeeuuq'
  AND content."slug" = 'saint-teresa-catholic-church-titusville'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Washington Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32781'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:94', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"203 Ojibway Ave."'::jsonb), ('postalCode', '"32780"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(321) 268-3441"'::jsonb), ('website', '"http://www.saintteresatitusville.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxj8p0zshhsv00ipeeuuq' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-theresa-church-belleview = https://www.orlandodiocese.org/find-a-parish/ (name+town+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"11528 SE US Highway 301","postalCode":"34420","diocese":"Diocese of Orlando","phone":"352-245-2458","website":"http://www.mystcc.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '11528 301 hwy se us 34420 florida',
    "subtitle" = 'Parish · Belleview, Florida, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxiao0zomhsv0g3kvx601'
  AND content."slug" = 'saint-theresa-church-belleview'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '11528 Southeast Highway 301'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34420'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:95', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"11528 SE US Highway 301"'::jsonb), ('postalCode', '"34420"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"352-245-2458"'::jsonb), ('website', '"http://www.mystcc.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxiao0zomhsv0g3kvx601' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-thomas-aquinas-catholic-church-saint-cloud = https://www.orlandodiocese.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"700 Brown Chapel Rd.","postalCode":"34769","diocese":"Diocese of Orlando","phone":"321-355-3411","website":"http://www.stacatholic.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '700 brown chapel rd 34769 florida',
    "subtitle" = 'Parish · Saint Cloud, Florida, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxihx0zpchsv0pmexuzn2'
  AND content."slug" = 'saint-thomas-aquinas-catholic-church-saint-cloud'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'East Irlo Bronson Memorial Highway'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34770'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:97', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"700 Brown Chapel Rd."'::jsonb), ('postalCode', '"34769"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"321-355-3411"'::jsonb), ('website', '"http://www.stacatholic.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxihx0zpchsv0pmexuzn2' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-timothy-catholic-church-the-villages = https://www.orlandodiocese.org/find-a-parish/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"1351 Paige Pl.","postalCode":"32159","diocese":"Diocese of Orlando","phone":"(352) 753-0989","website":"http://www.sttimothycc.com","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '1351 paige pl 32159 florida',
    "subtitle" = 'Parish · The Villages, Florida, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxk1v0zvphsv0xt8651v3'
  AND content."slug" = 'saint-timothy-catholic-church-the-villages'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Paige Place'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32159'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:98', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"1351 Paige Pl."'::jsonb), ('postalCode', '"32159"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(352) 753-0989"'::jsonb), ('website', '"http://www.sttimothycc.com"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxk1v0zvphsv0xt8651v3' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-vincent-de-paul-catholic-church-wildwood = https://www.orlandodiocese.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"5323 E County Road 462","postalCode":"34785","diocese":"Diocese of Orlando","phone":"(352) 330-0220","website":"http://www.sumtercatholic.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '462 5323 county e rd 34785 florida',
    "subtitle" = 'Parish · Wildwood, Florida, United States · Diocese of Orlando',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxk0k0zvkhsv0p4hahq6j'
  AND content."slug" = 'saint-vincent-de-paul-catholic-church-wildwood'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Triumph Circle'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34785'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'us-diocese-orlando:99', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"5323 E County Road 462"'::jsonb), ('postalCode', '"34785"'::jsonb), ('diocese', '"Diocese of Orlando"'::jsonb), ('phone', '"(352) 330-0220"'::jsonb), ('website', '"http://www.sumtercatholic.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxk0k0zvkhsv0p4hahq6j' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

INSERT INTO "ParishSource" ("id", "key", "countryCode", "jurisdiction", "kind", "listUrl", "termsUrl",
  "termsStatus", "robotsOk", "adapter", "lastRunAt", "recordCount", "matchedCount", "notes")
VALUES ('psrc_' || md5('us-diocese-orlando'), 'us-diocese-orlando', 'US', 'Diocese of Orlando',
  'diocese', 'https://www.orlandodiocese.org/find-a-parish/', 'https://www.orlandodiocese.org/robots.txt', 'ok', true,
  'src/lib/parish-verification/dpi-gis.ts', TIMESTAMP '2026-11-29 12:00:00', 99, 48,
  'robots.txt disallows only /wp-admin/ (read 2026-11-28). The public parish finder page is read once, by script, to check listed facts.')
ON CONFLICT ("key") DO NOTHING;

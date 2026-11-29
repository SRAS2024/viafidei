-- @idempotent-recoverable
--
-- The parishes and missions of the Diocese of St. Augustine (north-east Florida) at the
-- addresses, telephone numbers, email addresses and websites their diocese gives (owner
-- item 10: every listing checked against an official source; unconfirmed details withheld).
--
-- WHY: the directory's rows came from OpenStreetMap; their streets and postal codes were
-- often Nominatim's guesses (Christ the King "North Arlington Road", Holy Rosary
-- "Brentwood Avenue 32208", St. Patrick "Blue Whale Way"). The Diocese of St. Augustine's
-- own directory (https://dosafl.com/parishes/, every parish page read on 2026-11-28 by
-- scripts/parishes/verify-diocese.ts) gives each parish's address and contact details.
--
-- Each row was matched to its diocesan page by agreeing signals (src/lib/parish-verification/
-- match.ts): the same name and town, or the same website or telephone number, and the
-- directory's own point within 1.5 km of the official address (US Census Geocoder); every
-- match here is within 471 m. Rows the matcher doubted (Holy Faith, Gainesville: 8.7 km from
-- its official address; same-named parishes in other towns) are NOT in this migration. An
-- Eastern Catholic parish the diocese lists (Our Lady of Peace, Syriac) gets no Latin diocese.
--
-- Each update stores the official values and the names of the confirmed fields
-- ("verifiedFields", src/lib/content-shared/parish-confirmed.ts), the address key and
-- subtitle the application computes; the internal "ParishFieldVerification" table records
-- each field's page and date, never shown publicly. The diocese is registered in
-- "ParishSource" (its robots.txt allows every user agent except named AI crawlers;
-- Content-Signal search=yes, ai-train=no: used here to check listed facts, by script).
--
-- The worker's lanes keep these values (parish-verified.ts reads "verifiedFields").
--
-- Deploy safety: one targeted update per row, each matched by id and slug and only while it
-- still holds exactly the street and postal code read from production on 2026-11-28 and has
-- no "verifiedFields" yet; a row changed since is left alone. Safe to run again.
SET LOCAL lock_timeout = '5s';

-- immaculate-conception-catholic-church-jacksonville = https://dosafl.com/parish/basilica-of-the-immaculate-conception/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"121 E. Duval Street","postalCode":"32202","diocese":"Diocese of St. Augustine","phone":"(904) 359-0331","email":"office@icjax.org","website":"http://www.icjax.org","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '121 duval e st 32202 florida',
    "subtitle" = 'Parish · Jacksonville, Florida, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwp0d80albpirm60fygllf6'
  AND content."slug" = 'immaculate-conception-catholic-church-jacksonville'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Ocean Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32202'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/basilica-of-the-immaculate-conception/', 'dosafl:basilica-of-the-immaculate-conception', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"121 E. Duval Street"'::jsonb), ('postalCode', '"32202"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(904) 359-0331"'::jsonb), ('email', '"office@icjax.org"'::jsonb), ('website', '"http://www.icjax.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwp0d80albpirm60fygllf6' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- blessed-trinity-catholic-church-jacksonville = https://dosafl.com/parish/blessed-trinity-catholic-church/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"10472 Beach Blvd.","postalCode":"32246","diocese":"Diocese of St. Augustine","phone":"(904) 641-1414","website":"http://www.btccjax.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '10472 beach blvd 32246 florida',
    "subtitle" = 'Parish · Jacksonville, Florida, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxl0r0zzkhsv0x7ug9nys'
  AND content."slug" = 'blessed-trinity-catholic-church-jacksonville'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '10472 Beach Boulevard'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32246'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/blessed-trinity-catholic-church/', 'dosafl:blessed-trinity-catholic-church', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"10472 Beach Blvd."'::jsonb), ('postalCode', '"32246"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(904) 641-1414"'::jsonb), ('website', '"http://www.btccjax.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxl0r0zzkhsv0x7ug9nys' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- christ-the-king-catholic-church-jacksonville = https://dosafl.com/parish/christ-the-king-catholic-church/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"742 Arlington Road N.","postalCode":"32211","diocese":"Diocese of St. Augustine","phone":"(904) 724-0080","email":"rectory@ctkcatholic.com","website":"http://www.ctkcatholic.com","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '742 arlington n rd 32211 florida',
    "subtitle" = 'Parish · Jacksonville, Florida, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwp7pccberdirm6g9izt94m'
  AND content."slug" = 'christ-the-king-catholic-church-jacksonville'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'North Arlington Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32211'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/christ-the-king-catholic-church/', 'dosafl:christ-the-king-catholic-church', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"742 Arlington Road N."'::jsonb), ('postalCode', '"32211"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(904) 724-0080"'::jsonb), ('email', '"rectory@ctkcatholic.com"'::jsonb), ('website', '"http://www.ctkcatholic.com"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwp7pccberdirm6g9izt94m' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- corpus-christi-catholic-church-32086 = https://dosafl.com/parish/corpus-christi-catholic-church/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"6175 Datil Pepper Road","postalCode":"32086","diocese":"Diocese of St. Augustine","phone":"(904) 797-4842","email":"office@ccstaug.com","website":"http://www.corpuschristicatholicchurch.org","city":"St. Augustine","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '6175 datil pepper rd 32086 florida',
    "subtitle" = 'Parish · St. Augustine, Florida, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmk6mx0qnbirm69g6h8wd2'
  AND content."slug" = 'corpus-christi-catholic-church-32086'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Datil Pepper Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32086'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/corpus-christi-catholic-church/', 'dosafl:corpus-christi-catholic-church', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"6175 Datil Pepper Road"'::jsonb), ('postalCode', '"32086"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(904) 797-4842"'::jsonb), ('email', '"office@ccstaug.com"'::jsonb), ('website', '"http://www.corpuschristicatholicchurch.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmk6mx0qnbirm69g6h8wd2' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- church-of-the-crucifixion-jacksonville = https://dosafl.com/parish/crucifixion-catholic-church/ (name+town+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"3183 W. Edgewood Avenue","postalCode":"32209","diocese":"Diocese of St. Augustine","phone":"(904) 765-5284","email":"churchofcrucifixion@outlook.com","verifiedFields":["address","postalCode","diocese","phone","email"]}'::jsonb,
    "addressKey" = '3183 ave edgewood w 32209 fl',
    "subtitle" = 'Parish · Jacksonville, FL, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmhlu50ga3irm69sczyeks'
  AND content."slug" = 'church-of-the-crucifixion-jacksonville'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '3183 West Edgewood Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32209'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/crucifixion-catholic-church/', 'dosafl:crucifixion-catholic-church', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"3183 W. Edgewood Avenue"'::jsonb), ('postalCode', '"32209"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(904) 765-5284"'::jsonb), ('email', '"churchofcrucifixion@outlook.com"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmhlu50ga3irm69sczyeks' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- epiphany-catholic-church-lake-city = https://dosafl.com/parish/epiphany-catholic-church/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"1905 SW Epiphany Court","postalCode":"32025","diocese":"Diocese of St. Augustine","phone":"(386) 752-4470","email":"office@epiphanycatholiclc.com","website":"https://www.epiphanycatholiclc.com/","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '1905 ct epiphany sw 32025 florida',
    "subtitle" = 'Parish · Lake City, Florida, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxknd0zy4hsv02dy2ihyn'
  AND content."slug" = 'epiphany-catholic-church-lake-city'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '1986 Southwest Epiphany Court'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32025'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/epiphany-catholic-church/', 'dosafl:epiphany-catholic-church', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"1905 SW Epiphany Court"'::jsonb), ('postalCode', '"32025"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(386) 752-4470"'::jsonb), ('email', '"office@epiphanycatholiclc.com"'::jsonb), ('website', '"https://www.epiphanycatholiclc.com/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxknd0zy4hsv02dy2ihyn' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- holy-family-catholic-church-32696 = https://dosafl.com/parish/holy-family-catholic-church-2/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"17353 NE Highway 27 Alt","postalCode":"32696","diocese":"Diocese of St. Augustine","phone":"(352) 528-2893","email":"office@holyfamilywilliston.org","website":"http://www.holyfamilywilliston.org","city":"Williston","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '17353 27 alt hwy ne 32696 florida',
    "subtitle" = 'Parish · Williston, Florida, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxk4q0zw3hsv0gzfkppgv'
  AND content."slug" = 'holy-family-catholic-church-32696'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Northeast 173 Court'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32696'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/holy-family-catholic-church-2/', 'dosafl:holy-family-catholic-church-2', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"17353 NE Highway 27 Alt"'::jsonb), ('postalCode', '"32696"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(352) 528-2893"'::jsonb), ('email', '"office@holyfamilywilliston.org"'::jsonb), ('website', '"http://www.holyfamilywilliston.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxk4q0zw3hsv0gzfkppgv' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- holy-rosary-catholic-church-jacksonville = https://dosafl.com/parish/holy-rosary-catholic-church/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"4731 Norwood Avenue","postalCode":"32206","diocese":"Diocese of St. Augustine","phone":"(904) 764-3241","email":"holyrosaryjax@comcast.net","verifiedFields":["address","postalCode","diocese","phone","email"]}'::jsonb,
    "addressKey" = '4731 ave norwood 32206 florida',
    "subtitle" = 'Parish · Jacksonville, Florida, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxl020zzhhsv0alxv3qr8'
  AND content."slug" = 'holy-rosary-catholic-church-jacksonville'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Brentwood Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32208'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/holy-rosary-catholic-church/', 'dosafl:holy-rosary-catholic-church', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"4731 Norwood Avenue"'::jsonb), ('postalCode', '"32206"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(904) 764-3241"'::jsonb), ('email', '"holyrosaryjax@comcast.net"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxl020zzhhsv0alxv3qr8' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- mary-queen-of-heaven-catholic-church-jacksonville = https://dosafl.com/parish/mary-queen-of-heaven-catholic-church/ (name+town+website+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"9401 Staples Mill Drive","postalCode":"32244","diocese":"Diocese of St. Augustine","phone":"(904) 777-3168; (904) 612-8166/rectory","email":"mqoh@comcast.net","website":"http://www.maryqueenofheaven.org","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '9401 dr mill staples 32244 fl',
    "subtitle" = 'Parish · Jacksonville, FL, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmifk40jlrirm68rtcu062'
  AND content."slug" = 'mary-queen-of-heaven-catholic-church-jacksonville'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '9401 Staples Mill Drive'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32244'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/mary-queen-of-heaven-catholic-church/', 'dosafl:mary-queen-of-heaven-catholic-church', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"9401 Staples Mill Drive"'::jsonb), ('postalCode', '"32244"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(904) 777-3168; (904) 612-8166/rectory"'::jsonb), ('email', '"mqoh@comcast.net"'::jsonb), ('website', '"http://www.maryqueenofheaven.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmifk40jlrirm68rtcu062' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- most-holy-redeemer-catholic-church-jacksonville = https://dosafl.com/parish/most-holy-redeemer-catholic-church/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"8523 Normandy Blvd.","postalCode":"32221","diocese":"Diocese of St. Augustine","phone":"(904) 786-1192","email":"mhrjax@mhrjax.org","website":"http://www.mhrjax.org","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '8523 blvd normandy 32221 florida',
    "subtitle" = 'Parish · Jacksonville, Florida, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxipk0zq4hsv078dwtumn'
  AND content."slug" = 'most-holy-redeemer-catholic-church-jacksonville'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Moss Haven Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32221'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/most-holy-redeemer-catholic-church/', 'dosafl:most-holy-redeemer-catholic-church', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"8523 Normandy Blvd."'::jsonb), ('postalCode', '"32221"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(904) 786-1192"'::jsonb), ('email', '"mhrjax@mhrjax.org"'::jsonb), ('website', '"http://www.mhrjax.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxipk0zq4hsv078dwtumn' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- our-lady-of-good-counsel-catholic-church-saint-augustine = https://dosafl.com/parish/our-lady-of-good-counsel-catholic-church/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"5950 State Road 16","postalCode":"32092","diocese":"Diocese of St. Augustine","phone":"(904) 824-8688","website":"http://www.olgc-church.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '16 5950 rd state 32092 fl',
    "subtitle" = 'Parish · Saint Augustine, FL, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwptw42dvh8irm60qfzefvm'
  AND content."slug" = 'our-lady-of-good-counsel-catholic-church-saint-augustine'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '5950 State Road 16'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32092'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/our-lady-of-good-counsel-catholic-church/', 'dosafl:our-lady-of-good-counsel-catholic-church', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"5950 State Road 16"'::jsonb), ('postalCode', '"32092"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(904) 824-8688"'::jsonb), ('website', '"http://www.olgc-church.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwptw42dvh8irm60qfzefvm' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- our-lady-guadalupe-catholic-church-mayo = https://dosafl.com/parish/our-lady-of-guadalupe-mission/ (name+town+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"137 E. Main Street","postalCode":"32066","diocese":"Diocese of St. Augustine","phone":"(386) 294-3510","verifiedFields":["address","postalCode","diocese","phone"]}'::jsonb,
    "addressKey" = '137 e main st 32066 fl',
    "subtitle" = 'Parish · Mayo, FL, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmfzfi09qkirm6dmtv1mlb'
  AND content."slug" = 'our-lady-guadalupe-catholic-church-mayo'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '137 Main Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32066'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/our-lady-of-guadalupe-mission/', 'dosafl:our-lady-of-guadalupe-mission', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"137 E. Main Street"'::jsonb), ('postalCode', '"32066"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(386) 294-3510"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmfzfi09qkirm6dmtv1mlb' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- our-lady-of-peace-syriac-catholic-church-jacksonville = https://dosafl.com/parish/our-lady-of-peace-syriac-catholic-church/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"5854 University Blvd. N.","postalCode":"32216","phone":"(904) 597-3875","verifiedFields":["address","postalCode","phone"]}'::jsonb,
    "addressKey" = '5854 blvd n university 32216 florida',
    "subtitle" = 'Parish · Jacksonville, Florida, United States',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmec88037mirm68lmg5sht'
  AND content."slug" = 'our-lady-of-peace-syriac-catholic-church-jacksonville'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Mount Carmel Terrace'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32216'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/our-lady-of-peace-syriac-catholic-church/', 'dosafl:our-lady-of-peace-syriac-catholic-church', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"5854 University Blvd. N."'::jsonb), ('postalCode', '"32216"'::jsonb), ('phone', '"(904) 597-3875"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmec88037mirm68lmg5sht' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- prince-of-peace-catholic-church-jacksonville = https://dosafl.com/parish/prince-of-peace-catholic-church/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"6320 Bennett Road","postalCode":"32216","diocese":"Diocese of St. Augustine","phone":"(904) 733-6860","email":"popofficemanager@yahoo.com","website":"http://www.princeofpeacecatholicchurch.net","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '6320 bennett rd 32216 florida',
    "subtitle" = 'Parish · Jacksonville, Florida, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmk4cl0qdtirm6f7pofm49'
  AND content."slug" = 'prince-of-peace-catholic-church-jacksonville'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Bennett Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32216'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/prince-of-peace-catholic-church/', 'dosafl:prince-of-peace-catholic-church', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"6320 Bennett Road"'::jsonb), ('postalCode', '"32216"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(904) 733-6860"'::jsonb), ('email', '"popofficemanager@yahoo.com"'::jsonb), ('website', '"http://www.princeofpeacecatholicchurch.net"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmk4cl0qdtirm6f7pofm49' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- queen-of-peace-catholic-church-gainesville = https://dosafl.com/parish/queen-of-peace-catholic-church/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"10900 SW 24th Avenue","postalCode":"32607","diocese":"Diocese of St. Augustine","phone":"(352) 332-6279","email":"office@qopparish.org","website":"http://www.qopparish.org","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '10900 24th ave sw 32607 fl',
    "subtitle" = 'Parish · Gainesville, FL, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwp0f35aljbirm6bxdvd911'
  AND content."slug" = 'queen-of-peace-catholic-church-gainesville'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '10900 Southwest 24th Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32607'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/queen-of-peace-catholic-church/', 'dosafl:queen-of-peace-catholic-church', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"10900 SW 24th Avenue"'::jsonb), ('postalCode', '"32607"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(352) 332-6279"'::jsonb), ('email', '"office@qopparish.org"'::jsonb), ('website', '"http://www.qopparish.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwp0f35aljbirm6bxdvd911' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- sacred-heart-catholic-church-green-cove-springs = https://dosafl.com/parish/sacred-heart-mission/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"207 Palmetto Avenue","postalCode":"32043","diocese":"Diocese of St. Augustine","phone":"(904) 284-3811","email":"info@sacredheartgcs.org","website":"http://www.sacredheartcatholicchurch.org","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '207 ave palmetto 32043 florida',
    "subtitle" = 'Parish · Green Cove Springs, Florida, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxibi0zoqhsv0zrxr4oie'
  AND content."slug" = 'sacred-heart-catholic-church-green-cove-springs'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Bay Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32043'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/sacred-heart-mission/', 'dosafl:sacred-heart-mission', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"207 Palmetto Avenue"'::jsonb), ('postalCode', '"32043"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(904) 284-3811"'::jsonb), ('email', '"info@sacredheartgcs.org"'::jsonb), ('website', '"http://www.sacredheartcatholicchurch.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxibi0zoqhsv0zrxr4oie' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- san-jose-catholic-church-jacksonville = https://dosafl.com/parish/san-jose-catholic-church/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"3619 Toledo Road","postalCode":"32217","diocese":"Diocese of St. Augustine","phone":"(904) 733-1630","email":"reception@sjcatholic.org","website":"https://sjcatholic.org/","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '3619 rd toledo 32217 fl',
    "subtitle" = 'Parish · Jacksonville, FL, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxjwo0zv9hsv0t3rmyo5t'
  AND content."slug" = 'san-jose-catholic-church-jacksonville'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '3619 Toledo Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32217'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/san-jose-catholic-church/', 'dosafl:san-jose-catholic-church', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"3619 Toledo Road"'::jsonb), ('postalCode', '"32217"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(904) 733-1630"'::jsonb), ('email', '"reception@sjcatholic.org"'::jsonb), ('website', '"https://sjcatholic.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxjwo0zv9hsv0t3rmyo5t' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- san-sebastian-catholic-church-saint-augustine = https://dosafl.com/parish/san-sebastian-catholic-church/ (name+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"1112 State Road 16","postalCode":"32084","diocese":"Diocese of St. Augustine","phone":"(904) 824-6625","email":"victoria@sansebastiancatholicchurch.com","website":"http://www.sansebastiancatholicchurch.com","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '1112 16 rd state 32084 florida',
    "subtitle" = 'Parish · Saint Augustine, Florida, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwoave87qa7irm6qacedxw5'
  AND content."slug" = 'san-sebastian-catholic-church-saint-augustine'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '1112 State Road 16'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32084'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/san-sebastian-catholic-church/', 'dosafl:san-sebastian-catholic-church', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"1112 State Road 16"'::jsonb), ('postalCode', '"32084"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(904) 824-6625"'::jsonb), ('email', '"victoria@sansebastiancatholicchurch.com"'::jsonb), ('website', '"http://www.sansebastiancatholicchurch.com"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwoave87qa7irm6qacedxw5' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-augustine-catholic-church-student-center-gainesville = https://dosafl.com/parish/st-augustine-catholic-church-student-center/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"1738 W. University Avenue","postalCode":"32603","diocese":"Diocese of St. Augustine","phone":"(352) 372-3533","email":"info@catholicgators.org","website":"http://www.catholicgators.org","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '1738 ave university w 32603 fl',
    "subtitle" = 'Parish · Gainesville, FL, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpren5dlq6irm683k3sjrr'
  AND content."slug" = 'saint-augustine-catholic-church-student-center-gainesville'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '1738 West University Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32603'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/st-augustine-catholic-church-student-center/', 'dosafl:st-augustine-catholic-church-student-center', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"1738 W. University Avenue"'::jsonb), ('postalCode', '"32603"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(352) 372-3533"'::jsonb), ('email', '"info@catholicgators.org"'::jsonb), ('website', '"http://www.catholicgators.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpren5dlq6irm683k3sjrr' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-catherine-of-siena-catholic-church-orange-park = https://dosafl.com/parish/st-catherine-of-siena-catholic-church/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"1649 Kingsley Avenue","postalCode":"32073","diocese":"Diocese of St. Augustine","phone":"(904) 264-0577","email":"parish@stcatherineop.com","website":"http://www.stcatherineop.com","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '1649 ave kingsley 32073 florida',
    "subtitle" = 'Parish · Orange Park, Florida, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwnpjj35djoirm6x1ruf2yd'
  AND content."slug" = 'saint-catherine-of-siena-catholic-church-orange-park'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '1649 Kingsley Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32073'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/st-catherine-of-siena-catholic-church/', 'dosafl:st-catherine-of-siena-catholic-church', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"1649 Kingsley Avenue"'::jsonb), ('postalCode', '"32073"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(904) 264-0577"'::jsonb), ('email', '"parish@stcatherineop.com"'::jsonb), ('website', '"http://www.stcatherineop.com"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwnpjj35djoirm6x1ruf2yd' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- st-elizabeth-ann-seton-catholic-church-palm-coast = https://dosafl.com/parish/st-elizabeth-ann-seton-catholic-church/ (name+town)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"4600 Belle Terre Parkway","postalCode":"32164","diocese":"Diocese of St. Augustine","phone":"(386) 445-2246","email":"info@seaspcfl.org","website":"http://www.seaspcfl.org","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '4600 belle pkwy terre 32164 fl',
    "subtitle" = 'Parish · Palm Coast, FL, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwp4sz8b30lirm6n9ea3g1f'
  AND content."slug" = 'st-elizabeth-ann-seton-catholic-church-palm-coast'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '4600 Belle Terre Parkway'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32164'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/st-elizabeth-ann-seton-catholic-church/', 'dosafl:st-elizabeth-ann-seton-catholic-church', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"4600 Belle Terre Parkway"'::jsonb), ('postalCode', '"32164"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(386) 445-2246"'::jsonb), ('email', '"info@seaspcfl.org"'::jsonb), ('website', '"http://www.seaspcfl.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwp4sz8b30lirm6n9ea3g1f' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- st-james-catholic-church-jacksonville = https://dosafl.com/parish/st-james-mission/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"4427 Emerson St., Building 2-2","postalCode":"32207","diocese":"Diocese of St. Augustine","phone":"(904) 999-1423","email":"office@stjamescc.org","website":"http://www.stjamescc.org","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '2 2 4427 bldg emerson st 32207 fl',
    "subtitle" = 'Parish · Jacksonville, FL, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlqxzp0c43hsv08jdxs1m3'
  AND content."slug" = 'st-james-catholic-church-jacksonville'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '4426 Emerson Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32207'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/st-james-mission/', 'dosafl:st-james-mission', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"4427 Emerson St., Building 2-2"'::jsonb), ('postalCode', '"32207"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(904) 999-1423"'::jsonb), ('email', '"office@stjamescc.org"'::jsonb), ('website', '"http://www.stjamescc.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlqxzp0c43hsv08jdxs1m3' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-john-paul-ii-catholic-church-nocatee = https://dosafl.com/parish/st-john-paul-ii-catholic-church/ (name+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"127 Stonemason Way","postalCode":"32081","diocese":"Diocese of St. Augustine","phone":"(904) 330-0153","email":"office@nocateecatholic.com","website":"http://www.nocateecatholic.com","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '127 stonemason way 32081 florida',
    "subtitle" = 'Parish · Nocatee, Florida, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwp2efuatfqirm6f6py4p3r'
  AND content."slug" = 'saint-john-paul-ii-catholic-church-nocatee'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '127 Stonemason Way'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32081'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/st-john-paul-ii-catholic-church/', 'dosafl:st-john-paul-ii-catholic-church', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"127 Stonemason Way"'::jsonb), ('postalCode', '"32081"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(904) 330-0153"'::jsonb), ('email', '"office@nocateecatholic.com"'::jsonb), ('website', '"http://www.nocateecatholic.com"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwp2efuatfqirm6f6py4p3r' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-john-the-baptist-catholic-church-32112 = https://dosafl.com/parish/st-john-the-baptist-catholic-church-2/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"2725 Highway 17 South","postalCode":"32112","diocese":"Diocese of St. Augustine","phone":"(386) 698-2055","email":"church@sjbch.com","website":"http://www.sjbch.com","city":"Crescent City","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '17 2725 hwy s 32112 florida',
    "subtitle" = 'Parish · Crescent City, Florida, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxl2g0zzuhsv0h6tdrupo'
  AND content."slug" = 'saint-john-the-baptist-catholic-church-32112'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'US 17'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32112'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/st-john-the-baptist-catholic-church-2/', 'dosafl:st-john-the-baptist-catholic-church-2', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"2725 Highway 17 South"'::jsonb), ('postalCode', '"32112"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(386) 698-2055"'::jsonb), ('email', '"church@sjbch.com"'::jsonb), ('website', '"http://www.sjbch.com"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxl2g0zzuhsv0h6tdrupo' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- st-john-the-evangelist-catholic-church-chiefland = https://dosafl.com/parish/st-john-the-evangelist-catholic-church/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"4050 NW US Highway 27A","postalCode":"32626","diocese":"Diocese of St. Augustine","phone":"(352) 493-9723","email":"stjohntheevangelistchiefland@gmail.com","website":"http://www.stjohntheevangelistchiefland.com","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '27a 4050 hwy nw us 32626 florida',
    "subtitle" = 'Parish · Chiefland, Florida, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxkbs0zwyhsv0811h7vsu'
  AND content."slug" = 'st-john-the-evangelist-catholic-church-chiefland'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Young Boulevard'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32644'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/st-john-the-evangelist-catholic-church/', 'dosafl:st-john-the-evangelist-catholic-church', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"4050 NW US Highway 27A"'::jsonb), ('postalCode', '"32626"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(352) 493-9723"'::jsonb), ('email', '"stjohntheevangelistchiefland@gmail.com"'::jsonb), ('website', '"http://www.stjohntheevangelistchiefland.com"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxkbs0zwyhsv0811h7vsu' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-joseph-church-jacksonville = https://dosafl.com/parish/st-joseph-catholic-church/ (name+town+website+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"11757 Old St. Augustine Road","postalCode":"32258","diocese":"Diocese of St. Augustine","phone":"(904) 268-5422/Office & Cody Enrichment Center","email":"stjosephsoffice@gmail.com","website":"http://www.stjosephsjax.org/","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '11757 augustine old rd st 32258 fl',
    "subtitle" = 'Parish · Jacksonville, FL, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwp7rr4bf1birm6ja9c7cxe'
  AND content."slug" = 'saint-joseph-church-jacksonville'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '11757 Old Saint Augustine Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32258'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/st-joseph-catholic-church/', 'dosafl:st-joseph-catholic-church', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"11757 Old St. Augustine Road"'::jsonb), ('postalCode', '"32258"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(904) 268-5422/Office & Cody Enrichment Center"'::jsonb), ('email', '"stjosephsoffice@gmail.com"'::jsonb), ('website', '"http://www.stjosephsjax.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwp7rr4bf1birm6ja9c7cxe' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-luke-s-catholic-church = https://dosafl.com/parish/st-luke-catholic-church/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"1606 Blanding Blvd.","postalCode":"32068","diocese":"Diocese of St. Augustine","phone":"(904) 282-0439","email":"office@stlukesparish.org","website":"http://www.stlukesparish.org","city":"Middleburg","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '1606 blanding blvd 32068 florida',
    "subtitle" = 'Parish · Middleburg, Florida, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwnp93z5cdfirm6cknblnss'
  AND content."slug" = 'saint-luke-s-catholic-church'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Blanding Boulevard'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32065'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/st-luke-catholic-church/', 'dosafl:st-luke-catholic-church', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"1606 Blanding Blvd."'::jsonb), ('postalCode', '"32068"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(904) 282-0439"'::jsonb), ('email', '"office@stlukesparish.org"'::jsonb), ('website', '"http://www.stlukesparish.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwnp93z5cdfirm6cknblnss' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-matthew-s-church-jacksonville = https://dosafl.com/parish/st-matthew-catholic-church/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"1773 Blanding Blvd.","postalCode":"32210","diocese":"Diocese of St. Augustine","phone":"(904) 388-8698","email":"stmatthews@stmatthewsjax.com","website":"http://www.stmatthewsjax.com","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '1773 blanding blvd 32210 florida',
    "subtitle" = 'Parish · Jacksonville, Florida, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxi8u0zobhsv0kjl8k03t'
  AND content."slug" = 'saint-matthew-s-church-jacksonville'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '1773 Blanding Boulevard'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32210'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/st-matthew-catholic-church/', 'dosafl:st-matthew-catholic-church', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"1773 Blanding Blvd."'::jsonb), ('postalCode', '"32210"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(904) 388-8698"'::jsonb), ('email', '"stmatthews@stmatthewsjax.com"'::jsonb), ('website', '"http://www.stmatthewsjax.com"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxi8u0zobhsv0kjl8k03t' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-patrick-catholic-church-jacksonville = https://dosafl.com/parish/st-patrick-catholic-church-2/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"601 Airport Center Drive E.","postalCode":"32218","diocese":"Diocese of St. Augustine","phone":"(904) 768-2593","website":"http://www.stpatrickjacksonville.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '601 airport center dr e 32218 florida',
    "subtitle" = 'Parish · Jacksonville, Florida, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmhp6e0glyirm6z37f098v'
  AND content."slug" = 'saint-patrick-catholic-church-jacksonville'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Blue Whale Way'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32218'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/st-patrick-catholic-church-2/', 'dosafl:st-patrick-catholic-church-2', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"601 Airport Center Drive E."'::jsonb), ('postalCode', '"32218"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(904) 768-2593"'::jsonb), ('website', '"http://www.stpatrickjacksonville.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmhp6e0glyirm6z37f098v' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-paul-s-catholic-church-jacksonville = https://dosafl.com/parish/st-paul-catholic-church/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"2609 Park Street","postalCode":"32204","diocese":"Diocese of St. Augustine","phone":"(904) 387-2554","email":"parishoffice@spsjax.org","website":"http://www.stpauls-jax.org","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '2609 park st 32204 florida',
    "subtitle" = 'Parish · Jacksonville, Florida, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwp046eakbpirm6at5ns2r9'
  AND content."slug" = 'saint-paul-s-catholic-church-jacksonville'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '2609 Park Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32204'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/st-paul-catholic-church/', 'dosafl:st-paul-catholic-church', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"2609 Park Street"'::jsonb), ('postalCode', '"32204"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(904) 387-2554"'::jsonb), ('email', '"parishoffice@spsjax.org"'::jsonb), ('website', '"http://www.stpauls-jax.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwp046eakbpirm6at5ns2r9' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-peter-s-mission-church-jacksonville = https://dosafl.com/parish/st-peter-mission/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"960 Girvin Road","postalCode":"32225","diocese":"Diocese of St. Augustine","phone":"(904) 249-2600","verifiedFields":["address","postalCode","diocese","phone"]}'::jsonb,
    "addressKey" = '960 girvin rd 32225 florida',
    "subtitle" = 'Parish · Jacksonville, Florida, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwowg7ja5jdirm6pcw6o2ld'
  AND content."slug" = 'saint-peter-s-mission-church-jacksonville'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '960 Girvin Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32225'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/st-peter-mission/', 'dosafl:st-peter-mission', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"960 Girvin Road"'::jsonb), ('postalCode', '"32225"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(904) 249-2600"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwowg7ja5jdirm6pcw6o2ld' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-philip-neri-catholic-church-hawthorne = https://dosafl.com/parish/st-philip-neri-mission/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"7919 U.S. Hwy 301 South","postalCode":"32640","diocese":"Diocese of St. Augustine","phone":"(352) 481-3353","website":"https://www.stwilliamkeystone.org/st-philip-neri","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '301 7919 hwy s s u 32640 florida',
    "subtitle" = 'Parish · Hawthorne, Florida, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxkce0zx1hsv0fwth84hg'
  AND content."slug" = 'saint-philip-neri-catholic-church-hawthorne'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Sid Martin Highway'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32640'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/st-philip-neri-mission/', 'dosafl:st-philip-neri-mission', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"7919 U.S. Hwy 301 South"'::jsonb), ('postalCode', '"32640"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(352) 481-3353"'::jsonb), ('website', '"https://www.stwilliamkeystone.org/st-philip-neri"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxkce0zx1hsv0fwth84hg' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-william-catholic-church-keystone-heights = https://dosafl.com/parish/st-william-catholic-church/ (name+town)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"275 Satsuma Street","postalCode":"32656","diocese":"Diocese of St. Augustine","phone":"(352) 473-4136","email":"officemanager@stwilliamkeystone.org","website":"http://www.stwilliamkeystone.org","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '275 satsuma st 32656 florida',
    "subtitle" = 'Parish · Keystone Heights, Florida, United States · Diocese of St. Augustine',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxjvs0zv6hsv0tr56jq35'
  AND content."slug" = 'saint-william-catholic-church-keystone-heights'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Southwest Peach Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '32656'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://dosafl.com/parish/st-william-catholic-church/', 'dosafl:st-william-catholic-church', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"275 Satsuma Street"'::jsonb), ('postalCode', '"32656"'::jsonb), ('diocese', '"Diocese of St. Augustine"'::jsonb), ('phone', '"(352) 473-4136"'::jsonb), ('email', '"officemanager@stwilliamkeystone.org"'::jsonb), ('website', '"http://www.stwilliamkeystone.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxjvs0zv6hsv0tr56jq35' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

INSERT INTO "ParishSource" ("id", "key", "countryCode", "jurisdiction", "kind", "listUrl", "termsUrl",
  "termsStatus", "robotsOk", "adapter", "lastRunAt", "recordCount", "matchedCount", "notes")
VALUES ('psrc_' || md5('us-diocese-st-augustine'), 'us-diocese-st-augustine', 'US', 'Diocese of St. Augustine',
  'diocese', 'https://dosafl.com/parishes/', 'https://dosafl.com/robots.txt', 'ok', true,
  'src/lib/parish-verification/dosafl.ts', TIMESTAMP '2026-11-29 12:00:00', 72, 33,
  'robots.txt allows all user agents but named AI crawlers; Content-Signal search=yes, ai-train=no, use=reference. Used to check listed facts only, by script, 1 request per 2 s.')
ON CONFLICT ("key") DO NOTHING;

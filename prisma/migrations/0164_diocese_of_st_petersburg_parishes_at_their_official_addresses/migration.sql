-- @idempotent-recoverable
--
-- The parishes of the Diocese of St. Petersburg (Tampa Bay) at the addresses, telephone
-- numbers and websites their diocese gives (owner item 10).
--
-- WHY: as for 0162 and 0163, the directory's streets and postal codes came from
-- OpenStreetMap and Nominatim and were often guesses. The Diocese of St. Petersburg's parish
-- list (https://www.dosp.org/parishes/, read 2026-11-28 by scripts/parishes/verify-diocese.ts
-- --source=us-diocese-st-petersburg; robots.txt disallows nothing) gives 93 parishes and
-- missions with address, telephone, website and the diocese's own coordinates.
--
-- Each row was matched by agreeing signals (src/lib/parish-verification/match.ts): the same
-- name and town, or website or telephone, and the directory's own point within 1.5 km of the
-- diocese's coordinates; all 47 here are within 1.2 km. Doubted rows are NOT here. The seven
-- Eastern Catholic parishes the diocese lists (Ukrainian, Ruthenian, Maronite, Syro-Malabar)
-- get no Latin diocese.
--
-- Each update stores the official values and the names of the confirmed fields
-- ("verifiedFields"); the internal "ParishFieldVerification" table records each field's page
-- and date; the diocese is registered in "ParishSource".
--
-- Deploy safety: one targeted update per row, matched by id and slug and only while it still
-- holds exactly the street and postal code read from production on 2026-11-28 and has no
-- "verifiedFields" yet. Safe to run again.
SET LOCAL lock_timeout = '5s';

-- all-saints-catholic-church-clearwater = https://www.dosp.org/parishes/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"2801 Curlew Road","postalCode":"33761","diocese":"Diocese of St. Petersburg","phone":"(727) 789-1025","website":"http://www.allsaintsclearwater.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '2801 curlew rd 33761 fl',
    "subtitle" = 'Parish · Clearwater, FL, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwp2osuaujsirm622aylmjb'
  AND content."slug" = 'all-saints-catholic-church-clearwater'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '2801 Curlew Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33761'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:all-saints-clearwater', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"2801 Curlew Road"'::jsonb), ('postalCode', '"33761"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(727) 789-1025"'::jsonb), ('website', '"http://www.allsaintsclearwater.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwp2osuaujsirm622aylmjb' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- blessed-sacrament-church-seminole = https://www.dosp.org/parishes/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"11565 66th Ave N.","postalCode":"33772","diocese":"Diocese of St. Petersburg","phone":"(727) 391-4661","website":"https://www.bscchurch.com/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '11565 66th ave n 33772 fl',
    "subtitle" = 'Parish · Seminole, FL, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmhd6k0fabirm6wug470m6'
  AND content."slug" = 'blessed-sacrament-church-seminole'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '66th Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33772'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:blessed-sacrament-seminole', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"11565 66th Ave N."'::jsonb), ('postalCode', '"33772"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(727) 391-4661"'::jsonb), ('website', '"https://www.bscchurch.com/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmhd6k0fabirm6wug470m6' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- cathedral-of-saint-jude-the-apostle-saint-petersburg = https://www.dosp.org/parishes/ (name+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"5815 5th Ave North","postalCode":"33710","diocese":"Diocese of St. Petersburg","phone":"(727) 347-9702","website":"https://stjudesp.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '5815 5th ave n 33710 fl',
    "subtitle" = 'Cathedral · Saint Petersburg, FL, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwng7wb4cbuirm64asnhvfy'
  AND content."slug" = 'cathedral-of-saint-jude-the-apostle-saint-petersburg'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '5815 5th Avenue North'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33710'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:cathedral-of-st-jude-the-apostle-st-petersburg', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"5815 5th Ave North"'::jsonb), ('postalCode', '"33710"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(727) 347-9702"'::jsonb), ('website', '"https://stjudesp.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwng7wb4cbuirm64asnhvfy' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- catholic-student-center-at-usf-tampa = https://www.dosp.org/parishes/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"13005 North 50th Street","postalCode":"33617","diocese":"Diocese of St. Petersburg","phone":"(813) 988-3727","website":"http://www.catholicusf.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '13005 50th n st 33617 florida',
    "subtitle" = 'Parish · Tampa, Florida, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwobc997s4pirm6kqomduac'
  AND content."slug" = 'catholic-student-center-at-usf-tampa'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'North 50th Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33620'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:catholic-student-center-at-usf-tampa', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"13005 North 50th Street"'::jsonb), ('postalCode', '"33617"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(813) 988-3727"'::jsonb), ('website', '"http://www.catholicusf.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwobc997s4pirm6kqomduac' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- corpus-christi-catholic-church-temple-terrace = https://www.dosp.org/parishes/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"9715 N. 56th Street","postalCode":"33617","diocese":"Diocese of St. Petersburg","phone":"(813) 988-1593","website":"http://www.spiritualhome.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '56th 9715 n st 33617 florida',
    "subtitle" = 'Parish · Temple Terrace, Florida, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwp776ybcpxirm6g4ppjlux'
  AND content."slug" = 'corpus-christi-catholic-church-temple-terrace'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'North 56th Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33617'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:corpus-christi-temple-terrace', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"9715 N. 56th Street"'::jsonb), ('postalCode', '"33617"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(813) 988-1593"'::jsonb), ('website', '"http://www.spiritualhome.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwp776ybcpxirm6g4ppjlux' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- epiphany-of-our-lord-ukrainian-catholic-church-saint-petersburg = https://www.dosp.org/parishes/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"434 - 90th Avenue North","postalCode":"33702","phone":"(727) 576-1001","website":"http://epiphanyukrch.com/","verifiedFields":["address","postalCode","phone","website"]}'::jsonb,
    "addressKey" = '434 90th ave n 33702 fl',
    "subtitle" = 'Parish · Saint Petersburg, FL, United States',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlt3uu0jv1hsv0llr6u4f8'
  AND content."slug" = 'epiphany-of-our-lord-ukrainian-catholic-church-saint-petersburg'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '477 90th Avenue North'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33702'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:epiphany-of-our-lord-ukrainian-st-petersburg', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"434 - 90th Avenue North"'::jsonb), ('postalCode', '"33702"'::jsonb), ('phone', '"(727) 576-1001"'::jsonb), ('website', '"http://epiphanyukrch.com/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlt3uu0jv1hsv0llr6u4f8' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- espiritu-santo-catholic-church-safety-harbor = https://www.dosp.org/parishes/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"2405 Philippe Pkwy","postalCode":"34695","diocese":"Diocese of St. Petersburg","phone":"(727) 726-8477","website":"http://www.espiritusanto.cc","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '2405 philippe pkwy 34695 fl',
    "subtitle" = 'Parish · Safety Harbor, FL, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwp2nvgaufxirm6yqqm59ho'
  AND content."slug" = 'espiritu-santo-catholic-church-safety-harbor'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '2405 Phillippe Parkway'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34695'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:espiritu-santo-safety-harbor', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"2405 Philippe Pkwy"'::jsonb), ('postalCode', '"34695"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(727) 726-8477"'::jsonb), ('website', '"http://www.espiritusanto.cc"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwp2nvgaufxirm6yqqm59ho' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- holy-cross-catholic-church-33709 = https://www.dosp.org/parishes/ (name+website+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"7851 54th Avenue North","postalCode":"33709","diocese":"Diocese of St. Petersburg","phone":"(727) 546-3315","website":"http://www.holycrossrcc.com/","city":"St. Petersburg","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '54th 7851 ave n 33709 florida',
    "subtitle" = 'Parish · St. Petersburg, Florida, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwppyfmdfszirm6kbbj2gwm'
  AND content."slug" = 'holy-cross-catholic-church-33709'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'North 79th Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33709'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:holy-cross-st-petersburg', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"7851 54th Avenue North"'::jsonb), ('postalCode', '"33709"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(727) 546-3315"'::jsonb), ('website', '"http://www.holycrossrcc.com/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwppyfmdfszirm6kbbj2gwm' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- holy-family-catholic-church-saint-petersburg = https://www.dosp.org/parishes/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"200 78th Ave N.E.","postalCode":"33702","diocese":"Diocese of St. Petersburg","phone":"(727) 526-5783","website":"http://www.HFCSP.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '200 78th ave e n 33702 florida',
    "subtitle" = 'Parish · Saint Petersburg, Florida, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwoxnxcaafhirm683cppy95'
  AND content."slug" = 'holy-family-catholic-church-saint-petersburg'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '78th Avenue North'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33702'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:holy-family-catholic-church-st-petersburg', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"200 78th Ave N.E."'::jsonb), ('postalCode', '"33702"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(727) 526-5783"'::jsonb), ('website', '"http://www.HFCSP.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwoxnxcaafhirm683cppy95' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- holy-martyrs-of-vietnam-parish-saint-petersburg = https://www.dosp.org/parishes/ (name+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"4000 43rd Street N","postalCode":"33714","diocese":"Diocese of St. Petersburg","phone":"(727) 397-7906","website":"http://cttdvnfl.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '4000 43rd n st 33714 fl',
    "subtitle" = 'Parish · Saint Petersburg, FL, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwp2q6gaupgirm6srphqxl5'
  AND content."slug" = 'holy-martyrs-of-vietnam-parish-saint-petersburg'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '4000 Northwest 43rd Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33714'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:holy-martyrs-of-vietnam-parish-st-petersburg', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"4000 43rd Street N"'::jsonb), ('postalCode', '"33714"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(727) 397-7906"'::jsonb), ('website', '"http://cttdvnfl.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwp2q6gaupgirm6srphqxl5' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- incarnation-catholic-church-tampa = https://www.dosp.org/parishes/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"8220 W Hillsborough Ave","postalCode":"33615","diocese":"Diocese of St. Petersburg","phone":"(813) 885-7861","website":"http://icctampa.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '8220 ave hillsborough w 33615 fl',
    "subtitle" = 'Parish · Tampa, FL, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmsaf81nd4irm6mzlct73u'
  AND content."slug" = 'incarnation-catholic-church-tampa'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '5124 Gateway Drive'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33615'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:incarnation-tampa', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"8220 W Hillsborough Ave"'::jsonb), ('postalCode', '"33615"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(813) 885-7861"'::jsonb), ('website', '"http://icctampa.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmsaf81nd4irm6mzlct73u' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- light-of-christ-catholic-church-clearwater = https://www.dosp.org/parishes/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"2176 Marilyn Street","postalCode":"33765","diocese":"Diocese of St. Petersburg","phone":"(727) 441-4545","website":"http://www.locchurch.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '2176 marilyn st 33765 florida',
    "subtitle" = 'Parish · Clearwater, Florida, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwnvuno62k4irm6o67m2r7s'
  AND content."slug" = 'light-of-christ-catholic-church-clearwater'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Marilyn Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33765'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:light-of-christ-clearwater', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"2176 Marilyn Street"'::jsonb), ('postalCode', '"33765"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(727) 441-4545"'::jsonb), ('website', '"http://www.locchurch.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwnvuno62k4irm6o67m2r7s' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- nativity-catholic-church-brandon = https://www.dosp.org/parishes/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"705 E. Brandon Blvd","postalCode":"33511","diocese":"Diocese of St. Petersburg","phone":"(813) 681-4608","website":"http://www.nativitycatholicchurch.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '705 blvd brandon e 33511 fl',
    "subtitle" = 'Parish · Brandon, FL, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmhoa80gieirm6sx5xim16'
  AND content."slug" = 'nativity-catholic-church-brandon'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '705 East Brandon Boulevard'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33511'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:nativity-brandon', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"705 E. Brandon Blvd"'::jsonb), ('postalCode', '"33511"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(813) 681-4608"'::jsonb), ('website', '"http://www.nativitycatholicchurch.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmhoa80gieirm6sx5xim16' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- our-lady-of-fatima-catholic-church-inverness = https://www.dosp.org/parishes/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"550 U.S. Hwy 41 S.","postalCode":"34450","diocese":"Diocese of St. Petersburg","phone":"(352) 726-1670","website":"https://ourladyoffatimainv.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '41 550 hwy s s u 34450 florida',
    "subtitle" = 'Parish · Inverness, Florida, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwo212g6r75irm6yo2rors2'
  AND content."slug" = 'our-lady-of-fatima-catholic-church-inverness'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '550 US 41'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34450'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:our-lady-of-fatima-inverness', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"550 U.S. Hwy 41 S."'::jsonb), ('postalCode', '"34450"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(352) 726-1670"'::jsonb), ('website', '"https://ourladyoffatimainv.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwo212g6r75irm6yo2rors2' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- our-lady-of-grace-catholic-church-beverly-hills = https://www.dosp.org/parishes/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"6 Roosevelt Blvd","postalCode":"34465","diocese":"Diocese of St. Petersburg","phone":"(352) 746-2144","website":"http://ourladyofgracefl.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '6 blvd roosevelt 34465 florida',
    "subtitle" = 'Parish · Beverly Hills, Florida, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxk2w0zvrhsv0jy25bj59'
  AND content."slug" = 'our-lady-of-grace-catholic-church-beverly-hills'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Roosevelt Boulevard'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34465'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:our-lady-of-grace-beverly-hills', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"6 Roosevelt Blvd"'::jsonb), ('postalCode', '"34465"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(352) 746-2144"'::jsonb), ('website', '"http://ourladyofgracefl.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxk2w0zvrhsv0jy25bj59' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- our-lady-of-lourdes-catholic-church-dunedin = https://www.dosp.org/parishes/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"750 San Salvador Drive","postalCode":"34698","diocese":"Diocese of St. Petersburg","phone":"(727) 733-3606","website":"http://www.ourladydunedin.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '750 dr salvador san 34698 fl',
    "subtitle" = 'Parish · Dunedin, FL, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwp2o8hauhiirm6i371u817'
  AND content."slug" = 'our-lady-of-lourdes-catholic-church-dunedin'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '750 San Salvador Drive'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34698'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:our-lady-of-lourdes-dunedin', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"750 San Salvador Drive"'::jsonb), ('postalCode', '"34698"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(727) 733-3606"'::jsonb), ('website', '"http://www.ourladydunedin.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwp2o8hauhiirm6i371u817' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- our-lady-of-the-rosary-land-o-lakes = https://www.dosp.org/parishes/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"2348 Collier Parkway","postalCode":"34639","diocese":"Diocese of St. Petersburg","phone":"(813) 949-4565","website":"http://ladyrosary.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '2348 collier pkwy 34639 florida',
    "subtitle" = 'Parish · Land O'' Lakes, Florida, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpc9zjbwr9irm64wtvfz83'
  AND content."slug" = 'our-lady-of-the-rosary-land-o-lakes'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '2348 Collier Parkway'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34639'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:our-lady-of-the-rosary-land-o-lakes', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"2348 Collier Parkway"'::jsonb), ('postalCode', '"34639"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(813) 949-4565"'::jsonb), ('website', '"http://ladyrosary.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpc9zjbwr9irm64wtvfz83' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- our-lady-queen-of-peace-church-new-port-richey = https://www.dosp.org/parishes/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"5340 High Street","postalCode":"34652","diocese":"Diocese of St. Petersburg","phone":"(727) 849-7521","website":"http://www.ladyqueenofpeace.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '5340 high st 34652 florida',
    "subtitle" = 'Parish · New Port Richey, Florida, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpnmiod69yirm6dk6258aw'
  AND content."slug" = 'our-lady-queen-of-peace-church-new-port-richey'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'High Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34652'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:our-lady-queen-of-peace-new-port-richey', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"5340 High Street"'::jsonb), ('postalCode', '"34652"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(727) 849-7521"'::jsonb), ('website', '"http://www.ladyqueenofpeace.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpnmiod69yirm6dk6258aw' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- resurrection-catholic-church-riverview = https://www.dosp.org/parishes/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"6819 Krycul Ave","postalCode":"33578","diocese":"Diocese of St. Petersburg","phone":"(813) 677-2175","website":"http://www.resurrectioncatholicriverview.com/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '6819 ave krycul 33578 fl',
    "subtitle" = 'Parish · Riverview, FL, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwomcyk90d8irm6op85i53h'
  AND content."slug" = 'resurrection-catholic-church-riverview'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '6819 Krycul Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33578'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:resurrection-riverview', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"6819 Krycul Ave"'::jsonb), ('postalCode', '"33578"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(813) 677-2175"'::jsonb), ('website', '"http://www.resurrectioncatholicriverview.com/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwomcyk90d8irm6op85i53h' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- sacred-heart-catholic-church-dade-city = https://www.dosp.org/parishes/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"32145 St. Joe Road","postalCode":"33525","diocese":"Diocese of St. Petersburg","phone":"(352) 588-3641","website":"http://www.sacredheartdadecity.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '32145 joe rd st 33525 fl',
    "subtitle" = 'Parish · Dade City, FL, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwod5fg7zblirm6gskfxv9w'
  AND content."slug" = 'sacred-heart-catholic-church-dade-city'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '32145 Saint Joe Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33525'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:sacred-heart-dade-city', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"32145 St. Joe Road"'::jsonb), ('postalCode', '"33525"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(352) 588-3641"'::jsonb), ('website', '"http://www.sacredheartdadecity.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwod5fg7zblirm6gskfxv9w' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- sacred-heart-catholic-church-pinellas-park = https://www.dosp.org/parishes/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"4661 82nd Ave. N","postalCode":"33781","diocese":"Diocese of St. Petersburg","phone":"(727) 541-4447","website":"https://www.sacredheartpinellaspark.com","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '4661 82nd ave n 33781 florida',
    "subtitle" = 'Parish · Pinellas Park, Florida, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwngg0a4d6nirm6ea63h3wv'
  AND content."slug" = 'sacred-heart-catholic-church-pinellas-park'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '82nd Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33781'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:sacred-heart-pinellas-park', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"4661 82nd Ave. N"'::jsonb), ('postalCode', '"33781"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(727) 541-4447"'::jsonb), ('website', '"https://www.sacredheartpinellaspark.com"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwngg0a4d6nirm6ea63h3wv' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- sacred-heart-catholic-church-tampa = https://www.dosp.org/parishes/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"509 N. Florida Ave","postalCode":"33602","diocese":"Diocese of St. Petersburg","phone":"(813) 229-1595","website":"http://www.sacredheartfla.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '509 ave florida n 33602 fl',
    "subtitle" = 'Parish · Tampa, FL, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmldqp0vg1irm6epy0cmu7'
  AND content."slug" = 'sacred-heart-catholic-church-tampa'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'North Florida Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33602'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:sacred-heart-tampa', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"509 N. Florida Ave"'::jsonb), ('postalCode', '"33602"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(813) 229-1595"'::jsonb), ('website', '"http://www.sacredheartfla.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmldqp0vg1irm6epy0cmu7' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-anne-catholic-church-ruskin = https://www.dosp.org/parishes/ (name+town+website+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"106 11th Ave N.E.","postalCode":"33570","diocese":"Diocese of St. Petersburg","phone":"(813) 645-1714","website":"http://www.saintanneruskin.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '106 11th ave e n 33570 fl',
    "subtitle" = 'Parish · Ruskin, FL, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmkim60rysirm6zbrm9phn'
  AND content."slug" = 'saint-anne-catholic-church-ruskin'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '106 11th Avenue Northeast'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33570'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:st-anne-ruskin', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"106 11th Ave N.E."'::jsonb), ('postalCode', '"33570"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(813) 645-1714"'::jsonb), ('website', '"http://www.saintanneruskin.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmkim60rysirm6zbrm9phn' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-benedict-catholic-church-homosassa-springs = https://www.dosp.org/parishes/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"455 S. Suncoast Blvd","postalCode":"34429","diocese":"Diocese of St. Petersburg","phone":"(352) 795-4479","website":"http://www.stbenedictcrystalriver.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '455 blvd s suncoast 34429 florida',
    "subtitle" = 'Parish · Homosassa Springs, Florida, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmeht103rjirm663q69wgo'
  AND content."slug" = 'saint-benedict-catholic-church-homosassa-springs'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Suncoast Boulevard'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34429'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:st-benedict-crystal-river', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"455 S. Suncoast Blvd"'::jsonb), ('postalCode', '"34429"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(352) 795-4479"'::jsonb), ('website', '"http://www.stbenedictcrystalriver.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmeht103rjirm663q69wgo' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-catherine-of-siena-church-largo = https://www.dosp.org/parishes/ (name+website+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"1955 S. Belcher Road","postalCode":"33764","diocese":"Diocese of St. Petersburg","phone":"(727) 531-7721","website":"http://www.scosparish.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '1955 belcher rd s 33764 florida',
    "subtitle" = 'Parish · Largo, Florida, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwp2obcauhqirm68047kxet'
  AND content."slug" = 'saint-catherine-of-siena-church-largo'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'South Belcher Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33771'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:st-catherine-of-siena-clearwater', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"1955 S. Belcher Road"'::jsonb), ('postalCode', '"33764"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(727) 531-7721"'::jsonb), ('website', '"http://www.scosparish.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwp2obcauhqirm68047kxet' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-cecelia-catholic-church-clearwater = https://www.dosp.org/parishes/ (name+town+website+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"820 Jasmine Way","postalCode":"33756","diocese":"Diocese of St. Petersburg","phone":"(727) 447-3494","website":"http://www.stceceliachurch.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '820 jasmine way 33756 fl',
    "subtitle" = 'Parish · Clearwater, FL, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpm5izd0d2irm65p6r657r'
  AND content."slug" = 'saint-cecelia-catholic-church-clearwater'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '820 Jasmine Way'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33756'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:st-cecelia-clearwater', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"820 Jasmine Way"'::jsonb), ('postalCode', '"33756"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(727) 447-3494"'::jsonb), ('website', '"http://www.stceceliachurch.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpm5izd0d2irm65p6r657r' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- st-clement-roman-catholic-church-plant-city = https://www.dosp.org/parishes/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"1104 N. Alexander Street","postalCode":"33563","diocese":"Diocese of St. Petersburg","phone":"(813) 752-8251","website":"http://stclementpc.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '1104 alexander n st 33563 fl',
    "subtitle" = 'Parish · Plant City, FL, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmu4sq1uw4irm6q1mawnph'
  AND content."slug" = 'st-clement-roman-catholic-church-plant-city'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '1104 North Alexander Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33565'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:st-clement-plant-city', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"1104 N. Alexander Street"'::jsonb), ('postalCode', '"33563"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(813) 752-8251"'::jsonb), ('website', '"http://stclementpc.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmu4sq1uw4irm6q1mawnph' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-elizabeth-ann-seton-catholic-church-citrus-springs = https://www.dosp.org/parishes/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"1460 W. St. Elizabeth Place","postalCode":"34434","diocese":"Diocese of St. Petersburg","phone":"(352) 489-4889","website":"http://www.stelizabethcs.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '1460 elizabeth pl st w 34434 florida',
    "subtitle" = 'Parish · Citrus Springs, Florida, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxk0u0zvmhsv0zu7b2316'
  AND content."slug" = 'saint-elizabeth-ann-seton-catholic-church-citrus-springs'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'West Country Club Boulevard'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34434'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:st-elizabeth-ann-seton-citrus-springs', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"1460 W. St. Elizabeth Place"'::jsonb), ('postalCode', '"34434"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(352) 489-4889"'::jsonb), ('website', '"http://www.stelizabethcs.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxk0u0zvmhsv0zu7b2316' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- st-ignatius-of-antioch-roman-catholic-church-tarpon-springs = https://www.dosp.org/parishes/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"715 E. Orange Street","postalCode":"34689","diocese":"Diocese of St. Petersburg","phone":"(727) 937-4050","website":"http://saintignatius.net","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '715 e orange st 34689 fl',
    "subtitle" = 'Parish · Tarpon Springs, FL, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmu0lx1ueiirm6vgiuej55'
  AND content."slug" = 'st-ignatius-of-antioch-roman-catholic-church-tarpon-springs'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '715 East Orange Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34689'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:st-ignatius-of-antioch-tarpon-springs', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"715 E. Orange Street"'::jsonb), ('postalCode', '"34689"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(727) 937-4050"'::jsonb), ('website', '"http://saintignatius.net"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmu0lx1ueiirm6vgiuej55' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-james-the-apostle-catholic-church-jasmine-estates = https://www.dosp.org/parishes/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"8400 Monarch Drive","postalCode":"34668","diocese":"Diocese of St. Petersburg","phone":"(727) 869-3130","website":"http://www.stjamesportrichey.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '8400 dr monarch 34668 florida',
    "subtitle" = 'Parish · Jasmine Estates, Florida, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpq2ywdgbkirm6sk8sk781'
  AND content."slug" = 'saint-james-the-apostle-catholic-church-jasmine-estates'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Monarch Drive'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34668'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:st-james-the-apostle-port-richey', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"8400 Monarch Drive"'::jsonb), ('postalCode', '"34668"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(727) 869-3130"'::jsonb), ('website', '"http://www.stjamesportrichey.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpq2ywdgbkirm6sk8sk781' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- st-joan-of-arc-catholic-church-spring-hill = https://www.dosp.org/parishes/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"13485 Spring Hill Drive","postalCode":"34609","diocese":"Diocese of St. Petersburg","phone":"(352) 688-0663","website":"http://www.stjoanofarcfl.com/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '13485 dr hill spring 34609 fl',
    "subtitle" = 'Parish · Spring Hill, FL, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlouc204bthsv050lxbnat'
  AND content."slug" = 'st-joan-of-arc-catholic-church-spring-hill'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '13485 Drayton Drive'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34609'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:st-joan-of-arc-spring-hill', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"13485 Spring Hill Drive"'::jsonb), ('postalCode', '"34609"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(352) 688-0663"'::jsonb), ('website', '"http://www.stjoanofarcfl.com/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlouc204bthsv050lxbnat' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-joseph-vietnamese-catholic-church-tampa = https://www.dosp.org/parishes/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"5601 Hanley Road","postalCode":"33634","diocese":"Diocese of St. Petersburg","phone":"(813) 397-2019","website":"http://gxthanhgiusetampa.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '5601 hanley rd 33634 fl',
    "subtitle" = 'Parish · Tampa, FL, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwp2n44audoirm64l061lfk'
  AND content."slug" = 'saint-joseph-vietnamese-catholic-church-tampa'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '5601 Hanley Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33634'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:st-joseph-vietnamese-parish-tampa', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"5601 Hanley Road"'::jsonb), ('postalCode', '"33634"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(813) 397-2019"'::jsonb), ('website', '"http://gxthanhgiusetampa.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwp2n44audoirm64l061lfk' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-mark-the-evangelist-catholic-church-pebble-creek = https://www.dosp.org/parishes/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"9724 Cross Creek Blvd","postalCode":"33647","diocese":"Diocese of St. Petersburg","phone":"(813) 907-7746","website":"http://www.stmarktampa.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '9724 blvd creek cross 33647 florida',
    "subtitle" = 'Parish · Pebble Creek, Florida, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwloohn03p2hsv0ui7f2qha'
  AND content."slug" = 'saint-mark-the-evangelist-catholic-church-pebble-creek'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Pebble Glen Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33647'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:st-mark-the-evangelist-tampa', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"9724 Cross Creek Blvd"'::jsonb), ('postalCode', '"33647"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(813) 907-7746"'::jsonb), ('website', '"http://www.stmarktampa.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwloohn03p2hsv0ui7f2qha' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- st-matthew-catholic-church-largo = https://www.dosp.org/parishes/ (name+town+website+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"9111 90th Ave N.","postalCode":"33777","diocese":"Diocese of St. Petersburg","phone":"(727) 393-1288","website":"http://www.stmat.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '90th 9111 ave n 33777 fl',
    "subtitle" = 'Parish · Largo, FL, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwp2n5zaudvirm6zdgtq59f'
  AND content."slug" = 'st-matthew-catholic-church-largo'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '9111 90th Avenue North'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33782'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:st-matthew-largo', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"9111 90th Ave N."'::jsonb), ('postalCode', '"33777"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(727) 393-1288"'::jsonb), ('website', '"http://www.stmat.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwp2n5zaudvirm6zdgtq59f' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-michael-the-archangel-catholic-church-bayonet-point = https://www.dosp.org/parishes/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"8014 State Road 52","postalCode":"34667","diocese":"Diocese of St. Petersburg","phone":"(727) 868-5276","website":"http://www.saintmichaelchurch.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '52 8014 rd state 34667 florida',
    "subtitle" = 'Parish · Bayonet Point, Florida, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpvj06e1t3irm68fp8cghz'
  AND content."slug" = 'saint-michael-the-archangel-catholic-church-bayonet-point'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Eugene Drive'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34668'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:st-michael-the-archangel-hudson', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"8014 State Road 52"'::jsonb), ('postalCode', '"34667"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(727) 868-5276"'::jsonb), ('website', '"http://www.saintmichaelchurch.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpvj06e1t3irm68fp8cghz' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-patrick-catholic-church-largo = https://www.dosp.org/parishes/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"1507 Trotter Road","postalCode":"33770","diocese":"Diocese of St. Petersburg","phone":"(727) 584-2318","website":"https://www.stpatricklargo.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '1507 rd trotter 33770 fl',
    "subtitle" = 'Parish · Largo, FL, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwp2o8dauhbirm6kwvj5tfx'
  AND content."slug" = 'saint-patrick-catholic-church-largo'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '1507 Trotter Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33770'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:st-patrick-largo', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"1507 Trotter Road"'::jsonb), ('postalCode', '"33770"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(727) 584-2318"'::jsonb), ('website', '"https://www.stpatricklargo.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwp2o8dauhbirm6kwvj5tfx' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-patrick-catholic-church-tampa = https://www.dosp.org/parishes/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"4520 S. Manhattan Ave","postalCode":"33611","diocese":"Diocese of St. Petersburg","phone":"(813) 839-5337","website":"http://www.stpatricktampa.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '4520 ave manhattan s 33611 florida',
    "subtitle" = 'Parish · Tampa, Florida, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwp2ntvaufsirm66q7wck23'
  AND content."slug" = 'saint-patrick-catholic-church-tampa'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Saint Patricks Catholic Church'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33611'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:st-patrick-tampa', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"4520 S. Manhattan Ave"'::jsonb), ('postalCode', '"33611"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(813) 839-5337"'::jsonb), ('website', '"http://www.stpatricktampa.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwp2ntvaufsirm66q7wck23' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- st-paul-s-catholic-church-saint-petersburg = https://www.dosp.org/parishes/ (name+website+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"1800 12th Street N.","postalCode":"33704","diocese":"Diocese of St. Petersburg","phone":"(727) 822-3481","website":"http://www.stpaulstpete.com","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '12th 1800 n st 33704 florida',
    "subtitle" = 'Parish · Saint Petersburg, Florida, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwoxnreaaenirm615mnjj3e'
  AND content."slug" = 'st-paul-s-catholic-church-saint-petersburg'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '12th Street North'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33704'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:st-paul-st-petersburg', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"1800 12th Street N."'::jsonb), ('postalCode', '"33704"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(727) 822-3481"'::jsonb), ('website', '"http://www.stpaulstpete.com"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwoxnreaaenirm615mnjj3e' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-paul-s-catholic-church-carrollwood = https://www.dosp.org/parishes/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"12708 N. Dale Mabry Hwy","postalCode":"33618","diocese":"Diocese of St. Petersburg","phone":"(813) 961-3023","website":"http://www.stpaulchurch.com/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '12708 dale hwy mabry n 33618 florida',
    "subtitle" = 'Parish · Carrollwood, Florida, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpisr9cmyyirm6vm20fhn1'
  AND content."slug" = 'saint-paul-s-catholic-church-carrollwood'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Clendenning Drive'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33618'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:st-paul-tampa', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"12708 N. Dale Mabry Hwy"'::jsonb), ('postalCode', '"33618"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(813) 961-3023"'::jsonb), ('website', '"http://www.stpaulchurch.com/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpisr9cmyyirm6vm20fhn1' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-peter-claver-catholic-church-tampa = https://www.dosp.org/parishes/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"1203 N. Nebraska Ave","postalCode":"33602","diocese":"Diocese of St. Petersburg","phone":"(813) 223-7098","website":"https://spclavertampa.wixsite.com/spcchurch","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '1203 ave n nebraska 33602 florida',
    "subtitle" = 'Parish · Tampa, Florida, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwp2puiaunzirm6zxm0l6rs'
  AND content."slug" = 'saint-peter-claver-catholic-church-tampa'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'East Maryland Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33605'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:st-peter-claver-tampa', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"1203 N. Nebraska Ave"'::jsonb), ('postalCode', '"33602"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(813) 223-7098"'::jsonb), ('website', '"https://spclavertampa.wixsite.com/spcchurch"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwp2puiaunzirm6zxm0l6rs' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-peter-the-apostle-catholic-church-odessa = https://www.dosp.org/parishes/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"12747 Interlaken Dr.","postalCode":"34655","diocese":"Diocese of St. Petersburg","phone":"727-264-8968","website":"https://sptatrinity.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '12747 dr interlaken 34655 florida',
    "subtitle" = 'Parish · Odessa, Florida, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwptuwjdvcdirm613gbtd3j'
  AND content."slug" = 'saint-peter-the-apostle-catholic-church-odessa'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Interlaken Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34656'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:st-peter-the-apostle-trinity', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"12747 Interlaken Dr."'::jsonb), ('postalCode', '"34655"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"727-264-8968"'::jsonb), ('website', '"https://sptatrinity.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwptuwjdvcdirm613gbtd3j' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-raphael-catholic-church-saint-petersburg = https://www.dosp.org/parishes/ (name+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"1376 Snell Isle Blvd N.E.","postalCode":"33704","diocese":"Diocese of St. Petersburg","phone":"(727) 821-7989","website":"http://www.st-raphaels.com/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '1376 blvd e isle n snell 33704 fl',
    "subtitle" = 'Parish · Saint Petersburg, FL, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlt3vp0jvehsv078gpe4so'
  AND content."slug" = 'saint-raphael-catholic-church-saint-petersburg'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '1376 Snell Isle Boulevard NE'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33704'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:st-raphael-st-petersburg', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"1376 Snell Isle Blvd N.E."'::jsonb), ('postalCode', '"33704"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(727) 821-7989"'::jsonb), ('website', '"http://www.st-raphaels.com/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlt3vp0jvehsv078gpe4so' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-scholastica-roman-catholic-church-lecanto = https://www.dosp.org/parishes/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"4301 W. Homosassa Trail","postalCode":"34461","diocese":"Diocese of St. Petersburg","phone":"(352) 746-9422","website":"http://www.stscholastica.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '4301 homosassa trail w 34461 florida',
    "subtitle" = 'Parish · Lecanto, Florida, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxkds0zx4hsv07e8h9h20'
  AND content."slug" = 'saint-scholastica-roman-catholic-church-lecanto'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'West Homosassa Trail'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34461'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:st-scholastica-lecanto', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"4301 W. Homosassa Trail"'::jsonb), ('postalCode', '"34461"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(352) 746-9422"'::jsonb), ('website', '"http://www.stscholastica.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxkds0zx4hsv07e8h9h20' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-stephen-catholic-church-riverview = https://www.dosp.org/parishes/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"10118 Saint Stephen Circle","postalCode":"33569","diocese":"Diocese of St. Petersburg","phone":"(813) 689-4900","website":"http://www.ststephencatholic.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '10118 circle st stephen 33569 fl',
    "subtitle" = 'Parish · Riverview, FL, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpfchec944irm69dm7oxyu'
  AND content."slug" = 'saint-stephen-catholic-church-riverview'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '10118 Saint Stephen Circle'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33569'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:st-stephen-riverview', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"10118 Saint Stephen Circle"'::jsonb), ('postalCode', '"33569"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(813) 689-4900"'::jsonb), ('website', '"http://www.ststephencatholic.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpfchec944irm69dm7oxyu' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-thomas-aquinas-catholic-church-seven-springs = https://www.dosp.org/parishes/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"8320 Old County Road 54","postalCode":"34653","diocese":"Diocese of St. Petersburg","phone":"(727) 372-8600","website":"http://www.stanpr.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '54 8320 county old rd 34653 florida',
    "subtitle" = 'Parish · Seven Springs, Florida, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpvaope0wwirm6yx0z6lk2'
  AND content."slug" = 'saint-thomas-aquinas-catholic-church-seven-springs'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Tinker Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34655'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:st-thomas-aquinas-new-port-richey', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"8320 Old County Road 54"'::jsonb), ('postalCode', '"34653"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(727) 372-8600"'::jsonb), ('website', '"http://www.stanpr.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpvaope0wwirm6yx0z6lk2' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-thomas-the-apostle-catholic-church-homosassa = https://www.dosp.org/parishes/ (name+town+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"7040 S. Suncoast Blvd","postalCode":"34446","diocese":"Diocese of St. Petersburg","phone":"(352) 628-7000","website":"http://www.MyStThomas.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '7040 blvd s suncoast 34446 fl',
    "subtitle" = 'Parish · Homosassa, FL, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwp62jlb843irm64l5egduo'
  AND content."slug" = 'saint-thomas-the-apostle-catholic-church-homosassa'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '7040 Suncoast Boulevard'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34446'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:st-thomas-the-apostle-homosassa', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"7040 S. Suncoast Blvd"'::jsonb), ('postalCode', '"34446"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(352) 628-7000"'::jsonb), ('website', '"http://www.MyStThomas.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwp62jlb843irm64l5egduo' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-timothy-catholic-church-keystone = https://www.dosp.org/parishes/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"17512 Lakeshore Road","postalCode":"33558","diocese":"Diocese of St. Petersburg","phone":"(813) 968-1077","website":"http://www.sainttims.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '17512 lakeshore rd 33558 florida',
    "subtitle" = 'Parish · Keystone, Florida, United States · Diocese of St. Petersburg',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpxlllea1hirm666eugedq'
  AND content."slug" = 'saint-timothy-catholic-church-keystone'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Lakeside Drive'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33558'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dosp.org/parishes/', 'us-diocese-st-petersburg:st-timothy-lutz', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"17512 Lakeshore Road"'::jsonb), ('postalCode', '"33558"'::jsonb), ('diocese', '"Diocese of St. Petersburg"'::jsonb), ('phone', '"(813) 968-1077"'::jsonb), ('website', '"http://www.sainttims.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpxlllea1hirm666eugedq' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

INSERT INTO "ParishSource" ("id", "key", "countryCode", "jurisdiction", "kind", "listUrl", "termsUrl",
  "termsStatus", "robotsOk", "adapter", "lastRunAt", "recordCount", "matchedCount", "notes")
VALUES ('psrc_' || md5('us-diocese-st-petersburg'), 'us-diocese-st-petersburg', 'US', 'Diocese of St. Petersburg',
  'diocese', 'https://www.dosp.org/parishes/', 'https://www.dosp.org/robots.txt', 'ok', true,
  'src/lib/parish-verification/dpi-gis.ts', TIMESTAMP '2026-11-29 12:00:00', 93, 47,
  'robots.txt disallows nothing (read 2026-11-28). The public parish list page is read once, by script, to check listed facts.')
ON CONFLICT ("key") DO NOTHING;

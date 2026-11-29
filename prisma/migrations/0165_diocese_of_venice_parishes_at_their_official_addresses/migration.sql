-- @idempotent-recoverable
--
-- The parishes of the Diocese of Venice (south-west Florida) at the addresses, telephone
-- numbers and websites their diocese gives (owner item 10).
--
-- WHY: as for 0162-0164, the directory's streets and postal codes came from OpenStreetMap and
-- Nominatim and were often guesses. The Diocese of Venice's parish finder
-- (https://www.dioceseofvenice.org/find-a-parish/, read 2026-11-28 by
-- scripts/parishes/verify-diocese.ts --source=us-diocese-venice; robots.txt disallows only a
-- forms upload folder) gives 73 parishes and missions with address, telephone and website.
--
-- Each row was matched by agreeing signals (src/lib/parish-verification/match.ts): the same
-- name and town, or website or telephone, and the directory's own point within 1.5 km of the
-- official address (US Census Geocoder); all 19 here are within 117 m. Doubted rows are NOT
-- here (two same-named entries at one address, a mission and its parish, are left alone).
--
-- Each update stores the official values and the names of the confirmed fields
-- ("verifiedFields"); the internal "ParishFieldVerification" table records each field's page
-- and date; the diocese is registered in "ParishSource".
--
-- Deploy safety: one targeted update per row, matched by id and slug and only while it still
-- holds exactly the street and postal code read from production on 2026-11-28 and has no
-- "verifiedFields" yet. Safe to run again.
SET LOCAL lock_timeout = '5s';

-- ave-maria-catholic-church-ave-maria = https://www.dioceseofvenice.org/find-a-parish/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"5088 Ave Maria Blvd.","postalCode":"34142","diocese":"Diocese of Venice","phone":"(239) 261-5555","website":"https://www.avemariaparish.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '5088 ave blvd maria 34142 fl',
    "subtitle" = 'Parish · Ave Maria, FL, United States · Diocese of Venice',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwoop8k99y7irm6k0zmzqbz'
  AND content."slug" = 'ave-maria-catholic-church-ave-maria'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '5068 Annunciation Circle'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34142'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofvenice.org/find-a-parish/', 'us-diocese-venice:ave-maria-parish-ave-maria', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"5088 Ave Maria Blvd."'::jsonb), ('postalCode', '"34142"'::jsonb), ('diocese', '"Diocese of Venice"'::jsonb), ('phone', '"(239) 261-5555"'::jsonb), ('website', '"https://www.avemariaparish.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwoop8k99y7irm6k0zmzqbz' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- epiphany-cathedral-venice = https://www.dioceseofvenice.org/find-a-parish/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"350 Tampa Ave W.","postalCode":"34285","diocese":"Diocese of Venice","phone":"(941) 484-3505","website":"https://epiphanycathedral.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '350 ave tampa w 34285 fl',
    "subtitle" = 'Cathedral · Venice, FL, United States · Diocese of Venice',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwp4m2ub29cirm68kqt9rk7'
  AND content."slug" = 'epiphany-cathedral-venice'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '350 Tampa Avenue West'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34285'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofvenice.org/find-a-parish/', 'us-diocese-venice:epiphany-cathedral-parish-venice', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"350 Tampa Ave W."'::jsonb), ('postalCode', '"34285"'::jsonb), ('diocese', '"Diocese of Venice"'::jsonb), ('phone', '"(941) 484-3505"'::jsonb), ('website', '"https://epiphanycathedral.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwp4m2ub29cirm68kqt9rk7' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- holy-family-catholic-church-everglades-city = https://www.dioceseofvenice.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"200 Datura Ave.","postalCode":"34139","diocese":"Diocese of Venice","phone":"(239) 394-5181","website":"http://www.sanmarcochurch.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '200 ave datura 34139 florida',
    "subtitle" = 'Parish · Everglades City, Florida, United States · Diocese of Venice',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwly7k612h0hsv0z2b12op1'
  AND content."slug" = 'holy-family-catholic-church-everglades-city'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Buckner Avenue North'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34139'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofvenice.org/find-a-parish/', 'us-diocese-venice:holy-family-mission-everglades-city', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"200 Datura Ave."'::jsonb), ('postalCode', '"34139"'::jsonb), ('diocese', '"Diocese of Venice"'::jsonb), ('phone', '"(239) 394-5181"'::jsonb), ('website', '"http://www.sanmarcochurch.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwly7k612h0hsv0z2b12op1' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- incarnation-southgate = https://www.dioceseofvenice.org/find-a-parish/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"2901 Bee Ridge Road","postalCode":"34239","diocese":"Diocese of Venice","phone":"(941) 921-6631","website":"http://www.incarnationchurch.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '2901 bee rd ridge 34239 florida',
    "subtitle" = 'Parish · Southgate, Florida, United States · Diocese of Venice',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwoznh3aig6irm6b7wf5rkc'
  AND content."slug" = 'incarnation-southgate'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Jennings Drive'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34239'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofvenice.org/find-a-parish/', 'us-diocese-venice:incarnation-parish-sarasota', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"2901 Bee Ridge Road"'::jsonb), ('postalCode', '"34239"'::jsonb), ('diocese', '"Diocese of Venice"'::jsonb), ('phone', '"(941) 921-6631"'::jsonb), ('website', '"http://www.incarnationchurch.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwoznh3aig6irm6b7wf5rkc' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- our-lady-of-grace-catholic-church-avon-park = https://www.dioceseofvenice.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"595 E. Main Street","postalCode":"33825","diocese":"Diocese of Venice","phone":"(863) 453-4757","website":"http://ologap.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '595 e main st 33825 fl',
    "subtitle" = 'Parish · Avon Park, FL, United States · Diocese of Venice',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxkfk0zxahsv08izn8byb'
  AND content."slug" = 'our-lady-of-grace-catholic-church-avon-park'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '595 East Main Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33825'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofvenice.org/find-a-parish/', 'us-diocese-venice:our-lady-of-grace-parish-avon-park', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"595 E. Main Street"'::jsonb), ('postalCode', '"33825"'::jsonb), ('diocese', '"Diocese of Venice"'::jsonb), ('phone', '"(863) 453-4757"'::jsonb), ('website', '"http://ologap.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxkfk0zxahsv08izn8byb' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- our-lady-of-guadalupe-catholic-church-immokalee = https://www.dioceseofvenice.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"207 S. 9th Street","postalCode":"34142","diocese":"Diocese of Venice","phone":"(239) 657-2666","website":"https://discovermass.com/church/our-lady-of-guadalupe-immokalee-fl/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '207 9th s st 34142 florida',
    "subtitle" = 'Parish · Immokalee, Florida, United States · Diocese of Venice',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxkkr0zxrhsv01tk07eh0'
  AND content."slug" = 'our-lady-of-guadalupe-catholic-church-immokalee'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'South 9th Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34142'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofvenice.org/find-a-parish/', 'us-diocese-venice:our-lady-of-guadalupe-parish-immokalee', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"207 S. 9th Street"'::jsonb), ('postalCode', '"34142"'::jsonb), ('diocese', '"Diocese of Venice"'::jsonb), ('phone', '"(239) 657-2666"'::jsonb), ('website', '"https://discovermass.com/church/our-lady-of-guadalupe-immokalee-fl/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxkkr0zxrhsv01tk07eh0' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- our-lady-queen-of-martyrs-church-34243 = https://www.dioceseofvenice.org/find-a-parish/ (name+website+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"6600 Pennsylvania Ave","postalCode":"34243","diocese":"Diocese of Venice","phone":"(941) 755-1826","website":"http://olqm.net/","city":"Sarasota","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '6600 ave pennsylvania 34243 florida',
    "subtitle" = 'Parish · Sarasota, Florida, United States · Diocese of Venice',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwn92l73jenirm6rjbv8a1b'
  AND content."slug" = 'our-lady-queen-of-martyrs-church-34243'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '833 Magellan Dr'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34243'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofvenice.org/find-a-parish/', 'us-diocese-venice:our-lady-queen-of-martyrs-parish-sarasota', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"6600 Pennsylvania Ave"'::jsonb), ('postalCode', '"34243"'::jsonb), ('diocese', '"Diocese of Venice"'::jsonb), ('phone', '"(941) 755-1826"'::jsonb), ('website', '"http://olqm.net/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwn92l73jenirm6rjbv8a1b' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- san-marco-catholic-church-marco-island = https://www.dioceseofvenice.org/find-a-parish/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"851 San Marco Road","postalCode":"34145","diocese":"Diocese of Venice","phone":"(239) 394-5181","website":"http://sanmarcochurch.org","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '851 marco rd san 34145 fl',
    "subtitle" = 'Parish · Marco Island, FL, United States · Diocese of Venice',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwp2n3saudeirm69nrtmlki'
  AND content."slug" = 'san-marco-catholic-church-marco-island'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '851 San Marco Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34145'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofvenice.org/find-a-parish/', 'us-diocese-venice:san-marco-parish-marco-island', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"851 San Marco Road"'::jsonb), ('postalCode', '"34145"'::jsonb), ('diocese', '"Diocese of Venice"'::jsonb), ('phone', '"(239) 394-5181"'::jsonb), ('website', '"http://sanmarcochurch.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwp2n3saudeirm69nrtmlki' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-agnes-catholic-church-34119 = https://www.dioceseofvenice.org/find-a-parish/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"7775 Vanderbilt Beach Road","postalCode":"34120","diocese":"Diocese of Venice","phone":"(239) 592-1949","website":"http://www.stagnesnaples.org","city":"Naples","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '7775 beach rd vanderbilt 34120 florida',
    "subtitle" = 'Parish · Naples, Florida, United States · Diocese of Venice',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwo670l77phirm64ihgjpad'
  AND content."slug" = 'saint-agnes-catholic-church-34119'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Vanderbilt Beach Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34119'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofvenice.org/find-a-parish/', 'us-diocese-venice:st-agnes-parish-naples', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"7775 Vanderbilt Beach Road"'::jsonb), ('postalCode', '"34120"'::jsonb), ('diocese', '"Diocese of Venice"'::jsonb), ('phone', '"(239) 592-1949"'::jsonb), ('website', '"http://www.stagnesnaples.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwo670l77phirm64ihgjpad' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-ann-catholic-church-naples = https://www.dioceseofvenice.org/find-a-parish/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"985 3rd St. S","postalCode":"34102","diocese":"Diocese of Venice","phone":"(239) 262-4256","website":"http://www.naplesstann.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '3rd 985 s st 34102 fl',
    "subtitle" = 'Parish · Naples, FL, United States · Diocese of Venice',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwozn63aiewirm6jzm5qx04'
  AND content."slug" = 'saint-ann-catholic-church-naples'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '987 3rd Street South'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34102'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofvenice.org/find-a-parish/', 'us-diocese-venice:st-ann-parish-naples', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"985 3rd St. S"'::jsonb), ('postalCode', '"34102"'::jsonb), ('diocese', '"Diocese of Venice"'::jsonb), ('phone', '"(239) 262-4256"'::jsonb), ('website', '"http://www.naplesstann.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwozn63aiewirm6jzm5qx04' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-columbkille-catholic-church-iona = https://www.dioceseofvenice.org/find-a-parish/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"12171 Iona Road","postalCode":"33908","diocese":"Diocese of Venice","phone":"(239) 489-3973","website":"https://www.stcolumbkille.com/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '12171 iona rd 33908 florida',
    "subtitle" = 'Parish · Iona, Florida, United States · Diocese of Venice',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxkkr0zxshsv0e0maybpc'
  AND content."slug" = 'saint-columbkille-catholic-church-iona'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Red Poinciana Drive'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33908'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofvenice.org/find-a-parish/', 'us-diocese-venice:st-columbkille-parish-fort-myers', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"12171 Iona Road"'::jsonb), ('postalCode', '"33908"'::jsonb), ('diocese', '"Diocese of Venice"'::jsonb), ('phone', '"(239) 489-3973"'::jsonb), ('website', '"https://www.stcolumbkille.com/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxkkr0zxshsv0e0maybpc' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-elizabeth-seton-catholic-church-golden-gate = https://www.dioceseofvenice.org/find-a-parish/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"5225 Golden Gate Parkway","postalCode":"34116","diocese":"Diocese of Venice","phone":"(239) 455-3900","website":"http://www.stelizabethseton.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '5225 gate golden pkwy 34116 florida',
    "subtitle" = 'Parish · Golden Gate, Florida, United States · Diocese of Venice',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpweiee5a3irm6xkzwlnkc'
  AND content."slug" = 'saint-elizabeth-seton-catholic-church-golden-gate'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '53rd Terrace Southwest'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34116'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofvenice.org/find-a-parish/', 'us-diocese-venice:st-elizabeth-seton-parish-naples', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"5225 Golden Gate Parkway"'::jsonb), ('postalCode', '"34116"'::jsonb), ('diocese', '"Diocese of Venice"'::jsonb), ('phone', '"(239) 455-3900"'::jsonb), ('website', '"http://www.stelizabethseton.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpweiee5a3irm6xkzwlnkc' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-francis-xavier-catholic-church-fort-myers = https://www.dioceseofvenice.org/find-a-parish/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"2157 Cleveland Ave","postalCode":"33901","diocese":"Diocese of Venice","phone":"(239) 334-2161","website":"http://www.stfrancisfm.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '2157 ave cleveland 33901 florida',
    "subtitle" = 'Parish · Fort Myers, Florida, United States · Diocese of Venice',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxkjp0zxmhsv0rnsijs0t'
  AND content."slug" = 'saint-francis-xavier-catholic-church-fort-myers'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Heitman Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33901'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofvenice.org/find-a-parish/', 'us-diocese-venice:st-francis-xavier-parish-fort-myers', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"2157 Cleveland Ave"'::jsonb), ('postalCode', '"33901"'::jsonb), ('diocese', '"Diocese of Venice"'::jsonb), ('phone', '"(239) 334-2161"'::jsonb), ('website', '"http://www.stfrancisfm.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxkjp0zxmhsv0rnsijs0t' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-john-xxiii-catholic-church-fort-myers = https://www.dioceseofvenice.org/find-a-parish/ (name+town+website+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"13060 Palomino Lane","postalCode":"33912","diocese":"Diocese of Venice","phone":"(239) 561-2245","website":"https://johnxxiii.net/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '13060 ln palomino 33912 fl',
    "subtitle" = 'Parish · Fort Myers, FL, United States · Diocese of Venice',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwplpg0cyoairm63kkyfies'
  AND content."slug" = 'saint-john-xxiii-catholic-church-fort-myers'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Palomino Lane'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33912'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofvenice.org/find-a-parish/', 'us-diocese-venice:st-john-xxiii-parish-fort-myers', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"13060 Palomino Lane"'::jsonb), ('postalCode', '"33912"'::jsonb), ('diocese', '"Diocese of Venice"'::jsonb), ('phone', '"(239) 561-2245"'::jsonb), ('website', '"https://johnxxiii.net/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwplpg0cyoairm63kkyfies' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-martha-s-catholic-church-sarasota = https://www.dioceseofvenice.org/find-a-parish/ (name+town+website+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"200 N. Orange Ave","postalCode":"34236","diocese":"Diocese of Venice","phone":"(941) 366-4210","website":"http://www.stmartha.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '200 ave n orange 34236 florida',
    "subtitle" = 'Parish · Sarasota, Florida, United States · Diocese of Venice',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwplqgscysairm67qiib2z6'
  AND content."slug" = 'saint-martha-s-catholic-church-sarasota'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Fruitville Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34321'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofvenice.org/find-a-parish/', 'us-diocese-venice:st-martha-parish-sarasota', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"200 N. Orange Ave"'::jsonb), ('postalCode', '"34236"'::jsonb), ('diocese', '"Diocese of Venice"'::jsonb), ('phone', '"(941) 366-4210"'::jsonb), ('website', '"http://www.stmartha.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwplqgscysairm67qiib2z6' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-maximilian-kolbe-catholic-church-murdock = https://www.dioceseofvenice.org/find-a-parish/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"1441 Spear Street","postalCode":"33948","diocese":"Diocese of Venice","phone":"(941) 743-6877","website":"http://stmaxcatholic.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '1441 spear st 33948 florida',
    "subtitle" = 'Parish · Murdock, Florida, United States · Diocese of Venice',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpbioobtpyirm639ldbua3'
  AND content."slug" = 'saint-maximilian-kolbe-catholic-church-murdock'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Castlerock Lane'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '33948'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofvenice.org/find-a-parish/', 'us-diocese-venice:st-maximilian-kolbe-parish-port-charlotte', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"1441 Spear Street"'::jsonb), ('postalCode', '"33948"'::jsonb), ('diocese', '"Diocese of Venice"'::jsonb), ('phone', '"(941) 743-6877"'::jsonb), ('website', '"http://stmaxcatholic.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpbioobtpyirm639ldbua3' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-peter-the-apostle-catholic-church-east-naples = https://www.dioceseofvenice.org/find-a-parish/ (name+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"5130 Rattlesnake Hammock Road","postalCode":"34113","diocese":"Diocese of Venice","phone":"(239) 774-3337","website":"https://www.stpeternaples.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '5130 hammock rattlesnake rd 34113 florida',
    "subtitle" = 'Parish · East Naples, Florida, United States · Diocese of Venice',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwp2oqaaujkirm67j5solo5'
  AND content."slug" = 'saint-peter-the-apostle-catholic-church-east-naples'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Rattlesnake Hammock Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34113'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofvenice.org/find-a-parish/', 'us-diocese-venice:st-peter-the-apostle-parish-naples', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"5130 Rattlesnake Hammock Road"'::jsonb), ('postalCode', '"34113"'::jsonb), ('diocese', '"Diocese of Venice"'::jsonb), ('phone', '"(239) 774-3337"'::jsonb), ('website', '"https://www.stpeternaples.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwp2oqaaujkirm67j5solo5' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-thomas-more-catholic-church-gulf-gate-estates = https://www.dioceseofvenice.org/find-a-parish/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"2506 Gulf Gate Drive","postalCode":"34231","diocese":"Diocese of Venice","phone":"(941) 923-1691","website":"https://www.stthomasmoresrq.org/","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '2506 dr gate gulf 34231 florida',
    "subtitle" = 'Parish · Gulf Gate Estates, Florida, United States · Diocese of Venice',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlxja50zsmhsv0qdrtpcey'
  AND content."slug" = 'saint-thomas-more-catholic-church-gulf-gate-estates'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Gulf Gate Drive'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34231'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofvenice.org/find-a-parish/', 'us-diocese-venice:st-thomas-more-parish-sarasota', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"2506 Gulf Gate Drive"'::jsonb), ('postalCode', '"34231"'::jsonb), ('diocese', '"Diocese of Venice"'::jsonb), ('phone', '"(941) 923-1691"'::jsonb), ('website', '"https://www.stthomasmoresrq.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlxja50zsmhsv0qdrtpcey' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-william-catholic-church = https://www.dioceseofvenice.org/find-a-parish/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"601 Seagate Dr.","postalCode":"34108","diocese":"Diocese of Venice","phone":"(239) 261-4883","website":"https://www.saintwilliam.org/","city":"Naples","verifiedFields":["address","postalCode","diocese","phone","website"]}'::jsonb,
    "addressKey" = '601 dr seagate 34108 florida',
    "subtitle" = 'Parish · Naples, Florida, United States · Diocese of Venice',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmhwkd0hgdirm6fdxal0li'
  AND content."slug" = 'saint-william-catholic-church'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM 'Seagate Drive'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '34103'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.dioceseofvenice.org/find-a-parish/', 'us-diocese-venice:st-william-parish-naples', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"601 Seagate Dr."'::jsonb), ('postalCode', '"34108"'::jsonb), ('diocese', '"Diocese of Venice"'::jsonb), ('phone', '"(239) 261-4883"'::jsonb), ('website', '"https://www.saintwilliam.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmhwkd0hgdirm6fdxal0li' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

INSERT INTO "ParishSource" ("id", "key", "countryCode", "jurisdiction", "kind", "listUrl", "termsUrl",
  "termsStatus", "robotsOk", "adapter", "lastRunAt", "recordCount", "matchedCount", "notes")
VALUES ('psrc_' || md5('us-diocese-venice'), 'us-diocese-venice', 'US', 'Diocese of Venice',
  'diocese', 'https://www.dioceseofvenice.org/find-a-parish/', 'https://www.dioceseofvenice.org/robots.txt', 'ok', true,
  'src/lib/parish-verification/dpi-gis.ts', TIMESTAMP '2026-11-29 12:00:00', 73, 19,
  'robots.txt disallows only /wp-content/uploads/wpforms/ (read 2026-11-28). The public parish finder page is read once, by script, to check listed facts.')
ON CONFLICT ("key") DO NOTHING;

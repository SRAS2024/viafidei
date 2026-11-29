-- @idempotent-recoverable
--
-- The parishes of the Archdiocese of Hartford (Connecticut) at the addresses, telephone
-- numbers and websites their archdiocese gives (owner item 10).
--
-- WHY: as for 0162-0167, the directory's streets and postal codes came from OpenStreetMap and
-- Nominatim and were often guesses. The Archdiocese of Hartford's parish finder
-- (https://www.archdioceseofhartford.org/parishes/, read 2026-11-28 by
-- scripts/parishes/verify-diocese.ts --source=us-archdiocese-hartford; robots.txt disallows
-- only /wp-admin/) lists its parishes with address, telephone, website and coordinates.
--
-- Each row was matched by agreeing signals (src/lib/parish-verification/match.ts): the same
-- name and town, or website or telephone, and the directory's own point within 1.5 km of the
-- archdiocese's coordinates; all 21 here are within 60 m. Most of our rows are churches whose
-- parishes were merged under new names, so they do not match by name and stay unconfirmed.
--
-- Each update stores the official values and the names of the confirmed fields
-- ("verifiedFields"); the internal "ParishFieldVerification" table records each field's page
-- and date; the archdiocese is registered in "ParishSource".
--
-- Deploy safety: one targeted update per row, matched by id and slug and only while it still
-- holds exactly the street and postal code read from production on 2026-11-28 and has no
-- "verifiedFields" yet. Safe to run again.
SET LOCAL lock_timeout = '5s';

-- cathedral-of-saint-joseph-hartford = https://www.archdioceseofhartford.org/parishes/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"140 Farmington Ave","postalCode":"06105","diocese":"Archdiocese of Hartford","phone":"(860) 249-8431","email":"cathedralofstjoseph@aohct.org","website":"http://hartfordcathedral.org/","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '140 ave farmington 06105 ct',
    "subtitle" = 'Cathedral · Hartford, CT, United States · Archdiocese of Hartford',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpspnwdqy3irm6724ob0vi'
  AND content."slug" = 'cathedral-of-saint-joseph-hartford'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '140 Farmington Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '06105-3708'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.archdioceseofhartford.org/parishes/', 'us-archdiocese-hartford:15', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"140 Farmington Ave"'::jsonb), ('postalCode', '"06105"'::jsonb), ('diocese', '"Archdiocese of Hartford"'::jsonb), ('phone', '"(860) 249-8431"'::jsonb), ('email', '"cathedralofstjoseph@aohct.org"'::jsonb), ('website', '"http://hartfordcathedral.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpspnwdqy3irm6724ob0vi' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- holy-trinity-roman-catholic-church-hartford = https://www.archdioceseofhartford.org/parishes/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"53 Capitol Ave.","postalCode":"06106","diocese":"Archdiocese of Hartford","phone":"(860) 246-4162","email":"holytrinity@aohct.org","website":"http://www.holytrinityhartford.org/","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '53 ave capitol 06106 ct',
    "subtitle" = 'Parish · Hartford, CT, United States · Archdiocese of Hartford',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwn92zb3jgbirm6xmep2wtf'
  AND content."slug" = 'holy-trinity-roman-catholic-church-hartford'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '41 Capitol Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '06106'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.archdioceseofhartford.org/parishes/', 'us-archdiocese-hartford:21', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"53 Capitol Ave."'::jsonb), ('postalCode', '"06106"'::jsonb), ('diocese', '"Archdiocese of Hartford"'::jsonb), ('phone', '"(860) 246-4162"'::jsonb), ('email', '"holytrinity@aohct.org"'::jsonb), ('website', '"http://www.holytrinityhartford.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwn92zb3jgbirm6xmep2wtf' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- our-lady-of-fatima-roman-catholic-church-waterbury = https://www.archdioceseofhartford.org/parishes/ (name+town+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"2071 Baldwin St.","postalCode":"06706","diocese":"Archdiocese of Hartford","phone":"(203) 753-1424","email":"ourladyoffatimawaterbury@aohct.org","website":"http://waterburycc.wordpress.com/parishes/waterbury/our-lady-of-fatima/","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '2071 baldwin st 06706 ct',
    "subtitle" = 'Parish · Waterbury, CT, United States · Archdiocese of Hartford',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpvue8e329irm652nbrwwm'
  AND content."slug" = 'our-lady-of-fatima-roman-catholic-church-waterbury'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '2071 Baldwin Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '06706'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.archdioceseofhartford.org/parishes/', 'us-archdiocese-hartford:106', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"2071 Baldwin St."'::jsonb), ('postalCode', '"06706"'::jsonb), ('diocese', '"Archdiocese of Hartford"'::jsonb), ('phone', '"(203) 753-1424"'::jsonb), ('email', '"ourladyoffatimawaterbury@aohct.org"'::jsonb), ('website', '"http://waterburycc.wordpress.com/parishes/waterbury/our-lady-of-fatima/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpvue8e329irm652nbrwwm' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- our-lady-of-mercy-roman-catholic-church-plainville = https://www.archdioceseofhartford.org/parishes/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"94 Broad St.","postalCode":"06062","diocese":"Archdiocese of Hartford","phone":"(860) 747-6825","email":"ourladyofmercy@aohct.org","website":"http://olmct.org/","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '94 broad st 06062 ct',
    "subtitle" = 'Parish · Plainville, CT, United States · Archdiocese of Hartford',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpw5dve4afirm68h7druo9'
  AND content."slug" = 'our-lady-of-mercy-roman-catholic-church-plainville'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '94;96 Broad Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '06062'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.archdioceseofhartford.org/parishes/', 'us-archdiocese-hartford:43', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"94 Broad St."'::jsonb), ('postalCode', '"06062"'::jsonb), ('diocese', '"Archdiocese of Hartford"'::jsonb), ('phone', '"(860) 747-6825"'::jsonb), ('email', '"ourladyofmercy@aohct.org"'::jsonb), ('website', '"http://olmct.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpw5dve4afirm68h7druo9' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- our-lady-of-sorrows-church-hartford = https://www.archdioceseofhartford.org/parishes/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"79 New Park Ave","postalCode":"06106","diocese":"Archdiocese of Hartford","phone":"(860) 233-4424","email":"ourladyofsorrows@aohct.org","website":"http://www.olsparishchurch.org/","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '79 ave new park 06106 ct',
    "subtitle" = 'Parish · Hartford, CT, United States · Archdiocese of Hartford',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpuld3dy5nirm6unq7s58x'
  AND content."slug" = 'our-lady-of-sorrows-church-hartford'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '79 New Park Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '06106'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.archdioceseofhartford.org/parishes/', 'us-archdiocese-hartford:17', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"79 New Park Ave"'::jsonb), ('postalCode', '"06106"'::jsonb), ('diocese', '"Archdiocese of Hartford"'::jsonb), ('phone', '"(860) 233-4424"'::jsonb), ('email', '"ourladyofsorrows@aohct.org"'::jsonb), ('website', '"http://www.olsparishchurch.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpuld3dy5nirm6unq7s58x' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-cyril-and-saint-methodius-church-hartford = https://www.archdioceseofhartford.org/parishes/ (name+town+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"55 Charter Oak Ave.","postalCode":"06106","diocese":"Archdiocese of Hartford","phone":"(860) 522-9157","email":"sscyrilandmethodius@aohct.org","website":"http://www.sscyrilmethodiushartford.org/en/","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '55 ave charter oak 06106 ct',
    "subtitle" = 'Parish · Hartford, CT, United States · Archdiocese of Hartford',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpspctdqwtirm6o766ex7z'
  AND content."slug" = 'saint-cyril-and-saint-methodius-church-hartford'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '63 Popieluszko Court'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '06106'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.archdioceseofhartford.org/parishes/', 'us-archdiocese-hartford:22', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"55 Charter Oak Ave."'::jsonb), ('postalCode', '"06106"'::jsonb), ('diocese', '"Archdiocese of Hartford"'::jsonb), ('phone', '"(860) 522-9157"'::jsonb), ('email', '"sscyrilandmethodius@aohct.org"'::jsonb), ('website', '"http://www.sscyrilmethodiushartford.org/en/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpspctdqwtirm6o766ex7z' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-anthony-roman-catholic-church-prospect = https://www.archdioceseofhartford.org/parishes/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"4 Union City Rd.","postalCode":"06712","diocese":"Archdiocese of Hartford","phone":"(203) 758-4056","email":"stanthonyprospect@aohct.org","website":"http://stanthonyprospect.org/","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '4 city rd union 06712 ct',
    "subtitle" = 'Parish · Prospect, CT, United States · Archdiocese of Hartford',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpstwxdrdvirm64vpkzugf'
  AND content."slug" = 'saint-anthony-roman-catholic-church-prospect'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '4 Union City Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '06712'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.archdioceseofhartford.org/parishes/', 'us-archdiocese-hartford:107', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"4 Union City Rd."'::jsonb), ('postalCode', '"06712"'::jsonb), ('diocese', '"Archdiocese of Hartford"'::jsonb), ('phone', '"(203) 758-4056"'::jsonb), ('email', '"stanthonyprospect@aohct.org"'::jsonb), ('website', '"http://stanthonyprospect.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpstwxdrdvirm64vpkzugf' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-augustine-church-hartford = https://www.archdioceseofhartford.org/parishes/ (name+town+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"10 Campfield Ave","postalCode":"06114","diocese":"Archdiocese of Hartford","phone":"(860) 522-7128","email":"staugustine@aohct.org","website":"http://www.staugustinehtfd.org/","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '10 ave campfield 06114 ct',
    "subtitle" = 'Parish · Hartford, CT, United States · Archdiocese of Hartford',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpqplgdiwoirm6lfv1w1qg'
  AND content."slug" = 'saint-augustine-church-hartford'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '8 Campfield Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '06114'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.archdioceseofhartford.org/parishes/', 'us-archdiocese-hartford:24', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"10 Campfield Ave"'::jsonb), ('postalCode', '"06114"'::jsonb), ('diocese', '"Archdiocese of Hartford"'::jsonb), ('phone', '"(860) 522-7128"'::jsonb), ('email', '"staugustine@aohct.org"'::jsonb), ('website', '"http://www.staugustinehtfd.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpqplgdiwoirm6lfv1w1qg' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-dunstan-roman-catholic-church-glastonbury = https://www.archdioceseofhartford.org/parishes/ (name+town+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"1345 Manchester Road","postalCode":"06033","diocese":"Archdiocese of Hartford","phone":"860.633.3317","email":"stdunstan@aohct.org","website":"http://www.stdunstanparish.org","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '1345 manchester rd 06033 ct',
    "subtitle" = 'Parish · Glastonbury, CT, United States · Archdiocese of Hartford',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpw2xxe40birm6uy4uppys'
  AND content."slug" = 'saint-dunstan-roman-catholic-church-glastonbury'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '1345 Manchester Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '06033'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.archdioceseofhartford.org/parishes/', 'us-archdiocese-hartford:75', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"1345 Manchester Road"'::jsonb), ('postalCode', '"06033"'::jsonb), ('diocese', '"Archdiocese of Hartford"'::jsonb), ('phone', '"860.633.3317"'::jsonb), ('email', '"stdunstan@aohct.org"'::jsonb), ('website', '"http://www.stdunstanparish.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpw2xxe40birm6uy4uppys' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-francis-of-assisi-roman-catholic-church-naugatuck = https://www.archdioceseofhartford.org/parishes/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"318 Church St.","postalCode":"06770","diocese":"Archdiocese of Hartford","phone":"(203) 729-4543","email":"stfrancisofassisinaugatuck@aohct.org","website":"http://www.stfrancisnaugatuck.org/","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '318 church st 06770 ct',
    "subtitle" = 'Parish · Naugatuck, CT, United States · Archdiocese of Hartford',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpfh3wc9lfirm6378gsbyj'
  AND content."slug" = 'saint-francis-of-assisi-roman-catholic-church-naugatuck'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '294 Church Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '06770'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.archdioceseofhartford.org/parishes/', 'us-archdiocese-hartford:111', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"318 Church St."'::jsonb), ('postalCode', '"06770"'::jsonb), ('diocese', '"Archdiocese of Hartford"'::jsonb), ('phone', '"(203) 729-4543"'::jsonb), ('email', '"stfrancisofassisinaugatuck@aohct.org"'::jsonb), ('website', '"http://www.stfrancisnaugatuck.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpfh3wc9lfirm6378gsbyj' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-george-catholic-church-guilford = https://www.archdioceseofhartford.org/parishes/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"33 Whitfield St.","postalCode":"06437","diocese":"Archdiocese of Hartford","phone":"(203) 453-2788","email":"stgeorge@aohct.org","website":"http://www.stgeorgeguilford.org/","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '33 st whitfield 06437 ct',
    "subtitle" = 'Parish · Guilford, CT, United States · Archdiocese of Hartford',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpcva6bz51irm63vav127f'
  AND content."slug" = 'saint-george-catholic-church-guilford'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '33 Whitfield Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '06437'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.archdioceseofhartford.org/parishes/', 'us-archdiocese-hartford:157', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"33 Whitfield St."'::jsonb), ('postalCode', '"06437"'::jsonb), ('diocese', '"Archdiocese of Hartford"'::jsonb), ('phone', '"(203) 453-2788"'::jsonb), ('email', '"stgeorge@aohct.org"'::jsonb), ('website', '"http://www.stgeorgeguilford.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpcva6bz51irm63vav127f' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-gregory-the-great-roman-catholic-church-bristol = https://www.archdioceseofhartford.org/parishes/ (name+town+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"235 Maltby St.","postalCode":"06010","diocese":"Archdiocese of Hartford","phone":"(860) 589-2295","email":"stgregorythegreat@aohct.org","website":"http://smsgparish.org/stgregory/","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '235 maltby st 06010 ct',
    "subtitle" = 'Parish · Bristol, CT, United States · Archdiocese of Hartford',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwprqn3dn3oirm6foc4oync'
  AND content."slug" = 'saint-gregory-the-great-roman-catholic-church-bristol'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '235 Maltby Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '06010'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.archdioceseofhartford.org/parishes/', 'us-archdiocese-hartford:30', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"235 Maltby St."'::jsonb), ('postalCode', '"06010"'::jsonb), ('diocese', '"Archdiocese of Hartford"'::jsonb), ('phone', '"(860) 589-2295"'::jsonb), ('email', '"stgregorythegreat@aohct.org"'::jsonb), ('website', '"http://smsgparish.org/stgregory/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwprqn3dn3oirm6foc4oync' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- st-mary-church-of-st-john-bosco-parish-branford = https://www.archdioceseofhartford.org/parishes/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"731 Main St.","postalCode":"06405","diocese":"Archdiocese of Hartford","phone":"(203) 488-1607","email":"stjohnbosco@aohct.org","website":"http://www.saintjohnboscobranford.org","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '731 main st 06405 ct',
    "subtitle" = 'Parish · Branford, CT, United States · Archdiocese of Hartford',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwlrzpd0fw0hsv0w97cmh5b'
  AND content."slug" = 'st-mary-church-of-st-john-bosco-parish-branford'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '731 Main Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '06405'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.archdioceseofhartford.org/parishes/', 'us-archdiocese-hartford:155', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"731 Main St."'::jsonb), ('postalCode', '"06405"'::jsonb), ('diocese', '"Archdiocese of Hartford"'::jsonb), ('phone', '"(203) 488-1607"'::jsonb), ('email', '"stjohnbosco@aohct.org"'::jsonb), ('website', '"http://www.saintjohnboscobranford.org"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwlrzpd0fw0hsv0w97cmh5b' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-john-fisher-marlborough = https://www.archdioceseofhartford.org/parishes/ (name+town+website+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"30 Jones Hollow Rd.","postalCode":"06447","diocese":"Archdiocese of Hartford","phone":"(860) 295-0001","email":"stjohnfisher@aohct.org","website":"http://stjfchurch.org/","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '30 hollow jones rd 06447 ct',
    "subtitle" = 'Parish · Marlborough, CT, United States · Archdiocese of Hartford',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpcvddbz5eirm6al1we254'
  AND content."slug" = 'saint-john-fisher-marlborough'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '30 Jones Hollow Road'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '06447'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.archdioceseofhartford.org/parishes/', 'us-archdiocese-hartford:95', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"30 Jones Hollow Rd."'::jsonb), ('postalCode', '"06447"'::jsonb), ('diocese', '"Archdiocese of Hartford"'::jsonb), ('phone', '"(860) 295-0001"'::jsonb), ('email', '"stjohnfisher@aohct.org"'::jsonb), ('website', '"http://stjfchurch.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpcvddbz5eirm6al1we254' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-justin-saint-michael-parish-hartford = https://www.archdioceseofhartford.org/parishes/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"230 Blue Hills Ave.","postalCode":"06112","diocese":"Archdiocese of Hartford","phone":"(860) 246-6897","email":"stjustinstmichael@aohct.org","website":"http://stjustinstmichael.org/","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '230 ave blue hills 06112 ct',
    "subtitle" = 'Parish · Hartford, CT, United States · Archdiocese of Hartford',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpqjqtdi8yirm6pn3s4117'
  AND content."slug" = 'saint-justin-saint-michael-parish-hartford'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '250 Blue Hills Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '06112'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.archdioceseofhartford.org/parishes/', 'us-archdiocese-hartford:9', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"230 Blue Hills Ave."'::jsonb), ('postalCode', '"06112"'::jsonb), ('diocese', '"Archdiocese of Hartford"'::jsonb), ('phone', '"(860) 246-6897"'::jsonb), ('email', '"stjustinstmichael@aohct.org"'::jsonb), ('website', '"http://stjustinstmichael.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpqjqtdi8yirm6pn3s4117' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-margaret-roman-catholic-church-madison = https://www.archdioceseofhartford.org/parishes/ (name+town+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"24 Academy St.","postalCode":"06443","diocese":"Archdiocese of Hartford","phone":"(203) 245-7301","email":"stmargaret@aohct.org","website":"http://stmargaretchurch.com/","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '24 academy st 06443 ct',
    "subtitle" = 'Parish · Madison, CT, United States · Archdiocese of Hartford',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwogk8u8czwirm68svdj3wk'
  AND content."slug" = 'saint-margaret-roman-catholic-church-madison'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '24 Academy Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '06443'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.archdioceseofhartford.org/parishes/', 'us-archdiocese-hartford:159', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"24 Academy St."'::jsonb), ('postalCode', '"06443"'::jsonb), ('diocese', '"Archdiocese of Hartford"'::jsonb), ('phone', '"(203) 245-7301"'::jsonb), ('email', '"stmargaret@aohct.org"'::jsonb), ('website', '"http://stmargaretchurch.com/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwogk8u8czwirm68svdj3wk' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-matthew-roman-catholic-church-bristol = https://www.archdioceseofhartford.org/parishes/ (name+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"120 Church Ave.","postalCode":"06011","diocese":"Archdiocese of Hartford","phone":"(860) 583-1833","email":"stmatthew@aohct.org","website":"http://www.stmatthewrcc.com","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '120 ave church 06011 ct',
    "subtitle" = 'Parish · Bristol, CT, United States · Archdiocese of Hartford',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwpw5dae4adirm69inuydhe'
  AND content."slug" = 'saint-matthew-roman-catholic-church-bristol'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '120 Church Avenue'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '06010'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.archdioceseofhartford.org/parishes/', 'us-archdiocese-hartford:41', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"120 Church Ave."'::jsonb), ('postalCode', '"06011"'::jsonb), ('diocese', '"Archdiocese of Hartford"'::jsonb), ('phone', '"(860) 583-1833"'::jsonb), ('email', '"stmatthew@aohct.org"'::jsonb), ('website', '"http://www.stmatthewrcc.com"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwpw5dae4adirm69inuydhe' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-patrick-saint-anthony-church-hartford = https://www.archdioceseofhartford.org/parishes/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"285 Church Street","postalCode":"06103","diocese":"Archdiocese of Hartford","phone":"860-756-4034","email":"stpatrickstanthony@aohct.org","website":"https://spsact.org/","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '285 church st 06103 ct',
    "subtitle" = 'Parish · Hartford, CT, United States · Archdiocese of Hartford',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwn904s3j4cirm6xbld9qfo'
  AND content."slug" = 'saint-patrick-saint-anthony-church-hartford'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '265 Church Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '06103'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.archdioceseofhartford.org/parishes/', 'us-archdiocese-hartford:171', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"285 Church Street"'::jsonb), ('postalCode', '"06103"'::jsonb), ('diocese', '"Archdiocese of Hartford"'::jsonb), ('phone', '"860-756-4034"'::jsonb), ('email', '"stpatrickstanthony@aohct.org"'::jsonb), ('website', '"https://spsact.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwn904s3j4cirm6xbld9qfo' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-patrick-catholic-church-canton = https://www.archdioceseofhartford.org/parishes/ (name+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"50 Church St.","postalCode":"06019","diocese":"Archdiocese of Hartford","phone":"(860) 693-8727","email":"stpatrickcollinsville@aohct.org","website":"http://sp4c.org/","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '50 church st 06019 ct',
    "subtitle" = 'Parish · Canton, CT, United States · Archdiocese of Hartford',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwmj0gw0lzbirm686zjtelf'
  AND content."slug" = 'saint-patrick-catholic-church-canton'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '50 Church Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '06019'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.archdioceseofhartford.org/parishes/', 'us-archdiocese-hartford:6', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"50 Church St."'::jsonb), ('postalCode', '"06019"'::jsonb), ('diocese', '"Archdiocese of Hartford"'::jsonb), ('phone', '"(860) 693-8727"'::jsonb), ('email', '"stpatrickcollinsville@aohct.org"'::jsonb), ('website', '"http://sp4c.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwmj0gw0lzbirm686zjtelf' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-paul-roman-catholic-church-berlin = https://www.archdioceseofhartford.org/parishes/ (name+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"485 Alling St.","postalCode":"06037","diocese":"Archdiocese of Hartford","phone":"(860) 828-0331","email":"stpaul@aohct.org","website":"http://stpaulkensington.org/","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '485 alling st 06037 ct',
    "subtitle" = 'Parish · Berlin, CT, United States · Archdiocese of Hartford',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwp4i8sb1tgirm6cmihrrrn'
  AND content."slug" = 'saint-paul-roman-catholic-church-berlin'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '485 Alling Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '06037'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.archdioceseofhartford.org/parishes/', 'us-archdiocese-hartford:60', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"485 Alling St."'::jsonb), ('postalCode', '"06037"'::jsonb), ('diocese', '"Archdiocese of Hartford"'::jsonb), ('phone', '"(860) 828-0331"'::jsonb), ('email', '"stpaul@aohct.org"'::jsonb), ('website', '"http://stpaulkensington.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwp4i8sb1tgirm6cmihrrrn' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

-- saint-rose-of-lima-roman-catholic-church-meriden = https://www.archdioceseofhartford.org/parishes/ (name+town+website+phone+place)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || '{"address":"35 Center St.","postalCode":"06450","diocese":"Archdiocese of Hartford","phone":"(203) 235-1644","email":"stroseoflima@aohct.org","website":"http://www.strosemeriden.org/","verifiedFields":["address","postalCode","diocese","phone","email","website"]}'::jsonb,
    "addressKey" = '35 center st 06450 ct',
    "subtitle" = 'Parish · Meriden, CT, United States · Archdiocese of Hartford',
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'PARISH'::"ChecklistContentType"
  AND content."id" = 'cmvwo113m6n7tirm6skk5pmh0'
  AND content."slug" = 'saint-rose-of-lima-roman-catholic-church-meriden'
  AND (content."payload"->>'address') IS NOT DISTINCT FROM '35 Center Street'
  AND (content."payload"->>'postalCode') IS NOT DISTINCT FROM '06450'
  AND NOT (content."payload" ? 'verifiedFields');
INSERT INTO "ParishFieldVerification"
  ("id", "contentId", "field", "value", "verdict", "sourceKind", "sourceUrl", "officialId", "checkedAt", "method")
SELECT 'pfv_' || md5(content."id" || ':' || checks.field), content."id", checks.field, checks.value,
       'confirmed', 'diocese', 'https://www.archdioceseofhartford.org/parishes/', 'us-archdiocese-hartford:87', TIMESTAMP '2026-11-29 12:00:00', 'scrape'
FROM "PublishedContent" AS content
CROSS JOIN (VALUES ('address', '"35 Center St."'::jsonb), ('postalCode', '"06450"'::jsonb), ('diocese', '"Archdiocese of Hartford"'::jsonb), ('phone', '"(203) 235-1644"'::jsonb), ('email', '"stroseoflima@aohct.org"'::jsonb), ('website', '"http://www.strosemeriden.org/"'::jsonb)) AS checks(field, value)
WHERE content."id" = 'cmvwo113m6n7tirm6skk5pmh0' AND content."payload"->'verifiedFields' IS NOT NULL
ON CONFLICT ("contentId", "field") DO NOTHING;

INSERT INTO "ParishSource" ("id", "key", "countryCode", "jurisdiction", "kind", "listUrl", "termsUrl",
  "termsStatus", "robotsOk", "adapter", "lastRunAt", "recordCount", "matchedCount", "notes")
VALUES ('psrc_' || md5('us-archdiocese-hartford'), 'us-archdiocese-hartford', 'US', 'Archdiocese of Hartford',
  'diocese', 'https://www.archdioceseofhartford.org/parishes/', 'https://www.archdioceseofhartford.org/robots.txt', 'ok', true,
  'src/lib/parish-verification/dpi-gis.ts', TIMESTAMP '2026-11-29 12:00:00', 167, 21,
  'robots.txt disallows only /wp-admin/ (read 2026-11-28). The public parish finder page is read once, by script, to check listed facts.')
ON CONFLICT ("key") DO NOTHING;

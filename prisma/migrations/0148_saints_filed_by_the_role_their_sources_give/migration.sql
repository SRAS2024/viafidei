-- @idempotent-recoverable
--
-- 28 saints filed by the role the Church's sources give them.
--
-- WHY: the content review of the original biographies (0124, 0127, 0129-0137, 0139, 0141,
-- 0143, 0145, 0147) found saints whose filed role (the saintType behind the site's filters
-- and the subtitle's role word) contradicts their sources: a "Martyr" who died in peace, a
-- "Bishop" who was never one, a Doctor of the Church filed as "Religious". Each row below
-- changes only its saintType and the role word of its subtitle, and only while the old type
-- is still stored. The repair sweep keeps the type of an original biography
-- (frozenSaintType in src/lib/admin-worker/structured/saint-repair.ts), so it will not
-- re-derive the old one. Titles, stages, feasts, patronages and texts are not changed here.
--
--   saint-mykolas-giedraitis: Martyr -> Religious; professed Augustinian layman; the 2018 decree is on heroic virtues and immemorial cult, not martyrdom (press.vatican.va 2018-11-08).
--   saint-hesychius-of-cazorla: Martyr -> Bishop; bishop; the Roman Martyrology says he died in peace at Gibraltar (15 May).
--   saint-leucius-of-brindisi: Martyr -> Bishop; the Roman Martyrology calls him bishop and confessor (11 January).
--   saint-felix-of-nola: Martyr -> Confessor; priest who suffered in the persecution and died in peace; the Roman Martyrology names him priest (14 January).
--   saint-natalia-of-nicomedia: Martyr -> Saint; wife of the martyr Adrian; the Roman Martyrology says she died in peace at Constantinople (1 December).
--   saint-libertine: Martyr -> Saint; Agrigento venerates him as its earliest apostle; the Catholic Encyclopedia records no martyrdom and does not call him a bishop.
--   saint-savina-of-milan: Martyr -> Saint; a devout woman who died praying at the martyrs' tomb (Roman Martyrology, 30 January).
--   saint-cassian-of-tangier: Saint -> Martyr; martyr of Tangier (Roman Martyrology, 3 December).
--   saint-edward-colman: Saint -> Martyr; beatified as a martyr in 1929.
--   saint-john-yi-yun-il: Saint -> Martyr; one of the Korean martyrs canonized in 1984.
--   saint-philemon: Saint -> Martyr; the Roman Martyrology records that he was stoned to death under Nero (22 November).
--   saint-john-of-damascus: Religious -> Doctor of the Church; Pope Leo XIII declared him a Doctor of the Church (Catholic Encyclopedia).
--   saint-peter-canisius: Religious -> Doctor of the Church; declared a Doctor of the Church by Pius XI in 1925.
--   saint-giuseppe-maria-tomasi: Bishop -> Religious; Theatine priest and cardinal, never a bishop (causesanti.va).
--   saint-berno-of-cluny: Bishop -> Religious; monk and abbot of Baume, Gigny and Cluny, never a bishop.
--   saint-cadoc: Bishop -> Religious; abbot of Llancarvan; his biography names no see.
--   saint-severus-of-avranches: Religious -> Bishop; bishop of Avranches by tradition, as his biography says.
--   saint-gildas: Missionary -> Religious; monk and abbot of Rhuys.
--   saint-mungo: Religious founder -> Bishop; the first bishop of Glasgow.
--   saint-jean-baptiste-fouque: Religious founder -> Religious; diocesan priest of Marseille; the Dicastery's 2016 decree calls him sacerdote diocesano, and he founded works of charity, not a religious institute.
--   saint-giuseppe-tovini: Religious founder -> Lay faithful; a lawyer and Catholic layman, father of a family; he founded schools and banks, not a religious institute.
--   saint-elisabetta-canori-mora: Religious -> Lay faithful; wife and mother, a lay tertiary of the Trinitarians.
--   saint-conval: Missionary -> Saint; a holy man of the Glasgow region; no source makes him a missionary.
--   saint-filippo-smaldone: Religious -> Religious founder; a diocesan priest and the founder of the Salesian Sisters of the Sacred Hearts (causesanti.va).
--   saint-aemilianus: Martyr -> Confessor; the 1916 Roman Martyrology numbers him among the confessors of the Vandal persecution (6 December).
--   saint-gamelbert-of-michaelsbuch: Religious founder -> Religious; a priest of Bavaria; the abbey of Metten traces its origin to his bequest, and his heir Utto set up the monastery.
--   saint-bruna-pellesi: Missionary -> Religious; a Franciscan Missionary Sister of Christ who spent twenty-seven years in a sanatorium; no source makes her a missionary.
--   saint-pablo-de-anda-padilla: Religious -> Religious founder; a diocesan priest and the founder of the Minim Daughters of Mary Immaculate (decree of 28 June 1999).
--
-- Deploy safety: one targeted update per saint, no schema change. Safe to run again: a row
-- changes only while it still has the old type; afterwards the guard no longer matches.
SET LOCAL lock_timeout = '5s';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'religious'::text),
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Martyr(?=,| ·|$)', '\1Religious'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-mykolas-giedraitis'
  AND content."payload"->>'saintType' = 'martyr';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'bishop'::text),
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Martyr(?=,| ·|$)', '\1Bishop'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-hesychius-of-cazorla'
  AND content."payload"->>'saintType' = 'martyr';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'bishop'::text),
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Martyr(?=,| ·|$)', '\1Bishop'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-leucius-of-brindisi'
  AND content."payload"->>'saintType' = 'martyr';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'confessor'::text),
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Martyr(?=,| ·|$)', '\1Confessor'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-felix-of-nola'
  AND content."payload"->>'saintType' = 'martyr';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'other'::text),
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Martyr(?=,| ·|$)', '\1Saint'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-natalia-of-nicomedia'
  AND content."payload"->>'saintType' = 'martyr';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'other'::text),
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Martyr(?=,| ·|$)', '\1Saint'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-libertine'
  AND content."payload"->>'saintType' = 'martyr';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'other'::text),
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Martyr(?=,| ·|$)', '\1Saint'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-savina-of-milan'
  AND content."payload"->>'saintType' = 'martyr';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'martyr'::text),
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Saint(?=,| ·|$)', '\1Martyr'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-cassian-of-tangier'
  AND content."payload"->>'saintType' = 'other';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'martyr'::text),
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Saint(?=,| ·|$)', '\1Martyr'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-edward-colman'
  AND content."payload"->>'saintType' = 'other';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'martyr'::text),
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Saint(?=,| ·|$)', '\1Martyr'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-john-yi-yun-il'
  AND content."payload"->>'saintType' = 'other';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'martyr'::text),
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Saint(?=,| ·|$)', '\1Martyr'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-philemon'
  AND content."payload"->>'saintType' = 'other';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'doctor_of_the_church'::text),
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious(?=,| ·|$)', '\1Doctor of the Church'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-john-of-damascus'
  AND content."payload"->>'saintType' = 'religious';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'doctor_of_the_church'::text),
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious(?=,| ·|$)', '\1Doctor of the Church'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-peter-canisius'
  AND content."payload"->>'saintType' = 'religious';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'religious'::text),
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Bishop(?=,| ·|$)', '\1Religious'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-giuseppe-maria-tomasi'
  AND content."payload"->>'saintType' = 'bishop';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'religious'::text),
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Bishop(?=,| ·|$)', '\1Religious'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-berno-of-cluny'
  AND content."payload"->>'saintType' = 'bishop';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'religious'::text),
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Bishop(?=,| ·|$)', '\1Religious'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-cadoc'
  AND content."payload"->>'saintType' = 'bishop';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'bishop'::text),
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious(?=,| ·|$)', '\1Bishop'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-severus-of-avranches'
  AND content."payload"->>'saintType' = 'religious';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'religious'::text),
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Missionary(?=,| ·|$)', '\1Religious'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-gildas'
  AND content."payload"->>'saintType' = 'missionary';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'bishop'::text),
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious founder(?=,| ·|$)', '\1Bishop'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-mungo'
  AND content."payload"->>'saintType' = 'founder';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'religious'::text),
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious founder(?=,| ·|$)', '\1Religious'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-jean-baptiste-fouque'
  AND content."payload"->>'saintType' = 'founder';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'lay'::text),
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious founder(?=,| ·|$)', '\1Lay faithful'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-giuseppe-tovini'
  AND content."payload"->>'saintType' = 'founder';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'lay'::text),
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious(?=,| ·|$)', '\1Lay faithful'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-elisabetta-canori-mora'
  AND content."payload"->>'saintType' = 'religious';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'other'::text),
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Missionary(?=,| ·|$)', '\1Saint'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-conval'
  AND content."payload"->>'saintType' = 'missionary';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'founder'::text),
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious(?=,| ·|$)', '\1Religious founder'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-filippo-smaldone'
  AND content."payload"->>'saintType' = 'religious';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'confessor'::text),
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Martyr(?=,| ·|$)', '\1Confessor'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-aemilianus'
  AND content."payload"->>'saintType' = 'martyr';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'religious'::text),
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious founder(?=,| ·|$)', '\1Religious'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-gamelbert-of-michaelsbuch'
  AND content."payload"->>'saintType' = 'founder';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'religious'::text),
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Missionary(?=,| ·|$)', '\1Religious'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-bruna-pellesi'
  AND content."payload"->>'saintType' = 'missionary';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'founder'::text),
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious(?=,| ·|$)', '\1Religious founder'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-pablo-de-anda-padilla'
  AND content."payload"->>'saintType' = 'religious';

-- @idempotent-recoverable
--
-- 51 saints filed by the role the Church's sources give them.
--
-- WHY: the content review of the original biographies (0124, 0127, 0129-0137, 0139, 0141,
-- 0143, 0145, 0147) found saints whose filed role (the saintType behind the site's filters
-- and the subtitle's role word) contradicts their sources: a "Martyr" who died in peace, a
-- "Bishop" who was never one, a Doctor of the Church filed as "Religious". Each row below
-- changes only its saintType (in the payload and in the indexed "subtype" column the
-- filters read) and the role word of its subtitle, and only while the old type
-- is still stored. The repair sweep keeps the type of an original biography
-- (frozenSaintType in src/lib/admin-worker/structured/saint-repair.ts), so it will not
-- re-derive the old one. Titles, stages, feasts, patronages and texts are not changed here.
--
--   saint-mykolas-giedraitis: Martyr -> Religious; professed Augustinian layman; the 2018 decree is on heroic virtues and immemorial cult, not martyrdom (press.vatican.va 2018-11-08).
--   saint-hesychius-of-cazorla: Martyr -> Bishop; bishop; the 1916 Roman Martyrology says he died in peace at Gibraltar (15 May).
--   saint-leucius-of-brindisi: Martyr -> Bishop; the 1916 Roman Martyrology calls him bishop and confessor (11 January); the present one venerates him as the first bishop of Brindisi.
--   saint-felix-of-nola: Martyr -> Confessor; priest who suffered in the persecution and died in peace; the Roman Martyrology names him priest (14 January).
--   saint-natalia-of-nicomedia: Martyr -> Saint; wife of the martyr Adrian; the 1916 Roman Martyrology says she died in peace at Constantinople (1 December).
--   saint-savina-of-milan: Martyr -> Saint; a devout woman who died praying at the martyrs' tomb (1916 Roman Martyrology, 30 January).
--   saint-cassian-of-tangier: Saint -> Martyr; martyr of Tangier (Roman Martyrology, 3 December).
--   saint-edward-colman: Saint -> Martyr; beatified as a martyr in 1929.
--   saint-john-yi-yun-il: Saint -> Martyr; one of the Korean martyrs canonized in 1984.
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
--   saint-gamelbert-of-michaelsbuch: Religious founder -> Religious; a priest of Bavaria; the abbey of Metten traces its origin to his bequest, and his heir Utto set up the monastery.
--   saint-bruna-pellesi: Missionary -> Religious; a Franciscan Missionary Sister of Christ who spent twenty-seven years in a sanatorium; no source makes her a missionary.
--   saint-pablo-de-anda-padilla: Religious -> Religious founder; a diocesan priest and the founder of the Minim Daughters of Mary Immaculate (decree of 28 June 1999).
--   saint-zdislava-of-lemberk: Religious -> Lay faithful; a laywoman, wife and mother of four and a Dominican tertiary (causesanti.va: "Laica, sposa e madre"), never a religious.
--   saint-canute-lavard: Saint -> Martyr; the Holy See's martyrs calendar commemorates him as a martyr on 7 January (cult-martyrum, martiri/009).
--   saint-liborius-wagner: Religious -> Martyr; a diocesan priest of Würzburg, beatified by Paul VI in 1974 as a martyr.
--   saint-gaetano-errico: Religious -> Religious founder; the founder of the Missionaries of the Sacred Hearts of Jesus and Mary (causesanti.va).
--   saint-maria-theresia-haze: Religious -> Religious founder; the founder of the Daughters of the Cross (Videbunt in quem, 1991).
--   saint-liduina-meneguzzi: Saint -> Religious; a Sister of Saint Francis de Sales of Padua (vatican.va biography).
--   saint-pierre-francois-jamet: Religious founder -> Religious; a diocesan priest who restored and extended the Sisters of the Good Saviour of Caen; he did not found them (Nominis).
--   saint-valerian-of-abbenza: Martyr -> Confessor; the present Roman Martyrology calls him a true confessor of the right faith (the Holy See's martyrs calendar lists him on 15 December in the same words).
--   saint-felician-of-foligno: Martyr -> Bishop; the present Roman Martyrology (24 January) venerates him as the first bishop of Foligno and records no martyrdom; only the 1916 edition does.
--   saint-parmenas: Martyr -> Saint; one of the seven deacons of Acts 6; the present Roman Martyrology (28 July) commemorates him as a deacon and records no martyrdom; only the 1916 edition does.
--   saint-gaetana-sterni: Religious -> Religious founder; the founder of the Daughters of the Divine Will, as her biography's sources give.
--   saint-marcantonio-durando: Religious -> Religious founder; a Vincentian priest and the founder of the Sisters of Jesus of Nazareth.
--   saint-stephen-of-muret: Religious -> Religious founder; a hermit and abbot, the founder of the Order of Grandmont.
--   saint-maria-emilia-riquelme: Religious -> Religious founder; the founder of the Missionaries of the Most Holy Sacrament and of Immaculate Mary (causesanti.va).
--   saint-carolina-santocanale: Religious -> Religious founder; the founder of the Capuchin Sisters of the Immaculate of Lourdes.
--   saint-paul-joseph-nardini: Religious -> Religious founder; a priest and the founder of the Franciscan Sisters of the Holy Family.
--   saint-maria-domenica-mantovani: Religious -> Religious founder; the co-founder and first superior general of the Little Sisters of the Holy Family.
--   saint-rita-josefa-pujalte-sanchez: Religious -> Martyr; a religious sister beatified in 1998 as a martyr of the Spanish persecution (Venit sponsus).
--   saint-thomas-marshall: Religious -> Martyr; abbot of Colchester, put to death in 1539 and beatified as a martyr in 1895.
--   saint-francis-ferdinand-de-capillas: Missionary -> Martyr; the protomartyr of China, canonized in 2000 among the Martyrs of China.
--   saint-piatus: Missionary -> Martyr; the Holy See's martyrs calendar commemorates him on 1 October as evangeliser of Tournai and martyr.
--   saint-flannan: Saint -> Bishop; the first bishop of Killaloe (Catholic Encyclopedia; Diocese of Killaloe).
--   saint-apollinaris-claudius: Saint -> Bishop; bishop of Hierapolis; the 1916 Roman Martyrology commemorates him as a bishop (8 January).
--   saint-mainchin-of-limerick: Religious -> Bishop; honoured as bishop and patron of Limerick.
--   saint-mel-of-ardagh: Religious -> Bishop; bishop of Ardagh, consecrated by Saint Patrick by tradition (Catholic Encyclopedia; Diocese of Ardagh).
--   saint-clemente-marchisio: Religious -> Religious founder; parish priest of Rivalba and the founder of the Daughters of Saint Joseph (Sacerdotalis usquequaque, 1984).
--
-- Deploy safety: one targeted update per saint, no schema change. Safe to run again: a row
-- changes only while it still has the old type; afterwards the guard no longer matches.
SET LOCAL lock_timeout = '5s';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'religious'::text),
    "subtype" = 'religious',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Martyr(?=,| ·|$)', '\1Religious'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-mykolas-giedraitis'
  AND content."payload"->>'saintType' = 'martyr';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'bishop'::text),
    "subtype" = 'bishop',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Martyr(?=,| ·|$)', '\1Bishop'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-hesychius-of-cazorla'
  AND content."payload"->>'saintType' = 'martyr';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'bishop'::text),
    "subtype" = 'bishop',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Martyr(?=,| ·|$)', '\1Bishop'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-leucius-of-brindisi'
  AND content."payload"->>'saintType' = 'martyr';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'confessor'::text),
    "subtype" = 'confessor',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Martyr(?=,| ·|$)', '\1Confessor'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-felix-of-nola'
  AND content."payload"->>'saintType' = 'martyr';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'other'::text),
    "subtype" = 'other',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Martyr(?=,| ·|$)', '\1Saint'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-natalia-of-nicomedia'
  AND content."payload"->>'saintType' = 'martyr';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'other'::text),
    "subtype" = 'other',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Martyr(?=,| ·|$)', '\1Saint'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-savina-of-milan'
  AND content."payload"->>'saintType' = 'martyr';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'martyr'::text),
    "subtype" = 'martyr',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Saint(?=,| ·|$)', '\1Martyr'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-cassian-of-tangier'
  AND content."payload"->>'saintType' = 'other';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'martyr'::text),
    "subtype" = 'martyr',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Saint(?=,| ·|$)', '\1Martyr'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-edward-colman'
  AND content."payload"->>'saintType' = 'other';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'martyr'::text),
    "subtype" = 'martyr',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Saint(?=,| ·|$)', '\1Martyr'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-john-yi-yun-il'
  AND content."payload"->>'saintType' = 'other';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'doctor_of_the_church'::text),
    "subtype" = 'doctor_of_the_church',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious(?=,| ·|$)', '\1Doctor of the Church'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-john-of-damascus'
  AND content."payload"->>'saintType' = 'religious';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'doctor_of_the_church'::text),
    "subtype" = 'doctor_of_the_church',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious(?=,| ·|$)', '\1Doctor of the Church'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-peter-canisius'
  AND content."payload"->>'saintType' = 'religious';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'religious'::text),
    "subtype" = 'religious',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Bishop(?=,| ·|$)', '\1Religious'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-giuseppe-maria-tomasi'
  AND content."payload"->>'saintType' = 'bishop';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'religious'::text),
    "subtype" = 'religious',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Bishop(?=,| ·|$)', '\1Religious'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-berno-of-cluny'
  AND content."payload"->>'saintType' = 'bishop';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'religious'::text),
    "subtype" = 'religious',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Bishop(?=,| ·|$)', '\1Religious'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-cadoc'
  AND content."payload"->>'saintType' = 'bishop';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'bishop'::text),
    "subtype" = 'bishop',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious(?=,| ·|$)', '\1Bishop'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-severus-of-avranches'
  AND content."payload"->>'saintType' = 'religious';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'religious'::text),
    "subtype" = 'religious',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Missionary(?=,| ·|$)', '\1Religious'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-gildas'
  AND content."payload"->>'saintType' = 'missionary';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'bishop'::text),
    "subtype" = 'bishop',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious founder(?=,| ·|$)', '\1Bishop'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-mungo'
  AND content."payload"->>'saintType' = 'founder';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'religious'::text),
    "subtype" = 'religious',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious founder(?=,| ·|$)', '\1Religious'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-jean-baptiste-fouque'
  AND content."payload"->>'saintType' = 'founder';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'lay'::text),
    "subtype" = 'lay',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious founder(?=,| ·|$)', '\1Lay faithful'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-giuseppe-tovini'
  AND content."payload"->>'saintType' = 'founder';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'lay'::text),
    "subtype" = 'lay',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious(?=,| ·|$)', '\1Lay faithful'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-elisabetta-canori-mora'
  AND content."payload"->>'saintType' = 'religious';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'other'::text),
    "subtype" = 'other',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Missionary(?=,| ·|$)', '\1Saint'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-conval'
  AND content."payload"->>'saintType' = 'missionary';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'founder'::text),
    "subtype" = 'founder',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious(?=,| ·|$)', '\1Religious founder'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-filippo-smaldone'
  AND content."payload"->>'saintType' = 'religious';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'religious'::text),
    "subtype" = 'religious',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious founder(?=,| ·|$)', '\1Religious'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-gamelbert-of-michaelsbuch'
  AND content."payload"->>'saintType' = 'founder';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'religious'::text),
    "subtype" = 'religious',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Missionary(?=,| ·|$)', '\1Religious'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-bruna-pellesi'
  AND content."payload"->>'saintType' = 'missionary';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'founder'::text),
    "subtype" = 'founder',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious(?=,| ·|$)', '\1Religious founder'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-pablo-de-anda-padilla'
  AND content."payload"->>'saintType' = 'religious';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'lay'::text),
    "subtype" = 'lay',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious(?=,| ·|$)', '\1Lay faithful'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-zdislava-of-lemberk'
  AND content."payload"->>'saintType' = 'religious';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'martyr'::text),
    "subtype" = 'martyr',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Saint(?=,| ·|$)', '\1Martyr'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-canute-lavard'
  AND content."payload"->>'saintType' = 'other';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'martyr'::text),
    "subtype" = 'martyr',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious(?=,| ·|$)', '\1Martyr'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-liborius-wagner'
  AND content."payload"->>'saintType' = 'religious';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'founder'::text),
    "subtype" = 'founder',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious(?=,| ·|$)', '\1Religious founder'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-gaetano-errico'
  AND content."payload"->>'saintType' = 'religious';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'founder'::text),
    "subtype" = 'founder',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious(?=,| ·|$)', '\1Religious founder'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-maria-theresia-haze'
  AND content."payload"->>'saintType' = 'religious';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'religious'::text),
    "subtype" = 'religious',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Saint(?=,| ·|$)', '\1Religious'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-liduina-meneguzzi'
  AND content."payload"->>'saintType' = 'other';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'religious'::text),
    "subtype" = 'religious',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious founder(?=,| ·|$)', '\1Religious'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-pierre-francois-jamet'
  AND content."payload"->>'saintType' = 'founder';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'confessor'::text),
    "subtype" = 'confessor',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Martyr(?=,| ·|$)', '\1Confessor'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-valerian-of-abbenza'
  AND content."payload"->>'saintType' = 'martyr';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'bishop'::text),
    "subtype" = 'bishop',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Martyr(?=,| ·|$)', '\1Bishop'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-felician-of-foligno'
  AND content."payload"->>'saintType' = 'martyr';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'other'::text),
    "subtype" = 'other',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Martyr(?=,| ·|$)', '\1Saint'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-parmenas'
  AND content."payload"->>'saintType' = 'martyr';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'founder'::text),
    "subtype" = 'founder',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious(?=,| ·|$)', '\1Religious founder'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-gaetana-sterni'
  AND content."payload"->>'saintType' = 'religious';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'founder'::text),
    "subtype" = 'founder',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious(?=,| ·|$)', '\1Religious founder'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-marcantonio-durando'
  AND content."payload"->>'saintType' = 'religious';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'founder'::text),
    "subtype" = 'founder',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious(?=,| ·|$)', '\1Religious founder'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-stephen-of-muret'
  AND content."payload"->>'saintType' = 'religious';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'founder'::text),
    "subtype" = 'founder',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious(?=,| ·|$)', '\1Religious founder'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-maria-emilia-riquelme'
  AND content."payload"->>'saintType' = 'religious';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'founder'::text),
    "subtype" = 'founder',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious(?=,| ·|$)', '\1Religious founder'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-carolina-santocanale'
  AND content."payload"->>'saintType' = 'religious';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'founder'::text),
    "subtype" = 'founder',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious(?=,| ·|$)', '\1Religious founder'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-paul-joseph-nardini'
  AND content."payload"->>'saintType' = 'religious';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'founder'::text),
    "subtype" = 'founder',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious(?=,| ·|$)', '\1Religious founder'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-maria-domenica-mantovani'
  AND content."payload"->>'saintType' = 'religious';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'martyr'::text),
    "subtype" = 'martyr',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious(?=,| ·|$)', '\1Martyr'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-rita-josefa-pujalte-sanchez'
  AND content."payload"->>'saintType' = 'religious';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'martyr'::text),
    "subtype" = 'martyr',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious(?=,| ·|$)', '\1Martyr'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-thomas-marshall'
  AND content."payload"->>'saintType' = 'religious';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'martyr'::text),
    "subtype" = 'martyr',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Missionary(?=,| ·|$)', '\1Martyr'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-francis-ferdinand-de-capillas'
  AND content."payload"->>'saintType' = 'missionary';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'martyr'::text),
    "subtype" = 'martyr',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Missionary(?=,| ·|$)', '\1Martyr'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-piatus'
  AND content."payload"->>'saintType' = 'missionary';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'bishop'::text),
    "subtype" = 'bishop',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Saint(?=,| ·|$)', '\1Bishop'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-flannan'
  AND content."payload"->>'saintType' = 'other';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'bishop'::text),
    "subtype" = 'bishop',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Saint(?=,| ·|$)', '\1Bishop'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-apollinaris-claudius'
  AND content."payload"->>'saintType' = 'other';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'bishop'::text),
    "subtype" = 'bishop',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious(?=,| ·|$)', '\1Bishop'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-mainchin-of-limerick'
  AND content."payload"->>'saintType' = 'religious';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'bishop'::text),
    "subtype" = 'bishop',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious(?=,| ·|$)', '\1Bishop'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-mel-of-ardagh'
  AND content."payload"->>'saintType' = 'religious';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('saintType', 'founder'::text),
    "subtype" = 'founder',
    "subtitle" = regexp_replace(content."subtitle", '(^|· )Religious(?=,| ·|$)', '\1Religious founder'),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-clemente-marchisio'
  AND content."payload"->>'saintType' = 'religious';

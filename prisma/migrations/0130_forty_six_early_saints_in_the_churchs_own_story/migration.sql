-- @idempotent-recoverable
--
-- 46 saints' biographies in the editors' own words, from the Church's own pages.
--
-- WHY: these biographies were quoted word for word from Wikipedia (each page ended "Text
-- from Wikipedia (...), CC BY-SA 4.0"). Each is now new text written only from the Holy
-- See's homilies and biographies, the Dicastery for the Causes of Saints, and the saint's
-- own institute or diocese; facts found only in the Wikipedia text are left out. The
-- record of each text and the pages its facts come from is
-- src/lib/content-shared/original-texts/saints.ts (kept equal to this file by
-- tests/db/original-saint-biographies-migration.test.ts). provenance "original" ends the
-- Wikipedia credit line; Wikipedia leaves the citations; the Wikidata entity stays (the
-- import matches on it). The role words the saint is filed by are kept, so the repair
-- sweep derives the same type. Titles, feasts and patronages are not changed here.
-- The version goes up by one, so the app API's change feed and ETags see the change.
--
-- Deploy safety: one targeted update per saint, no schema change. Safe to run again: a row
-- changes only while it still holds the Wikipedia text (its opening words, and provenance
-- "wikipedia" or none as the import wrote it); afterwards the guard no longer matches.
SET LOCAL lock_timeout = '5s';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Agostino Novello, a priest and prior general of the Order of Saint Augustine, was born Matteo di Termini in Sicily and trained in civil and canon law at Bologna. He served as a magistrate and as counsellor to King Manfred before entering the Augustinians as a lay brother. Ordained under obedience, he later became General of the Order and revised its Constitutions. Pope Nicholas IV made him his confessor and Grand Penitentiary. He then retired to San Leonardo near Siena, where he enlarged and rebuilt an orphanage and hospital. Miracles ascribed to him were examined and judged genuine. Pope Clement XIII solemnly beatified him, and Clement XIV authorized his cult on 23 July 1770.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/01224c.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-agostino-novello'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Agostino Novello, also known as Augustine of Tarano, but%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Albert of Vercelli, a bishop and patriarch of Jerusalem, was born in the diocese of Parma and became a canon regular at Mortara. He was named bishop of Bobbio and soon afterwards of Vercelli, serving about twenty years while undertaking missions for the popes. Chosen Patriarch of Jerusalem and papal legate, he settled at Acre, since Jerusalem was held by Muslim rulers. At the request of the hermits on Mount Carmel he wrote a short formula of life, which became the Carmelite Rule. He was stabbed to death during a procession on 14 September, in 1214 by Carmelite reckoning. The Carmelites honour him as bishop and lawgiver, keeping his feast on 17 September.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/01261a.htm","https://ocarm.org/en/item/6948-st-albert-of-jerusalem-bishop-and-lawgiver-of-carmel"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-albert-of-vercelli'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Albert of Jerusalem, OSC, also Albertus Hierosolymitanus,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Amasio, a bishop of Teano in Campania, is remembered as the second bishop of that city. The diocese places him in the fourth century, and its list of bishops puts his time in office roughly between 346 and 356, between Paride and Urbano. His episcopate was brief. Teano keeps him among its patron saints and celebrates his feast on 23 January. Beyond this, no firm details of his life are recorded in the sources, and later tradition about his origins is uncertain.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.diocesiteanocalvi.it/la-diocesi-di-teano-calvi/storia/dal-i-al-x-sec/","https://www.diocesiteanocalvi.it/la-diocesi-di-teano-calvi/cronotassi/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-amasio-of-teano'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Saint Amasio of Teano the second bishop of Teano in Italy.%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Amos, a prophet of Israel, came from Tekoa in Judah, where he kept flocks and tended sycamore trees. God called him from his work, though he was neither a prophet nor the son of a prophet, and sent him to preach in the days of Ozias of Judah and Jeroboam of Israel, about 760 to 750 BC. His book is probably the earliest prophetic writing to survive. The Roman Martyrology commemorates him at Thecua in Palestine and records that the priest Amasias scourged him often, and that the priest''s son Ozias struck his head with an iron spike. Carried home, he died and was buried with his ancestors.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/01435a.htm","https://roman-martyrology.brandt.id.au/martyrs/03-31.html","https://www.newadvent.org/bible/amo001.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-amos'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Amos was one of the Twelve Minor Prophets of the Hebrew%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Anacletus, a pope and martyr, is counted among the earliest successors of Saint Peter as bishop of Rome. The Roman Martyrology, under the name Cletus, describes him as having governed the Church second after the apostle Peter and as dying a martyr in the persecution of Domitian. The Catholic Encyclopedia says that his only recorded act is the ordination of a number of priests, and that he perhaps died about the year 91, though early papal dates are uncertain. Scholars have long debated whether Anacletus and Cletus, also called Anencletus, are one man. The Martyrology keeps his commemoration at Rome on 26 April.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/01446a.htm","https://roman-martyrology.brandt.id.au/martyrs/04-26.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-anacletus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Pope Anacletus, also known as Cletus, was the bishop of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Anstrudis, an abbess of Laon, was the daughter of Blandin and Saint Salaberga. Her mother had established the abbey of Saint John the Baptist there. After her mother''s death she reluctantly took her place as abbess. She was known for strict observance, care for the spiritual growth of her nuns, generosity to the poor and long prayer, eating only one meal a day on most days. Her brother Baldwin was treacherously killed, and the mayor Ebroin threatened her, but her courage won him over and he became her friend. Pepin also protected her. She died in 688. She is honoured in the Gallican and Benedictine calendars, and her feast is kept on 17 October.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.ecatholic2000.com/butler/vol10/october61.shtml"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-anstrudis'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Anstrudis was a saint, virgin, and abbess of the Abbey of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Ambrose Autpert, a monk and abbot of the Benedictine Order, was born in France early in the eighth century. He spent many years at the monastery of Saint Vincent on the Volturno, near Benevento in southern Italy, which ranked among the great monasteries of Italy. He was abbot there for little more than a year. Charlemagne made use of his talents, and Pope Stephen IV protected him. His chief work is a commentary on the Apocalypse. He died at Saint Vincent in 778 or 779. He should not be confused with a later Autpert, abbot of Monte Cassino, who also left sermons and a spiritual treatise.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/02143b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-autpert-ambrose'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Autpert Ambrose (Ambroise) (Latin: Ambrosius Autpertus)%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Bernard of Quintavalle, a friar and the first companion of Saint Francis of Assisi, was one of the wealthiest young men of Assisi. Drawn by Francis''s embrace of poverty, he sold his property, gave the money to the poor and joined him. He travelled with Francis, founded a friary at Bologna and made a pilgrimage mission to the shrine of Santiago de Compostela. In 1209 Francis chose him to lead the first friars to Rome to seek approval of their way of life, and he was later sent on a missionary journey to Spain. He died about 1241 and was buried near Francis in the Basilica of Saint Francis, urging his brothers to love one another.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.franciscanmedia.org/franciscan-spirit-blog/bernard-of-quintavalle-first-companion-of-saint-francis/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-bernard-of-quintavalle'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Bernard of Quintavalle was the first disciple of St.%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Boniface of Savoy, a Carthusian monk and archbishop of Canterbury, was a son of the house of Savoy; his father was Count Thomas. He entered the Carthusians as a child and in 1234 was elected bishop of Belley, later administering the diocese of Valence. His niece Eleanor, queen of Henry III of England, helped secure his promotion. Confirmed as archbishop of Canterbury by Pope Innocent IV, he was consecrated by the pope at the Council of Lyons on 15 January 1245 and was enthroned at Canterbury in 1249. He was the forty-sixth archbishop. He died in Savoy on 14 July 1270. Pope Gregory XVI, at the request of King Charles Albert of Sardinia, approved his cult as existing from time immemorial.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/02672a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-boniface-of-savoy'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Boniface of Savoy was a medieval Bishop of Belley in Savoy%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Caesarius, a bishop of Arles, was born near Chalon in Burgundy about 470 and entered the monastery of Lérins as a young man. Sent to Arles to recover his health, he was ordained there and chosen bishop in 502 or 503, ruling for forty years. He received the pallium from Pope Symmachus and was named vicar of the Apostolic See in Gaul. He presided over several councils, among them Agde and the second council of Orange in 529, which condemned Semipelagianism. He wrote rules for monks and for nuns, the latter governed by his sister Caesaria, and left many sermons. He died at Arles on 27 August 543, where the Roman Martyrology records him as a bishop of great sanctity.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/03135b.htm","https://roman-martyrology.brandt.id.au/martyrs/08-27.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-caesarius-of-arles'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Caesarius of Arles, sometimes called "of Chalon" from his%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Celestine I, a pope and bishop of Rome, was a Roman who served as deacon and was elected to succeed Boniface I in 422, reigning about ten years. A friend of Saint Augustine, he defended his memory after Augustine''s death. He pursued the Pelagians, and when Nestorius spread his errors he had a Roman synod condemn them in 430 and sent legates to the Council of Ephesus. He sent Palladius to the Irish believers and commissioned Saint Patrick for Ireland shortly before his death. He restored churches at Rome, including Santa Maria in Trastevere. He died in 432. His relics were moved to the church of Santa Prassede in 820.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/03477c.htm","https://roman-martyrology.brandt.id.au/martyrs/04-06.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-celestine-i'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Pope Celestine I was the bishop of Rome from 10 September%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Conval, a holy man of the Glasgow region in Scotland, is described in late medieval tradition as a disciple of Saint Kentigern. Kentigern established the see of Glasgow. The Aberdeen Breviary says he came to Kentigern and became his disciple. His cult centred on Inchinnan, near Glasgow, where a stone said to have sailed with him from Ireland was venerated, and on Cumnock, where a church and altar of Saint Conval are recorded in 1384. Dedications to him cluster in the south-west of Scotland, within the medieval archdiocese of Glasgow. His feast is kept on 28 September. Scholars note that almost nothing certain is known of him.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://ayr-placenames.glasgow.ac.uk/cumnock-and-glasgow-conval-and-kentigern-saints-and-their-authority/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-conval'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Saint Conval (Conwall) was an Irish-born missionary who,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Cuthbert, a bishop and archbishop of Canterbury in the eighth century, first appears as abbot of Lyminge in Kent. Archbishop Nothelm consecrated him, and in 736 he became bishop of Hereford. About 740 he was moved to Canterbury and journeyed to Rome to receive the pallium. He took part in the Council of Clovesho in 742 and called a second council there in 747, whose canons set out the duties of monks, bishops and priests and asked for instruction in English. He died on 25 October 758. He was the first archbishop buried inside Christ Church, Canterbury, a custom his successors kept until the Conquest.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/04580a.htm","https://encyclopedia.com/religion/encyclopedias-almanacs-transcripts-and-maps/cuthbert-canterbury"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-cuthbert-of-canterbury'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Cuthbert was a medieval Anglo-Saxon Archbishop of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Desideratus, a bishop of Bourges in the sixth century, served at the court of King Chlotar I as an adviser and keeper of the royal seal, together with his brother Deodatus. He longed for the monastic life, yet accepted the episcopate when the king and nobles asked it of him. Tradition counts him the twenty-third bishop of Bourges, succeeding Archadius. He made a pilgrimage to Rome, attended the synod of Orléans in 549, and is credited with building the church later called Saint-Ursin. He died on 8 May 550, and his feast is kept that day. The Catholic Encyclopedia lists him among the holy bishops of Bourges.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://encyclopedia.com/religion/encyclopedias-almanacs-transcripts-and-maps/desideratus-bourges-st","https://www.newadvent.org/cathen/02720b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-desideratus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Desideratus (died 550) was a Frankish saint from Soissons%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Domingo Ibáñez de Erquicia, a Dominican priest and missionary, was born at Régil near San Sebastián in Spain. He taught at the College of Saint Thomas in Manila and preached in various parts of the Philippines. In 1623 he went to Japan, where he worked in secret and served as vicar provincial of the Dominican mission. A Christian who had renounced the faith denounced him, and he was put to death at Nagasaki in 1633. Pope John Paul II beatified him on 18 February 1981 and canonized him on 18 October 1987, together with Lawrence Ruiz and fourteen other martyrs of Japan, sixteen in all. His memorial is 14 August.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_19871018_ruiz-compagni_en.html","https://www.vatican.va/content/john-paul-ii/la/apost_letters/1987/documents/hf_jp-ii_apl_19871018_praedicatorum-fratrum.html","https://www.es.catholic.net/op/articulos/36591/domingo-ibez-de-erquicia-y-francisco-shoyemon-santos.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-domingo-ibanez-de-erquicia'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Domingo Ibáñez de Erquicia was a Spanish Dominican priest%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Dorcas, also called Tabitha, a woman disciple living at Joppa in the first years of the Church, was known for her good works and almsgiving. The Acts of the Apostles tells that she fell ill and died, and her body was washed and laid in an upper room. Two disciples sent from Joppa to Lydda asked the apostle Peter to come to her. The widows stood weeping and showed him the tunics and garments she had made for them. Peter knelt and prayed, then said, Tabitha, arise. She opened her eyes and sat up, and Peter presented her alive to the saints and widows. The news spread through Joppa, and many believed in the Lord.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["http://www.drbo.org/chapter/51009.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-dorcas'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Dorcas, or Tabitha, was an early disciple of Jesus%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Eusebius of Esztergom, a priest and canon who became a hermit and the founder of the Order of Saint Paul the First Hermit, was born about 1200 in Esztergom in Hungary. In 1246 he gave up his canon''s income and, with the archbishop''s leave, lived as a hermit in the Pilis mountains. He gathered the scattered hermits into one community and sought Pope Urban IV''s approval for an order under the patronage of Saint Paul the Hermit. He attended the council of Esztergom in 1256 as prior and provincial. He died on 20 January 1270 at Pilisszentkereszt and was buried in the crypt of the church he built. The Pauline Fathers state that the Holy See recognised his long veneration in 2009.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://paulinefathers.org.au/about/blessed-eusebius/","https://paulinefathers.org.au/about/blessed-eusebius/blessed-eusebius-of-esztergom/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-eusebius-of-esztergom'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Blessed Eusebius of Esztergom was a Hungarian canon, hermit%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Flora, a virgin and martyr of Córdoba in Spain, lived in the ninth century under Muslim rule. She was the daughter of a Christian mother and a Muslim father, and her mother raised her in love of Christ. Her brother denounced her as a Christian, and she was scourged but would not renounce her faith. She and Saint Mary then professed Christ openly before the judge and were long imprisoned. The Roman Martyrology records that they were killed by the sword in the Arab persecution. Saint Eulogius encouraged them. Their bodies were thrown into the Guadalquivir, and their heads were placed in the church of San Acisclo. The Church keeps their feast on 24 November.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/11-24.html","https://es.catholic.net/op/articulos/32150/flora-y-mara-santas.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-flore-de-cordoue'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Flora and María were the first two of nine female Christian%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Germanus, a bishop of Auxerre, was born about 380 into a noble family of Gaul. He studied law at Rome, practised before the prefect''s court, and was later made a duke over Gallic provinces. After Bishop Amator ordained him deacon, he gave his goods to the poor, and on 7 July 418 he was consecrated bishop of Auxerre. In 429 he went to Britain with Lupus of Troyes to oppose the Pelagian heresy, and he returned about 447. He died at Ravenna on 31 July, in 448 according to one reckoning, while pleading for the Armoricans. His body was brought home to Auxerre. The Roman Martyrology keeps his feast on 31 July.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/06472b.htm","https://roman-martyrology.brandt.id.au/martyrs/07-31.html","https://www.newadvent.org/cathen/15582b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-germanus-of-auxerre'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Germanus of Auxerre was a western Roman clergyman who was%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Hesychius, a bishop honoured as one of the seven apostolic men of Spain, was, according to the Roman Martyrology, consecrated bishop at Rome by the holy apostles and sent to Spain to preach the word of God. With his six companions, Torquatus, Ctesiphon, Secundus, Indaletius, Caecilius and Euphrasius, he evangelised many cities. The Martyrology says he was laid to rest at Gibraltar, while Spanish tradition links him with Cazorla and calls the seven disciples of Saint James, sent by Peter and Paul. Documentary evidence for their lives is lacking, so details are uncertain. His feast is kept on 15 May together with his companions.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/05-15.html","https://www.aciprensa.com/santo/446/san-torcuato-y-los-7-varones-apostolicos-ano-47"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-hesychius-of-cazorla'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Saint Hesychius (Spanish: San Isicio, San Hesiquio, San%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Honorata, a virgin consecrated to God at Pavia in Italy, was the sister of Saint Epiphanius, the bishop of that city. The Roman Martyrology of 1916 names her simply as a holy virgin of Pavia on 11 January. The modern Roman Martyrology gives the fuller entry for that day: the translation, or solemn moving, of the relics of Saint Honorata, virgin consecrated to God and sister of the holy bishop Epiphanius, at Pavia. Epiphanius held the see of Pavia from 466, according to the Catholic Encyclopedia. Beyond her virginity, her family tie to the bishop and the honour paid to her relics, the Church''s own books record nothing more about her.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/01-11.html","https://gcatholic.org/saints/data/martyrology2004-1b.htm","http://newadvent.org/cathen/11592b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-honorata-de-pavia'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Honorata of Pavia, sister of Bishop Epiphanius (+496), was%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Íte, a nun and founder of a community at Killeedy in Ireland, was born about 475 in what is now County Waterford. She became known as the Brigid of Munster. She settled at Cluain Credhail, today Killeedy in County Limerick, a name that means church of Saint Ita. She was famed for severe penances, for miracles and for prophecy, and other saints of her time held her in great honour. She fostered several saints, among them Brendan the Voyager. Near the end she gathered her sisters and asked a blessing on the clergy and people of the district. She died on 15 January 570. Pope Pius IX granted a special Office and Mass for her feast.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/08201c.htm","https://www.ewtn.com/catholicism/library/st-ita-5342"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-ite-of-killeedy'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Íte ingen Chinn Fhalad, also known as Íde, Ita, Ida or%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'John Vincent of Jesus and Mary, a Discalced Carmelite priest and missionary, was born in 1862 at Bérriz in the Basque country of Spain, into a noble family. As a boy he left home to follow a Carmelite vocation. He served as student, novice, priest and superior, and later worked as a missionary in remote regions, travelling on foot, by canoe and by ox cart. He was also a scholar of Indian languages and a prolific writer. He was devoted to nightly adoration of the Eucharist and founded a hermitage. He died at San Sebastián in 1943. The decree on his heroic virtue was promulgated on 12 January 1996, and he is called Venerable.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://postocd.org/en/causes/venerables/giovanni-vincenzo-di-gesu-maria-en/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-john-vincent-of-jesus-and-mary'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'John Vincent of Jesus and Mary was a Spanish Carmelite%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Ælfheah, also called Alphege, a monk, abbot, bishop and archbishop of Canterbury, was born about 954. He left his widowed mother and inheritance for the monastery of Deerhurst, lived as a hermit near Bath, and became abbot there. In 984 he was made bishop of Winchester, and in 1006 archbishop of Canterbury, travelling to Rome for the pallium. When the Danes sacked Canterbury in 1011 they took him prisoner. He would not let his people be taxed to pay a ransom. At Greenwich, on 19 April 1012, his captors, drunk and angry, pelted him with bones and stones until a man named Thurm killed him with an axe. King Canute moved his body to Canterbury. The Roman Martyrology names him bishop and martyr on 19 April.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/05394a.htm","https://roman-martyrology.brandt.id.au/martyrs/04-19.html","https://www.encyclopedia.com/religion/encyclopedias-almanacs-transcripts-and-maps/alphege-canterbury-st"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-lfheah-of-canterbury'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Ælfheah, more commonly known today as Alphege, was an%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Libertine, a bishop honoured as the first apostle of Agrigento, the Sicilian city once called Girgenti, is said by tradition to have been sent there by Saint Peter. The Catholic Encyclopedia reports only this tradition. It does not give his dates, the manner of his death or a martyrdom, and it names a later bishop, Potamius, as the earliest one whose date is certain. His veneration belongs to the Church of Agrigento, where he is remembered as the founder of the local Christian community.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/06570d.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-libertine'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Saint Libertine (or Libertinus) (Italian: San Libertino) is%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Lucius of Cyrene, a prophet and teacher in the early Church, is named in the Acts of the Apostles among the prophets and doctors of the Church at Antioch, alongside Barnabas and Saul. He came from Cyrene in North Africa, and the Roman Martyrology calls him a bishop of that city and notes that Saint Luke mentions him. The Church commemorates him on 6 May. Scripture says nothing about his death. He was among them when the Holy Spirit set Barnabas and Saul apart for the work to which they were called (Acts 13:1–3). His cult is ancient.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.drbo.org/chapter/51013.htm","https://roman-martyrology.brandt.id.au/martyrs/05-06.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-lucius-of-cyrene'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Lucius of Laodicea, also known as Luke and Lucius of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Martin of Braga, an abbot and bishop, was born about the year 520 in Pannonia. He became abbot of the monastery at Dumio, then bishop of Dumio, and later archbishop of Braga in what is now Portugal. He signed the Synod of Braga in 561 and presided over the second Council of Braga in 572. He wrote moral, liturgical and ascetical works, including a collection of eastern canons and the sermon on the correction of rustics. He died at Braga in 580. He is venerated as a saint, and his feast is 20 March.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/09731b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-martin-of-braga'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Martin of Braga, also known as Martin of Dumio, was an%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Maurus of Pécs, a Benedictine monk, abbot and bishop, is remembered as the first Hungarian-born Benedictine. He was raised at Pannonhalma and became abbot there at about thirty. In 1036, at the call of King Stephen, he became the second bishop of Pécs. He is thought to have died about 1070, probably in Pécs. Pope Pius IX approved his veneration in 1848, and his feast was fixed on 25 October in 1913. On 4 December 1925 Pope Pius XI named him a co-patron of the diocese of Pécs.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.magyarkurir.hu/hirek/szent-mor-emleknapja"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-maurus-of-pecs'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Maurus of Pécs or Mór was the first known prelate who was%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Moluag, a bishop and missionary of the Gaelic church in Scotland, is remembered at Lismore in Argyll. Tradition honours him as the founder of its church. A Scottish source on medieval dedications describes him as a confessor and bishop active between about 530 and 592. According to the lections of the Aberdeen Breviary, he travelled to the north, converted the region of Ross, dedicated many churches to God and Mary, and was buried with great veneration at Rosemarkie. His feast was kept on 25 June as a major feast in medieval Scotland.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://saints.hca.ed.ac.uk/name/ST/EW/158","https://archives.collections.ed.ac.uk/agents/people/2980"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-moluag'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Saint Moluag was a Scottish missionary, and a contemporary%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Monegundis, a recluse of the sixth century, was a wife from Chartres who turned from the world to serve God. She lived as a recluse, first at Chartres and then at Tours, and was devoted to Saint Martin. Her life was written by Gregory of Tours, who tells of miracles at her tomb after her death. The Roman Martyrology marks her death at Tours on 2 July and calls her a pious woman.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/07-02.html","https://portal.sds.ox.ac.uk/articles/online_resource/Monegundis_female_recluse_of_Chartres_and_Tours_mid_late_6th_c_/13729528"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-monegundis'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Monegundis was a Frankish hermit and saint. She has been%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Nothhelm, also written Nothelm, an archbishop of Canterbury, held the see from 735 until 740, and is the tenth archbishop in the Catholic Encyclopedia list of the see. He received the pallium from Pope Gregory III in 736. In his time he consecrated Cuthbert as bishop of Hereford in 736, and Cuthbert later succeeded him at Canterbury.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/03299b.htm","https://www.newadvent.org/cathen/06789a.htm","https://www.newadvent.org/cathen/04580a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-nothhelm'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Nothhelm was a medieval Anglo-Saxon Archbishop of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Nunilo and Alodia, sisters and virgins and martyrs, suffered at Huesca in Spain under Muslim rule. The Roman Martyrology records that they were put to death by the Saracens for confessing the faith, and commemorates them on 22 October. The Catholic Encyclopedia places their martyrdom in the time of the emir Abd-er-Rahman II, in the ninth century. Their bodies were later carried to Leyre, in Navarre, and their heads are kept in the cathedral of Pamplona. The diocese of Huesca counts them among its holy martyrs, and their cult dates from that century.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/10-22.html","https://www.newadvent.org/cathen/11437a.htm","https://diocesisdehuesca.org/diocesis/nuestra-historia"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-nunilo-and-alodia'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Nunilo and Alodia were a pair of child martyrs from Huesca%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Oda, known as Odo, a bishop of Ramsbury who became archbishop of Canterbury, was born of a Danish father and was adopted and educated by a nobleman named Æthelhelm. He became bishop of Ramsbury in 927. When Wulfhelm died in 942, he accepted Canterbury only after receiving the Benedictine habit from Fleury, since he was not yet a monk. He repaired his cathedral, issued constitutions for clergy and monks, consecrated Dunstan as bishop and crowned the kings Eadwig and Eadgar. He died in 959. Dunstan venerated his tomb and called him the Good.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/11209b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-oda-the-severe'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Oda the Good was a 10th-century Archbishop of Canterbury in%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Oswald of Worcester, a monk and bishop, was of Danish parentage and was raised by his uncle Odo, archbishop of Canterbury. He was dean of the canons at Winchester, then became a monk at Fleury, where he was ordained. Saint Dunstan consecrated him bishop of Worcester in 962, and from 972 he was also archbishop of York. He led the reform of English monasteries, restoring or founding communities at Westbury, Pershore, Winchcombe, Worcester and Ripon, and founding Ramsey. He died on 29 February 992 while washing the feet of the poor, and was buried at Worcester.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/11348b.htm","https://roman-martyrology.brandt.id.au/martyrs/02-28.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-oswald-of-worcester'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Oswald of Worcester was Archbishop of York from 972 to his%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Pablo de Anda Padilla, a diocesan priest of León in Mexico, founded the Congregation of the Minim Daughters of Mary Immaculate, the Hijas Mínimas de María Inmaculada. About 1870 he began his main work with a house for Franciscan tertiaries, which led some years later to the foundation of his congregation. The Church has recognised the heroic virtues of this Servant of God by a decree of 28 June 1999, which declares him Venerable. He has not yet been beatified or canonised.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.ewtn.com/catholicism/library/decrees-promulgated-for-servants-of-god-29415","https://www.aciprensa.com/notic1999/junio/notic684.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-pablo-de-anda-padilla'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Pablo de Anda Padilla (July 5, 1830 – June 29, 1904) was a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Papias of Hierapolis, a bishop of that city in Phrygia, near Laodicea and Colossae, is counted among the Apostolic Fathers. Irenaeus called him a hearer of John and a companion of Polycarp. He wrote a work in five books explaining the sayings of the Lord, of which only fragments survive, perhaps in his old age between 115 and 140. Nothing certain is known of his life, and no date of his death is given. The Roman Martyrology names him on 22 February as blessed Papias, bishop of Hierapolis, a disciple of Saint John.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/11457c.htm","https://roman-martyrology.brandt.id.au/martyrs/02-22.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-papias-of-hierapolis'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Papias or Papias of Hierapolis was a Greek Apostolic%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Pierre Coudrin, a priest and founder, was born on 1 March 1768 at Coussay-les-Bois in Poitou, France. He was ordained in secret in 1792, during the French Revolution, and refused the civil constitution of the clergy, so he ministered in hiding. Inspired to found missionary societies, he established with Henriette Aymer de la Chevalerie the Congregation of the Sacred Hearts of Jesus and Mary, known as the Picpus Fathers, along with a sister branch for women; Pope Pius VII approved both in 1817. He also founded colleges and served as vicar general in several dioceses. He died in Paris on 27 March 1837. His cause for beatification has been introduced in Rome.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://encyclopedia.com/religion/encyclopedias-almanacs-transcripts-and-maps/coudrin-pierre-marie-joseph","https://www.newadvent.org/cathen/13308a.htm","https://www.ssccpicpus.com/en/news/feast-of-the-good-father"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-peter-coudrin'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Pierre Coudrin, SSCC was a French religious priest. He was%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Peter of Sebaste, a bishop of Sebaste in Armenia, was the youngest child of Basil and Emmelia of Caesarea in Cappadocia and the brother of Macrina, Basil the Great and Gregory of Nyssa. Born about 340, he lived as a solitary ascetic and supported the monastic community of his mother and sister. His brother Basil ordained him a priest. With his brothers he opposed the Arian heresy. Raised to the see of Sebaste around 380 to 381, he attended the Council of Constantinople in 381 as a bishop. He died in 391 and was afterward honoured as a saint. The Roman Martyrology names him on 9 January as a bishop and brother of Saint Basil the Great.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/11773c.htm","https://roman-martyrology.brandt.id.au/martyrs/01-09.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-peter-of-sebaste'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Peter of Sebaste was a bishop, taking his usual name from%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Philemon, a disciple of Saint Paul and a martyr, was a Christian of Colossae in Phrygia. Paul addressed to him the short Epistle to Philemon, greeting him as a fellow worker, together with Apphia and Archippus and the church that met in his house. In it Paul pleads for Onesimus, a runaway servant whom he had won to the faith in prison, asking Philemon to receive him no longer as a servant but as a beloved brother. According to the Roman Martyrology, in the reign of Nero Philemon and Apphia were seized when pagans attacked the church during a festival of Diana, scourged, and stoned to death. Their feast is 22 November.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.drbo.org/chapter/64001.htm","https://roman-martyrology.brandt.id.au/martyrs/11-22.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-philemon'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Philemon was an early Christian in Asia Minor who was the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Piatus, called Piat or Piaton, a priest and martyr, came from Rome to Gaul with Blessed Quintinus and their companions to preach the Gospel. The Catholic Encyclopedia says he evangelized Tournai in the later third century; some writers call him its first bishop, but this cannot be proved. He died a martyr toward the end of that century, when the emperor Maximian renewed the persecutions. Butler''s Lives records that he seems to have been tormented at Tournai and to have finished his martyrdom at Seclin. The Roman Martyrology names him on 1 October as priest and martyr at Tournai. He is patron of Tournai and Seclin.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/14798a.htm","https://roman-martyrology.brandt.id.au/martyrs/10-01.html","https://www.newadvent.org/cathen/03209c.htm","https://www.ecatholic2000.com/butler/vol10/october3.shtml"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-piatus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Piatus of Tournai was a Belgian saint. He was a native of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Quirinus of Malmedy, a martyr, is venerated at Malmedy, in the Ardennes region. According to the legend preserved in the Catholic Encyclopedia, he was put to death with a companion, Nicasius, in the Vexin, the district around the Seine northwest of Paris. The same article states plainly that no trustworthy historical reports of him exist, so the date and circumstances of his death are unknown. His relics were carried to the abbey church of Malmedy at the beginning of the ninth century, and his cult there grew from that translation. His feast is kept on 11 October, when the Roman Martyrology names the martyrs of the Vexin, among them Nicasius and the priest Quirinus.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/12615a.htm","https://roman-martyrology.brandt.id.au/martyrs/10-11.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-quirinus-of-malmedy'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Nicasius, Quirinus, Scubiculus, and Pientia were venerated%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Rictrude, an abbess and widow, was born in Gascony in 614 into a noble family. She married Adalbald, a lord at the Frankish court, who was murdered while returning from his Flemish estates. Freed from the world, she placed herself under the direction of Saint Amand and received the veil from him. On her estate at Marchiennes she founded a monastery for nuns and governed it for forty years, refusing the king''s attempt to make her marry again. She lived in great austerity of fasting, vigils and prayer. Four of her children are venerated as saints: Mauront, Clotsenda, Eusebia and Adalsenda. She died on 12 May 688, and a life of her was written by Hucbald in 907.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://ecatholic2000.com/butler/vol5/may49.shtml","https://www.newadvent.org/cathen/03209c.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-rictrude'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Rictrude was a saint and abbess of Marchiennes Abbey, in%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Rufus and Carpophorus were Christian martyrs who suffered at Capua in Campania. The Roman Martyrology records that they were put to death under the emperors Diocletian and Maximian, during the great persecution at the start of the fourth century, and keeps their memory on 27 August. The Catholic Encyclopedia notes that the martyrs of Capua named Rufus are recorded under that date, and one of them died with a companion, it reports, in the persecution of Diocletian, though that source gives the companion''s name as Carponius. The two are known chiefly through the martyrologies, and nothing further about their lives is recorded in the sources consulted. Their cult is ancient.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/08-27.html","https://www.newadvent.org/cathen/13222b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-rufus-and-carpophorus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'There are several saints named Rufus, of which the Roman%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Salonius, a bishop of Geneva, was a son of Saint Eucherius, who became bishop of Lyon and dedicated to him his Instructiones. He appears as bishop of Geneva by the year 440 and took part in the councils of Orange in 441, Vaison in 442, and Arles about 455. Two short commentaries, on the Proverbs of Solomon and on Ecclesiastes, are thought to be his; they were printed in the Patrologia Latina under the name of an otherwise unknown Salonius of Vienne. The sources consulted give no more about his life or death. A later Salonius II, bishop of Geneva, is a different man known only from synods of 570 and 573.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/09040a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-salonius'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Salonius known as Salonius of Geneva was a confessor and%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Stephen of Muret, also called Stephen of Thiers, a hermit, abbot and founder, was born about 1045, the son of the viscount of Thiers in Auvergne. By tradition he went as a boy to Italy, was educated by the archbishop of Benevento, and, inspired by the solitary monks he saw there, returned to France to live as a hermit at Muret near Limoges. The Catholic Encyclopedia warns that this traditional account cannot be fully sustained. He is certainly regarded as founder of the Order of Grandmont, though he did little to organise his disciples beyond the example of his holy life. He died at Muret on 8 February 1124 and was canonized by Pope Clement III in 1189. His feast is 8 February.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/14291b.htm","https://www.newadvent.org/cathen/04018a.htm","https://roman-martyrology.brandt.id.au/martyrs/02-08.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-stephen-of-muret'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Stephen of Muret (French: Étienne de Muret) (1045 – 8%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'The 21 Coptic Martyrs of Libya were Christian men, twenty Egyptians and one man from Ghana, taken captive and beheaded by Islamic State militants on a beach in Libya on 15 February 2015. A video released by the group showed them praying as they died. On 11 May 2023, meeting the Coptic Orthodox Pope Tawadros II at the Vatican, Pope Francis announced that the 21 would be inscribed in the Roman Martyrology as a sign of the spiritual communion uniting the two Churches, and called their blood a seed of unity for all followers of Christ. The Coptic Orthodox Church keeps their feast on 15 February.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://vaticannews.va/en/pope/news/2023-05/pope-francis-tawadros-ii-coptic-orthodox-martyrs-egypt.html","https://www.usccb.org/news/2023/united-prayer-pope-adds-coptic-orthodox-martyrs-catholic-calendar","https://www.ewtnnews.com/vatican/pope-francis-adds-coptic-orthodox-martyrs-to-liturgical-book-of-saints"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-2015-kidnapping-and-beheading-of-copts-in-libya'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'The 21 Coptic Christian Martyrs of Libya are Christian%';

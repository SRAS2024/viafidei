-- @idempotent-recoverable
--
-- 41 saints' biographies in the editors' own words, from the Church's own pages.
--
-- WHY: these biographies were taken from Wikipedia: quoted word for word (the page ended
-- "Text from Wikipedia (...), CC BY-SA 4.0") or closely reworded from it (migration 0086). Each is now new text written only from the Holy
-- See's homilies and biographies, the Dicastery for the Causes of Saints, and the saint's
-- own institute or diocese; facts found only in the Wikipedia text are left out. The
-- record of each text and the pages its facts come from is
-- src/lib/content-shared/original-texts/saints.ts (kept equal to this file by
-- tests/db/original-saint-biographies-migration.test.ts). provenance "original" ends the
-- Wikipedia credit line; Wikipedia leaves the citations; the Wikidata entity stays (the
-- import matches on it). The saint keeps the type it is filed by: the repair sweep does
-- not re-derive the type of an original biography (frozenSaintType in saint-repair.ts),
-- and still reads the article through Wikidata's sitelink for its stage check.
-- Titles, feasts and patronages are not changed here.
-- The version goes up by one, so the app API's change feed and ETags see the change.
--
-- Deploy safety: one targeted update per saint, no schema change. Safe to run again: a row
-- changes only while it still holds the Wikipedia-derived text (its opening words, and
-- provenance "wikipedia", "rewritten" or none); afterwards the guard no longer matches.
SET LOCAL lock_timeout = '5s';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Basil of Ancyra, a priest and martyr of the church of Ancyra in Galatia, was a vigorous defender of the Catholic faith. He opposed the Arians in the time of the emperor Constantius, and when Julian the Apostate came to power he went from place to place urging Christians not to take part in pagan sacrifices. He was seized after praying aloud as pagans made an offering, and the governor had him tortured. The 1916 Roman Martyrology records that he died after grievous torments under Julian, whose reign the Catholic Encyclopedia dates to 361-63.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/fathers/26025.htm","https://www.newadvent.org/cathen/11703a.htm","https://roman-martyrology.brandt.id.au/martyrs/03-22.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-basil-of-ancyra'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A Christian martyr, Basil of Ancyra was killed while Julian%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Concordius of Spoleto was a priest and martyr of the city of Spoleto in Umbria. The 1916 Roman Martyrology says he suffered under the emperor Antoninus: he was struck with clubs, tortured, and kept in prison for a long time, where an angel came to him. In the end he was put to death by the sword. The 1916 Roman Martyrology commemorates him on 1 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/01-01.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-concordius-of-spoleto'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Concordius of Spoleto is a Christian saint and martyr from%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Fulgentius of Ruspe, a bishop in Roman Africa, was born at Telepte in Byzacena. He first served as a tax official, then became a monk and abbot and was ordained priest. In 508 he was consecrated bishop of Ruspe, against his own wishes. Because he defended the Catholic faith against the Arians, the Vandal king Thrasimund banished him to Sardinia, where he set up a monastery. He came home in 523 when Hilderic gave the African Church its freedom, and he died on 1 January 533. The 1916 Roman Martyrology keeps his memory on that day and praises his holiness and eloquence.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/06316a.htm","https://roman-martyrology.brandt.id.au/martyrs/01-01.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-fulgentius-of-ruspe'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Fabius Claudius Gordianus Fulgentius, known also as%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Giuseppe Maria Tomasi, a priest of the Theatine order and a cardinal, was born on 12 September 1649 at Licata in Sicily. A nobleman by birth, he gave up his inheritance, professed vows as a Theatine in 1666 and was ordained priest in 1673. He became a scholar of the liturgy and worked to help ordinary believers share in worship. Pope Clement XI made him a cardinal on 18 May 1712, and he accepted only out of obedience to the pope. He died in Rome on 1 January 1713. Pope Pius VII beatified him on 29 September 1803, and Pope John Paul II canonized him on 12 October 1986.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/giuseppe-maria-tomasi.html","https://www.vatican.va/content/john-paul-ii/it/homilies/1986/documents/hf_jp-ii_hom_19861012_beato-tomasi.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-giuseppe-maria-tomasi'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Known as the "Saint Duke", Joseph Mary Tomasi was a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Justin of Chieti, a bishop of Chieti in the Abruzzo, is honoured as the first bishop of that city. The cathedral of Chieti is dedicated to him. The 1916 Roman Martyrology marks his heavenly birthday on 1 January and describes him as illustrious for holiness of life and for miracles.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/03659a.htm","https://roman-martyrology.brandt.id.au/martyrs/01-01.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-justin-of-chieti'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Justin of Chieti is honored as one of the early%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Ugolino da Gualdo Cattaneo, an Augustinian hermit and prior, is venerated as a blessed. He lived for a long time at the hermitage of Saint John near Bevagna. In 1258 the people of Gualdo gave his hermit community an abandoned monastery, which became Augustinian, and he was chosen its first prior. He died there on 1 January 1260. His body was laid in the church of Saint Augustine and later moved to the church of Saints Anthony and Antoninus. His cult was approved on 12 March 1919.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.midwestaugustinians.org/bl-hugh-of-gualdo-cattaneo","https://encyclopedia.com/religion/encyclopedias-almanacs-transcripts-and-maps/hugolino-gualdo-cattaneo-bl"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-ugolino-da-gualdo-cattaneo'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'An Italian Roman Catholic, Ugolino da Gualdo Cattaneo was a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Valentin Paquay, a priest of the Order of Friars Minor, was born at Tongeren in Belgium on 17 November 1828 and was ordained at Liège on 10 June 1854. As a priest he gave long hours to the confessional, bringing sinners back to God and reminding them of his forgiveness. He placed the Eucharist at the heart of his priestly life and urged the faithful to receive communion often. He died at Hasselt on 1 January 1905. Pope Paul VI recognised his heroic virtues on 4 May 1970, and Pope John Paul II beatified him on 9 November 2003.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/valentin-paquay.html","https://www.vatican.va/content/john-paul-ii/en/homilies/2003/documents/hf_jp-ii_hom_20031109_beatifications.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-valentinus-paquay'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Johannes Ludovicus Paquay, who also bore the name%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Vincent Strambi, a Passionist priest and bishop of Macerata and Tolentino, was born at Civitavecchia on 1 January 1745. He professed vows as a Passionist in 1769 and served the congregation as postulator general from 1792. Appointed bishop on 5 July 1801, he governed his dioceses in a holy way, built a new seminary, supported the poor and promoted catechesis, and he is remembered for saying that the poor are his masters. Because he refused the oath of loyalty to Napoleon he was sent to Novara and later to Milan. Pope Pius XI beatified him on 26 April 1925, and Pope Pius XII canonized him on 11 June 1950.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/vincenzo-maria-strambi.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-vincent-strambi'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Vincenzo Strambi, CP, was an Italian Catholic prelate and a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'William of Volpiano, a monk and abbot, was born in 962 on an island in Lake Orta in Piedmont. He was given as a boy to the Benedictine monastery of Locedia and went to Cluny in 987. In 988 he was sent to reform a priory near Avignon, and in 990 he became abbot of Saint-Bénigne at Dijon and was ordained priest. He brought Cluny''s discipline to monasteries in Normandy, Burgundy and Lorraine, eventually ruling over forty houses, and he built a Romanesque church at Dijon between 1001 and 1018. He died at Fécamp on 1 January 1031. The Catholic Encyclopedia notes he was never formally canonized but is honoured as a saint in some places.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/15630a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-william-of-volpiano'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint William of Volpiano was a monastic reformer and%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Zdislava of Lemberk, a laywoman, wife, mother and Dominican tertiary, was born in Moravia and lived in northern Bohemia in the thirteenth century. She married Havel, lord of Lemberk, and bore four children. She was known for her generosity, above all in caring for the sick, and she and her husband supported the Dominicans, including the founding of a convent at Jablonné, where she was buried after her death in 1252. Pope Pius X beatified her on 28 August 1907. Pope John Paul II canonized her on 21 May 1995 at Olomouc, holding her up as a model of marital fidelity and family life open to God.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/zdislava-di-lembert.html","https://www.vatican.va/content/john-paul-ii/it/homilies/1995/documents/hf_jp-ii_hom_19950521_canonizzaz-olomouc.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-zdislava-of-lemberk'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Zdislava Berka, TOSD, was a Czech philanthropist and%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Guillaume Repin, a priest and martyr of the diocese of Angers, was guillotined at Angers during the French Revolution, in 1794. As priests, Repin and the other clergy among them refused an oath judged schismatic; in Repin''s own phrase, the martyrs wished to keep their faith and their religion. Pope John Paul II described the martyrs of Angers as loyal to the Church, to the Mass and to devotion to Mary. The same pope beatified Guillaume Repin and his ninety-eight companions in Saint Peter''s Basilica on 19 February 1984. His memory is kept on 2 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://nominis.cef.fr/contenus/saint/5516/Bienheureux-Guillaume-Repin.html","https://www.vatican.va/content/john-paul-ii/fr/homilies/1984/documents/hf_jp-ii_hom_19840219_beatificazione-repin-mazzucconi.html","https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_list_blesseds-jp-ii_en.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-guillaume-repin'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Pope John Paul II beatified the French priest and martyr%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Mainchín, also called Munchin, a bishop and abbot of Irish tradition, is honoured as patron of the diocese and city of Limerick. According to tradition he came from the Dál Cais people and was taught by Saint Mac Creiche, and he is said to have founded the church of Limerick. A king of Dál Cais is said to have granted him the island of Inis Sibtonn, where he built a church and a flourishing community. Writers disagree about where he came from and when he became linked with Limerick, placing him in the later sixth century or in the seventh. The present Roman Martyrology commemorates him at Limerick on 2 January, venerated as bishop.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.catholicireland.net/saintoftheday/st-munchin-mainchin-c7th-century/","https://gcatholic.org/saints/data/martyrology2004-1a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-mainchin-of-limerick'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Mainchín mac Setnai (anglicised also as Munchin) is%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Marie-Anne Blondin, a nun and founder of the Sisters of Saint Anne, was born on 18 April 1809 at Terrebonne in Quebec to a farming family. Still unable to read at 22, she worked as a domestic at the convent of the Congregation of Notre-Dame in her village, and a year later became a boarder there to learn to read and write. She worked as a teacher at Vaudreuil, and in 1848 proposed to Bishop Bourget a congregation to teach poor rural children. The Sisters of Saint Anne began at Vaudreuil on 8 September 1850, with her as first superior. She was later asked to resign and spent her last years in hidden, humble work. She died at Lachine on 2 January 1890 and was beatified by Pope John Paul II on 29 April 2001.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_20010429_blondin_en.html","https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_list_blesseds-jp-ii_en.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-maria-anna-blondin'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Marie Anne Blondin, SSA, a Canadian Catholic teacher,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Silvester of Troina, a Basilian monk and later a hermit in Sicily, was born at Troina to devout parents. He became a monk at the monastery of Saint Michael the Archangel near the town and was known for severe fasting and prayer. The lessons for his feast, given in the Acta Sanctorum, say that when the monks wished to make him abbot he fled to a nearby forest and lived as a hermit. He is said to have restored the health of a king''s son at Palermo. The Acta Sanctorum places his death in 1185, though dates vary. The present Roman Martyrology commemorates him at Troina on 2 January as an abbot who followed the discipline of the Eastern Fathers, and earlier writers credit Pope Julius III with permitting his veneration.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://actasanctorum.org/january/day-02/silvester.html","https://gcatholic.org/saints/data/martyrology2004-1a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-silvester-of-troina'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A Basilian monk, Silvester of Troina first joined the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Stephana de Quinzanis, a nun and Dominican tertiary, entered the Third Order of Saint Dominic at fifteen. Her sources report visions from childhood and the stigmata, along with gifts of prophecy and healing, and she was said to foretell her own death. She gathered a community of tertiary sisters at Soncino and served as its first superior. She died at Soncino of natural causes on 2 January 1530. Pope Benedict XIV beatified her on 14 December 1740.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://dominicansistersopmalta.wordpress.com/blessed-stefana-quinzani/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-stephana-de-quinzanis'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Stephana de Quinzanis, TOSD, an Italian, belonged as a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Anterus, a pope and bishop of Rome, reigned from 21 November 235 until 3 January 236, about forty days. A Greek epitaph on his tomb suggests a Greek origin. The Liber Pontificalis says he was martyred for having the acts of the martyrs collected and kept in the Roman Church''s archives, but the Catholic Encyclopedia notes that scholars do not regard this as well supported. He was buried in the papal crypt of the cemetery of Saint Callistus, where De Rossi found his tomb in 1854. The 1916 Roman Martyrology keeps his memory on 3 January, as one who suffered under Maximinus.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["http://newadvent.org/cathen/01553a.htm","https://roman-martyrology.brandt.id.au/martyrs/01-03.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-anterus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Pope Anterus (Latin: Anterus, Classical Greek: Ανθηρός,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Gordius, a centurion and martyr of Caesarea in Cappadocia, is remembered in the 1916 Roman Martyrology on 3 January. The Martyrology notes that a celebrated discourse in his praise survives, preached by Saint Basil the Great on his feast day. The Catholic Encyclopedia lists him among the principal saints of Caesarea, the great see of Cappadocia, together with Mamas and Julitta, whose praises Basil also spoke.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/01-03.html","https://www.newadvent.org/cathen/03133b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-gordius'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Gordius was a Christian soldier from Cappadocia who%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Kuriakose Elias Chavara, a priest and co-founder from Kerala in India, was born on 10 February 1805 at Kainakary. With Fathers Thomas Palackal and Thomas Porukara he began a religious house at Mannanam, with the first stone laid on 11 May 1831, from which came the Carmelites of Mary Immaculate. On 13 February 1866 he and Father Leopold Boccaro played a leading part in founding the first convent of sisters at Koonammavu. He died there on 3 January 1871. Pope John Paul II beatified him on 8 February 1986 at Kottayam, and Pope Francis canonized him on 23 November 2014 in Saint Peter''s Square. His feast is 3 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/kuriakose-elias-chavara-della-sacra-famiglia.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-kuriakose-elias-chavara'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Kuriakose Elias Chavara, CMI, was a priest,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Angela of Foligno, a Franciscan tertiary and mystic, was born at Foligno in 1248 into a wealthy family and married young. After a period of sinful living she was led to deep repentance, and the deaths of her husband and children turned her fully to God. Under her confessor Father Arnold she took the habit of the Third Order of Saint Francis, cared for the sick and lepers, and dictated her visions. She was called Teacher of Theologians. She died at Foligno on 4 January 1309. Pope Clement XI beatified her on 7 May 1701, and Pope Francis canonized her by equivalent means on 9 October 2013.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/angela-da-foligno.html","https://www.newadvent.org/cathen/01482a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-angela-of-foligno'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'An Italian Franciscan tertiary, Angela of Foligno became%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Ferréol, a bishop of Uzès in southern Gaul, was born at Narbonne, the son of a senator, and was raised by his uncle Roricius, bishop of Uzès. He was bishop from 553 to 581. He worked to convert the Jews of his diocese, and was sent into exile for three years through jealousy before being recalled. He founded a monastery at Uzès and wrote a rule for its monks. His holiness and reported miracles gave rise to his cult. The Church keeps his memory on 4 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://nominis.cef.fr/contenus/saint/367/Saint-Ferr%C3%A9ol.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-ferreol-of-uzes'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Ferréol (Ferreolus) of Uzès was a bishop of Uzès and%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Gregory, a bishop of Langres in Gaul, governed that see in the early sixth century, about 509 to 539 according to the Catholic Encyclopedia. He was the great-grandfather of Saint Gregory of Tours. Between about 506 and 540 a revelation showed him that a tomb honoured by local peasants held the remains of Saint Benignus, and he had a large basilica built over it. The 1916 Roman Martyrology keeps his memory on 4 January, calling him a bishop renowned for miracles.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["http://newadvent.org/cathen/08789c.htm","https://www.newadvent.org/cathen/04794b.htm","https://www.newadvent.org/cathen/07018b.htm","https://roman-martyrology.brandt.id.au/martyrs/01-04.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-gregory-of-langres'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Gregory of Autun, who is also named Gregory of Langres, was%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Manuel González García, a bishop first of Málaga and later of Palencia, was born in Seville on 25 February 1877 and ordained a priest there on 21 September 1901. At Huelva on 4 March 1910 he began the Work of the Three Marys and the Disciples of Saint John, centred on devotion to the Eucharist, and he later started the Diocesan Eucharistic Missionaries and the Eucharistic Missionaries of Nazareth. Named auxiliary of Málaga in December 1915, he became its diocesan bishop in 1920 and was appointed to Palencia on 5 August 1935. He died in Madrid on 4 January 1940. Pope John Paul II beatified him on 29 April 2001, and Pope Francis canonized him on 16 October 2016.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/manuel-gonzalez-garcia.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-manuel-gonzalez-garcia'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Manuel González García, a Spanish bishop in the Roman%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Pharaildis, also called Veerle, a virgin of Flanders and the patron saint of Ghent, lived in the eighth century. According to legend she was a daughter of Saint Amalberga of Maubeuge. She was married to a man named Guido, but she wished to remain a virgin and the marriage was childless. After his death she gave herself to a simple life of penance and prayer. She died about the year 750, and most of her relics are kept in Saint Bavo''s Cathedral in Ghent. Her cult is very old, with records from the ninth century, and her feast is kept on 4 January. Her surviving lives are legendary and were written after the eleventh century.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://kro-ncrv.nl/katholiek/encyclopedie/f/faraildis-van-gent","http://www.heiligen.net/heiligen/01/04/01-04-0750-faraildis.php"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-pharaildis'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Pharaildis, or Pharailde, was a Belgian virgin of the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Rigobert was a bishop of Reims who had earlier been abbot of the Benedictine monastery of Orbais. The present Roman Martyrology records that, against the canons, he was driven from his see by his godson Charles Martel, duke of the Franks, and that he ended his life in retirement and prayer on his estate at Gernicourt. He was exiled to Gascony for a time and, after returning, was permitted to celebrate the liturgy in the cathedral only occasionally. He died about 743, though one French source gives about 745. The Martyrology of 1916 lists him on 4 January as a bishop and confessor at Reims.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/01-04.html","https://nominis.cef.fr/contenus/saint/370/Saint-Rigobert-de-Reims.html","https://gcatholic.org/saints/data/martyrology2004-1a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-rigobert'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Rigobert, who began as a Benedictine monk and later headed%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'The seventy disciples were followers of Jesus, named in the Gospel of Luke, whom he appointed in addition to the Twelve and sent out ahead of him, two by two, to every town he meant to visit. He told them that the harvest was great and the workers few, and bade them pray the Lord of the harvest to send more. Some Greek manuscripts and the Vulgate give the number as seventy-two. When they came back rejoicing that even demons obeyed in his name, he told them to rejoice rather that their names were written in heaven. The Catholic Encyclopedia holds the later lists of their names to be unreliable. They are remembered here as a group.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/bible/luk010.htm","https://www.newadvent.org/cathen/05029a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-seventy-disciples'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'The seventy disciples, called the seventy apostles in the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Deogratias, a bishop of Carthage, was consecrated in the year 454 after the see had stood vacant for fourteen years under the Arian Vandal king Genseric. When the Vandals brought large numbers of captives from Italy and the islands to Africa, he sold the church''s gold and silver vessels to ransom as many as he could. He found them lodging and beds, provided for their needs, and in spite of his great age visited the sick every day, often by night. Worn out by these labours, he died in 457. The Roman Martyrology keeps his memory on 5 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.ecatholic2000.com/butler/vol3/march92.shtml","https://gcatholic.org/saints/data/martyrology2004-1a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-deogratias-de-carthage'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A Christian prelate and North African, Deogratias of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Gerlach, a hermit of Houthem near Valkenburg in the Netherlands, was born about 1100 and led a lawless youth. After the death of his wife he turned to God, and spent seven years in Rome and Jerusalem nursing the sick and doing penance. Returning home, he gave away his possessions and lived in a hollow oak, eating bread mixed with ash and walking to the church of Saint Servatius in Maastricht. He declined an offer to join the local monks. He died about 1170, and his grave became a place of pilgrimage. A Premonstratensian monastery was founded at the site in 1201. The present Roman Martyrology commemorates him as Saint Gerlach, hermit, on 5 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://daylesford.org/st-gerlach-of-houthem/","https://gcatholic.org/saints/data/martyrology2004-1a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-gerlach'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Gerlach was a Dutch hermit of the 12th century. Devotion to%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Maria Repetto, a nun of the Sisters of Our Lady of Refuge on Mount Calvary in Genoa, was born at Voltaggio. She entered the congregation at the age of twenty-two and spent about fifty years in religious life, serving the poor. She nursed the sick fearlessly during the severe cholera epidemics in Genoa and later became portress, giving counsel and spiritual guidance to many visitors of every class, who called her the holy nun. She died in 1890, smiling, with the words of the Regina caeli on her lips. Pope John Paul II beatified her on 4 October 1981, and her memorial is 5 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/maria-repetto.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-maria-repetto'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Of Italian origin, Maria Repetto was a professed religious%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Syncletica of Alexandria, a virgin and ascetic of the fourth century, came from a noble Christian family said to have settled in Alexandria from Macedonia. After her parents died she gave all she owned to the poor and lived in retreat, prayer and severe austerity until she was past eighty. Women gathered around her for guidance, and she is regarded as the beginner of women''s monastic life in the East. The Roman Martyrology of 1916 records on 5 January that her noble deeds were written down by Saint Athanasius.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/01-05.html","https://nominis.cef.fr/contenus/saint/5060/Sainte-Syncletique.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-syncletica-of-alexandria'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Living in 4th-century AD Roman Egypt, Syncletica of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Andrew Corsini, a Carmelite friar and bishop of Fiesole, was born in Florence on 30 November 1301 into the noble Corsini family. After a wild youth he was won to penance by words of his mother and entered the Carmelites, then studied at Paris and Avignon. Called the apostle of Florence, he was regarded as a prophet and wonder-worker. He accepted the see of Fiesole reluctantly, redoubled his austerities there, cared generously for the poor, and was sent as papal legate to Bologna to make peace between nobles and people. He died in 1373. Pope Eugene IV allowed his public cult on 21 April 1440, and Pope Urban VIII canonized him on 22 April 1629.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/01472d.htm","https://roman-martyrology.brandt.id.au/martyrs/02-04.html","https://www.causesanti.va/it/santi-e-beati/andrea-corsini.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-andrew-corsini'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Italian by birth, Andrea Corsini was a Catholic prelate and%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Charles of Sezze, a Franciscan of humble birth, worked in the fields from boyhood, and by his innocence and simple teaching drew shepherds and farm workers to himself. He longed to join the Franciscans, was admitted, and grew quickly in holiness, marked by purity, penance, long prayer before the Blessed Sacrament, kindness to the poor and a joyful welcome to all. He also hoped to carry the faith to distant lands. According to tradition, while adoring the Eucharist in a Roman church he saw a ray of light from the Host pierce his heart. He died peacefully in 1670. Pope John XXIII canonized him on 12 April 1959, together with Joaquina de Vedruna.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/john-xxiii/la/homilies/1959/documents/hf_j-xxiii_hom_19590412.html","https://www.vatican.va/content/john-xxiii/en/homilies/1959.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-charles-of-sezze'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Born Giancarlo Marchioni, Charles of Sezze was an Italian%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Juan de Ribera, archbishop of Valencia and patriarch of Antioch, was born in Seville in 1532, the son of the Duke of Alcalá. After studies at Salamanca he was ordained a priest, and in 1562 Pope Pius IV made him bishop of Badajoz. In 1568 Pope Pius V named him patriarch of Antioch and, two months later, archbishop of Valencia, where he served for forty-two years, held seven synods and laboured to reform the clergy. He founded the Real Colegio Seminario de Corpus Christi, a sign of his devotion to the Eucharist. He died in Valencia on 6 January 1611. Pope Pius VI beatified him in 1796, and Pope John XXIII canonized him on 12 June 1960.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/giovanni-de-ribera.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-juan-de-ribera'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Juan de Ribera held great influence under Philip III of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Canute Lavard, a Danish duke of Southern Jutland and a martyr, was appointed to that office by King Niels and became known for punishing robbers and keeping peace with the Wends, whose king he became in 1127. His kinsman Magnus killed him in Haraldsted Forest in 1131, and he was buried in the Benedictine monastery church at Ringsted. He was soon honoured as a saint, though the cult was at first disputed. Miracles at his grave led Pope Alexander III to canonize him in 1170. According to the Catholic Church in Denmark, his feast is kept on 7 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://gammel.katolsk.dk/katolsk-tro/dettrorkatolikkernep/helgener/danske-helgener","https://www.newadvent.org/cathen/05538b.htm","https://www.vatican.va/roman_curia/pontifical_academies/cult-martyrum/martiri/009.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-canute-lavard'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Knud (Canute Lavard) was a Danish prince who later%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Crispin of Pavia was a bishop and confessor of the city of Pavia in northern Italy. The 1916 Roman Martyrology commemorates him on 7 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/01-07.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-crispin-of-pavia'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Under Pope Leo I, in the 5th century, Crispin of Pavia was%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Lindalva Justo de Oliveira, a Brazilian sister of the Daughters of Charity and a martyr, was born on 20 October 1953 in Açu, in Rio Grande do Norte. She joined the Daughters of Charity in the Province of Recife and in 1991 was sent to the Dom Pedro II residence in Salvador, Bahia, to coordinate the care of sick and elderly men. On Good Friday, 9 April 1993, a sick resident killed her after she refused his sexual advances. She was beatified in Salvador on 2 December 2007 under Pope Benedict XVI.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/roman_curia/congregations/csaints/documents/rc_con_csaints_doc_20071202_beatif-lindalva_en.html","https://filles-de-la-charite.org/en/family/blessed-lindalva-justo-de-oliveira/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-lindalva-justo-de-oliveira'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Lindalva Justo de Oliveira, DC, a Brazilian Catholic, was a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Lucian of Antioch, a priest and martyr of the Church of Antioch, was known for his learning and eloquence and led the theological school there. He promoted a close reading of Scripture and revised the Greek text of the Old Testament against the Hebrew. Arrested in the persecution of Maximinus Daza, he was taken to Nicomedia and put to death there for confessing Christ on 7 January 312. He was buried at Helenopolis in Bithynia. The 1916 Roman Martyrology honours him as a martyr on 7 January and recalls that Saint John Chrysostom praised him.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/09409a.htm","https://roman-martyrology.brandt.id.au/martyrs/01-07.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-lucian-of-antioch'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Known as Lucian the Martyr, Lucian of Antioch was a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Valentin of Raetia, a missionary bishop in the Roman province of Raetia, is the principal patron of the Diocese of Passau. Little is known of his life. The chief source, the Life of Severinus by Abbot Eugippius, written in 511, mentions him, and his work probably falls between about 430 and 450. His place of see is unknown, though he may have laboured for a time around Passau. Eugippius mentions a yearly service for him on 7 January, which the diocese takes as the day of his death. Duke Tassilo III had his relics brought to Passau, where he is honoured today.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.bistum-passau.de/spiritualitaet-glaube/hochfeste-heilige/heiliger-valentin"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-valentin-von-ratien'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Valentine of Passau, a hermit, monk, abbot and bishop, is%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Claudius Apollinaris, a bishop of Hierapolis in Phrygia in the second century, wrote in defence of the Christian faith. He argued against the heresies of his day and left books against the Jews, the pagans and on truth, none of which survive. In 177 he addressed an apology to the emperor Marcus Aurelius, appealing to the emperor''s own experience of the so-called Thundering Legion. The 1916 Roman Martyrology commemorates him on 8 January as a bishop conspicuous for holiness and learning under Marcus Antoninus Verus. The exact date of his death is unknown.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/01617b.htm","https://roman-martyrology.brandt.id.au/martyrs/01-08.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-apollinaris-claudius'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Apollinaris Claudius was a Christian leader and%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Erhard of Regensburg, a bishop and missionary born in Ireland, worked on the Continent in the seventh century. He is probably the same man as the Abbot Erhard of Ebersheimmunster named in a charter of 684. He met the hermit Hildulf in the Vosges and is said to have baptized Odilia, who was blind from birth and received her sight, and to have reconciled her with her father, Duke Attich. At Regensburg he established the nunnery of Niedermünster, where he was buried. On 7 October 1052 Pope Leo IX is recorded as raising his relics together with Saint Wolfgang''s, then equivalent to canonization, although the Regensburg documents mention only Wolfgang''s. His feast is 8 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/05518a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-erhard-of-regensburg'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Erhard of Regensburg served in the 7th century as%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Gudula, a virgin of Brabant, was born in the seventh century to Witger and Amalberga, who is also venerated as a saint. Her brother Emebert became bishop of Cambrai. According to her legend, she was devout from childhood and went to church at Moorzeele before dawn, and when a demon put out her lantern, God relit it. She died at the start of the eighth century and was buried at Ham. Her relics were moved to Moorzeele and, between 977 and 988, to Brussels, where she is a chief patroness. Her feast is 8 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/07056b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-gudula'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Gudula of Brabant, also called Saint Gudula, is a Christian%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Lawrence Giustiniani, a bishop and the first patriarch of Venice, was born in 1381 into a noble Venetian family and shaped by his devout mother. Around 1400 he entered the Canons Regular of Saint Augustine on the island of Alga, where he was later ordained a priest. He became prior and then head of the congregation. In 1433 Pope Eugene IV made him bishop of Castello, and in 1451 Pope Nicholas V transferred the patriarchate to Venice with him as its first patriarch. He wrote ascetical works and died on 8 January 1456. Pope Clement VII ratified his beatification on 7 October 1524, and Pope Alexander VIII canonized him in 1690.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/09091a.htm","https://roman-martyrology.brandt.id.au/martyrs/01-08.html","https://www.causesanti.va/it/santi-e-beati/lorenzo-giustiniani.html","https://www.vaticannews.va/en/saints/01/08.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-lawrence-giustiniani'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A Venetian Catholic priest and bishop, Lawrence Justinian%';

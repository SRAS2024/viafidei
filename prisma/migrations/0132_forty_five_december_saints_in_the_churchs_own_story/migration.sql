-- @idempotent-recoverable
--
-- 45 saints' biographies in the editors' own words, from the Church's own pages.
--
-- WHY: these biographies were taken from Wikipedia: quoted word for word (the page ended
-- "Text from Wikipedia (...), CC BY-SA 4.0") or closely reworded from it (migration 0086). Each is now new text written only from the Holy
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
-- changes only while it still holds the Wikipedia-derived text (its opening words, and
-- provenance "wikipedia", "rewritten" or none); afterwards the guard no longer matches.
SET LOCAL lock_timeout = '5s';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Philip Rinaldi, a Salesian priest, was born at Lu Monferrato on 28 May 1856 and ordained in 1882. He served as novice master, then from 1892 to 1901 as superior of the Salesian works in Spain, and later directed the oratory of the Daughters of Mary Help of Christians in Turin, from which the lay Volunteers of Don Bosco grew. In 1921 he was elected the third successor of Saint John Bosco. He encouraged missionary zeal and the wider Salesian Family. He died in Turin in 1931. Pope John Paul II beatified him on 29 April 1990, and his memorial is kept on 5 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/filippo-rinaldi.html","https://www.vatican.va/content/john-paul-ii/es/homilies/1990/documents/hf_jp-ii_hom_19900429_dodici-beatificazioni.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-philipp-rinaldi'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Filippo Rinaldi, an Italian Roman Catholic priest, took%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Sabas, an abbot born about 439 near Caesarea in Cappadocia, became one of the great monastic leaders of Palestine. He entered a monastery as a boy, came to Jerusalem in 456, and lived five years in a cave as a disciple of Euthymius. In 483 he founded the laura of Mar Saba in the gorge of the Kidron. Ordained a priest in 491, he was made archimandrite over the monasteries of Palestine in 494. He opposed the Monophysites and Origenists and appealed in person to the emperors Anastasius and Justinian. He died on 5 December 532. The Roman Martyrology keeps his feast that day and praises his defence of the faith against the foes of Chalcedon.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/13286b.htm","https://roman-martyrology.brandt.id.au/martyrs/12-05.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-savvas-the-sanctified'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Sabas (439–532) was a saint, grazer, priest and monk, a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Abraham of Cratia, a monk and abbot, was born at Emesa in Syria and left it when Persian raids made life there unsafe. He went to Constantinople and was called to a monastery newly founded at Cratia in Bithynia, today Gerede, which he governed for ten years. He then withdrew to Palestine and lived at the monastery of Saint Sabas near Jerusalem, where he upheld the teaching of the councils that Christ is true God and true man. His Life was written by Cyril of Scythopolis, whom a scholarly catalogue at Oxford reports as describing him as an ascetic in Palestine and bishop of Cratia. His memory is kept on 6 December as a local feast.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://nominis.cef.fr/contenus/saint/9447/Saint-Abraamios.html","https://portal.sds.ox.ac.uk/articles/online_resource/E06771_In_555_557_Cyril_of_Scythopolis_composes_the_Life_of_Abraamios_ascetic_in_Palestine_and_bishop_of_Krateia_in_northern_Asia_Minor_S01673_recounting_his_life_as_a_miracle_working_ascetic_Written_in_Greek_in_Palestine_/13907342"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-abraham-of-cratia'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Abraham of Cratia (also spelled Krateia), a Christian monk,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Aemilian, a physician of Africa and a martyr, suffered under the Arian Vandal king Hunneric, who succeeded to the throne in 477 and persecuted the Catholics cruelly. After an edict of 484 abolished Catholic worship, gave church property to the Arians and sent bishops and clergy into exile, many believers were tortured. The Roman Martyrology names Aemilian on 6 December among those who confessed Christ in these sufferings, together with Dionysia, Dativa, Leontia, Tertius, Boniface and others. The young Majoricus, Dionysia''s son, also died in these sufferings. Little else is recorded of Aemilian himself, and the Church honours him with his companions as a witness of the faith in Vandal Africa.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/12-06.html","https://www.newadvent.org/cathen/15268b.htm","https://www.newadvent.org/cathen/01191a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-aemilianus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A physician, confessor and martyr, Saint Aemilianus%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Asella, a consecrated virgin of Rome and sister of Marcella, is known chiefly from a letter of Saint Jerome. Her parents dedicated her to God before she was born, and Jerome says she was consecrated at about ten years old. She lived in a small cell, fasted often, took only bread, salt and cold water, slept on the ground, worked with her hands, prayed and sang psalms, and rarely went out or spoke with men. Jerome holds her up as a model for virgins, widows, wives and even bishops. The Roman Martyrology says she lived to old age in fasting and prayer, and keeps her memory on 6 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/fathers/3001024.htm","https://roman-martyrology.brandt.id.au/martyrs/12-06.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-asella-of-rome'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Asella, who is also called Osella and Ocella, was a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Dionysia, Dativa, Leontia, Tertius, Aemilian, Boniface, Majoricus and Servus were Catholic martyrs of Africa who suffered under the Arian Vandal king Hunneric, whose persecution grew fiercer after his edict of 484. The Roman Martyrology names Dionysia, Dativa and Leontia with Tertius, a religious, Aemilian, a physician, and Boniface, among those tortured for the faith. Majoricus, Dionysia''s young son, was frightened under torture until his mother''s look and words strengthened him, and he died in his sufferings; she buried him in her house and often prayed at his tomb. Servus, martyred at Tuburbum, endured beatings and being dropped onto flints. The Church remembers the group on 6 December and Servus on 7 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/12-06.html","https://roman-martyrology.brandt.id.au/martyrs/12-07.html","https://www.newadvent.org/cathen/01191a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-denise-dativa-leontia-tertius-emilianus-boniface-majoricus-and-servus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'The Catholic Church venerates Denise, Dativa, Leontia,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Buite, an abbot of the sixth century, is venerated in Ireland and Scotland. The French bishops'' directory of saints says he was born in Scotland and founded the abbey of Monasterboice, in Irish Mainistir Bhuithe, meaning the monastery of Buite. He is also said to have ruled a monastery in Scotland, among the oldest places of prayer there, which later took his name as Carbuddo and is now called Kirkbuddo. The same source admits that little is known of his life beyond these traditions. His feast is kept on 7 December as a local commemoration, and Monasterboice remains the place most closely linked with his memory.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://nominis.cef.fr/contenus/saint/9498/Saint-Buite.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-buite'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Buíte, an Irish monastic of the sixth century, was likewise%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Burgundofara, known as Fara, was an abbess of Evoriac, now Faremoutiers, in the diocese of Meaux in Gaul. She was the sister of Saint Faro, bishop of Meaux from 626 to 672, who built the monastery of the Holy Cross in his city. Her Life was written by Jonas of Bobbio, who, the Catholic Encyclopedia notes, chiefly records miracles said to have occurred while she ruled at Evoriac. The Roman Martyrology names her as a virgin of the Meaux diocese and keeps her memory on 7 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/08498a.htm","https://www.newadvent.org/cathen/10098a.htm","https://roman-martyrology.brandt.id.au/martyrs/12-07.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-burgundofara'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A virgin, abbess and saint, Burgundofara was also known as%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Gerbold, also called Gerbaud, a Benedictine monk and bishop of Bayeux, lived at the end of the seventh century. Tradition holds that he founded the abbey of Livry in Normandy before he was chosen bishop. He is counted as the eleventh bishop of Bayeux and is said to have died about 690. His life is wrapped in legend. For centuries he was invoked as a healer of intestinal illness, especially at Caen and in the marshy district of Venoix, where dysentery was common, and the sickness was once called the evil of Saint Gerbold. His feast on 7 December is observed locally.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://nominis.cef.fr/contenus/saint/9487/Saint-Gerbold.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-gerbold'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'The Catholic Church honours Saint Gerbold, a French bishop,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Maria Giuseppa Rossello, a religious sister and founder of the Daughters of Our Lady of Mercy, was born Benedetta Rossello at Albissola Marina near Savona on 27 May 1811. She began her institute in Savona on 10 August 1837, and its first clothing ceremony took place on 22 October of that year. She died at the mother house in Savona on 7 December 1880. Pope Pius XI beatified her on 6 November 1938, and Pope Pius XII canonized her on 12 June 1949 in Saint Peter''s Basilica. Her liturgical feast is kept on 7 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/maria-giuseppa-rossello.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-maria-josepha-rossello'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Maria Giuseppa Rossello, an Italian religious sister, was%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Eucharius, the first bishop of Trier, is honoured as a missionary to Gaul, though the details come from an old legend. According to it, he was one of the seventy-two disciples of Christ and was sent by Saint Peter with Valerius and Maternus to preach the Gospel; the three came to Trier, which he made his see. The Catholic Encyclopedia judges that the story is medieval and that Christianity probably reached Gaul about 250 or later, placing him in the later third century. He is said to have governed about twenty-five years, died on 8 December, and been buried in the church of Saint John outside the city. The Roman Martyrology keeps his feast on that day.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/05594a.htm","https://roman-martyrology.brandt.id.au/martyrs/12-08.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-eucharius'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Eucharius lived during the latter half of the 3rd%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Eutychian, a pope and bishop of Rome, governed the Church from January 275 until 7 December 283, succeeding Pope Felix I. Little is known of his pontificate, and the works the Liber Pontificalis assigns to him are doubtful. The Roman Martyrology names him on 8 December and says he buried 342 martyrs with his own hands and was himself crowned with martyrdom under Numerian. The Catholic Encyclopedia judges that he probably did not die a martyr, because the fourth-century Roman calendar lists him among the bishops. He was buried in the papal chapel of the Catacomb of Callistus, where part of his Greek epitaph has been found.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/05638a.htm","https://roman-martyrology.brandt.id.au/martyrs/12-08.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-eutychian'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Pope Eutychian, or Eutychianus, was Rome''s bishop starting%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Narcisa de Jesús Martillo Morán, a lay woman and seamstress from Ecuador, was born in 1832 at Nobol, in Daule, the sixth of nine children. Her mother died when she was a child, and after her father''s death in 1852 she lived in Guayaquil, where she sewed for a living, helped the poor and the sick, and served as a catechist. In June 1868 she moved to Lima and lived as a lay resident at the Dominican convent of Patrocinio. She died there in December 1869. Pope John Paul II beatified her on 25 October 1992, and Pope Benedict XVI canonized her on 12 October 2008.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/saints/2008/ns_lit_doc_20081012_narcisa_en.html","https://www.vatican.va/content/benedict-xvi/en/homilies/2008/documents/hf_ben-xvi_hom_20081012_canonizzazioni.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-narcisa-de-jesus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Narcisa de Jesús Martillo Morán, from Ecuador, was a virgin%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Bernard Mary of Jesus, born Cesare Silvestrelli, a Passionist priest and religious superior, was born in Rome on 7 November 1831. He was ordained a priest on 22 December 1855. He trained novices and young religious, served as rector of the Scala Santa retreat, and from 1878 led the Passionists as Superior General for nearly twenty-five years. He declined a cardinalate. He was known for prayer, devotion to the Eucharist and to Mary, poverty and humility. He died at Moricone on 9 December 1911. Pope John Paul II beatified him on 16 October 1988, and his feast is 9 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/john-paul-ii/la/apost_letters/1988/documents/hf_jp-ii_apl_19881016_quicumque-voluerit.html","https://passionist.org/blessed-bernard-mary-of-jesus-c-p-1831-1911"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-bernard-mary-of-jesus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Born Cesare Silvestrelli, Bernardo Maria di Gesù was an%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Budoc, a bishop and teacher in early Brittany, was master of the school on the island of Lavret, off the Breton coast, where Saint Guénolé was raised from childhood as his disciple. The ninth-century Life of Guénolé by Gurdisten, the main source, describes him as a learned and upright man and one of the firm pillars of the Church. The Diocese of Quimper lists him as a bishop and keeps his feast on 9 December. He belongs to the time when monastic life was spreading in Brittany. His name is still borne by several parish churches in Finistère, including Beuzec-Cap-Sizun and Porspoder.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.diocese-quimper.fr/les-saints/saint-budoc/","https://www.newadvent.org/cathen/12771b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-budoc'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Budoc of Dol, a monk of Brittany in the 5th century and%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Fulton John Sheen, a priest, bishop of Rochester in New York and later a titular archbishop, was born on 8 May 1895 in El Paso, Illinois. He was ordained a priest in 1919, led the Diocese of Rochester from 1951 to 1969, and in 1969 Pope Paul VI named him titular archbishop of Newport. He died in New York on 9 December 1979. Pope Benedict XVI declared him Venerable in 2012, and Pope Francis authorized the decree recognizing a miracle through his intercession in 2019. He was beatified on 24 September 2026 under Pope Leo XIV.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vaticannews.va/en/vatican-city/news/2026-03/fulton-sheen-to-be-beatified-in-st-louis-on-24-september.print.html","https://www.osvnews.com/blessed-fulton-j-sheens-first-feast-day-since-beatification-marked-by-other-firsts/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-fulton-j-sheen'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'An American Catholic prelate, Fulton John Sheen held the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Leocadia, a virgin and martyr of Toledo in Spain, died in prison around the year 304 during the persecution of Diocletian. According to her later Acts, she longed for martyrdom after hearing of Eulalia''s sufferings, and the governor Decianus, a fierce persecutor of Christians in Spain, had her cruelly tortured to make her renounce Christ. She stood firm and was returned to jail, where she died of her wounds. The Catholic Encyclopedia says her martyrdom is certain and that Toledo honoured her early, building a church over her grave. She is patroness of Toledo, and the Roman Martyrology keeps her feast on 9 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/09173b.htm","https://roman-martyrology.brandt.id.au/martyrs/12-09.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-leocadia'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Leocadia, a Spanish saint, is believed to have been%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Liborius Wagner, a priest and martyr of the Diocese of Würzburg, was born in 1593 at Mühlhausen in Thuringia to a Protestant family and became a Catholic. He was ordained in 1625, served as chaplain at Hardheim, and from 1626 was pastor at Altenmünster near Schweinfurt, where he worked to win back Protestants. During the Swedish invasion in the Thirty Years'' War he was betrayed and imprisoned, and after refusing to give up his faith he was tortured and killed at Schonungen on 9 December 1631. Pope Paul VI beatified him on 24 March 1974.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/paul-vi/it/homilies/1974/documents/hf_p-vi_hom_19740324.html","https://encyclopedia.com/religion/encyclopedias-almanacs-transcripts-and-maps/wagner-liborius-bl"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-liborius-wagner'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Liborius Wagner was a German Roman Catholic priest. His%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Peter Fourier, a priest, canon regular of Lorraine and founder of the Congregation of Notre-Dame, was born at Mirecourt on 30 November 1565. He joined the canons regular at Chaumousey and was ordained in 1589. In 1597 he became parish priest of Mattaincourt, where he renewed the faith of a troubled district and started a mutual-aid bank for the poor. In 1598 he began that congregation, whose sisters taught poor girls free of charge, and later he reformed the canons regular of Lorraine. Exiled for loyalty to the House of Lorraine, he died at Gray on 9 December 1640. Pope Benedict XIII beatified him in 1730, and Pope Leo XIII canonized him in 1897.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/11767b.htm","https://roman-martyrology.brandt.id.au/martyrs/12-09.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-peter-fourier'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Peter Fourier, a French canon regular, is honored as a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Proculus, a bishop of Verona in northern Italy, lived in the time of the Diocletian persecution. The Roman Martyrology says he was beaten, scourged and driven out of the city for his faith. He did not die in that persecution: he was later restored to his church and died in peace. The Church of Verona has long honoured him among its early bishops, and the Roman Martyrology records his memory on 9 December. His cult is ancient, and the Martyrology entry is the Church''s own short summary of his life.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/12-09.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-proculus-of-verona'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A bishop of Verona, Saint Proculus lived through the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Syrus, a bishop of Pavia in northern Italy, is honoured as the first bishop of that city. The Roman Martyrology calls him renowned for miracles and for virtues worthy of an apostle, and keeps his feast on 9 December. According to the legend recorded in the Catholic Encyclopedia, he was a disciple of Saint Peter; another tradition from old martyrologies says Saint Hermagoras of Aquileia sent him to bring the Gospel to Pavia. The same article notes that the surest early record names Eventius as sixth bishop of Pavia in 381, so the exact date of Syrus is uncertain. His cult at Pavia is ancient.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/11592b.htm","https://roman-martyrology.brandt.id.au/martyrs/12-09.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-syrus-of-pavia'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Tradition holds that Syrus of Pavia (also spelled Sirus)%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Valeria, a virgin of Limoges in Aquitaine, is remembered by the Church as a martyr. The Roman Martyrology of 1916 gives a single short entry for 9 December: at Limoges in France, Saint Valeria, virgin and martyr. The sources consulted give no firm account of when or how she died, and the Catholic Encyclopedia has no article on her. Later medieval stories connect her with Saint Martial, the first bishop of Limoges, but those stories are not confirmed in the sources used here, so they are left aside. Her feast is kept on 9 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/12-09.html","https://www.newadvent.org/cathen/09721c.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-valerie-of-limoges'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Valerie of Limoges, tied to the Roman period, is a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Arsenio da Trigolo, a Capuchin priest, was baptized Giuseppe and was born on 13 June 1849 at Trigolo in Lombardy. He was ordained a diocesan priest on 21 March 1874 and entered the Jesuits in 1875, but was later dismissed from the order. From 1892 he guided the Pious Institute of Mary Consolatrix, the Sisters of Mary Most Holy Consolatrix, whom the Capuchin order credits him with founding. In 1902 he began his Capuchin novitiate at Lovere and then served at Bergamo as a spiritual guide to students. He died on 10 December 1909. He was beatified in Milan on 7 October 2017 under Pope Francis.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.capdox.capuchin.org.au/?p=1163","https://www.ofmcap.org/en/?p=1606","https://www.ewtnnews.com/es/vaticano/el-papa-recuerda-en-el-angelus-a-fraile-beatificado-en-italia"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-arsenio-from-trigolo'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Arsenio da Trigolo, OFM Cap., was a Catholic priest from%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Behnam, a martyr of the early Christian centuries, is honoured as a saint by the Syriac Christians of northern Iraq, together with his sister Sarah. Tradition describes him as a prince of Assyrian background who was put to death for the Christian faith in the fourth century. A monastery bearing the names of the two siblings, near Qaraqosh in the Nineveh Plain, was built soon after their deaths and keeps his relics. In December 2018 Cardinal Pietro Parolin, preaching at Qaraqosh, held up Behnam and Sarah as martyrs whose witness shows that nothing can separate us from the love of Christ. Their feast is kept on 10 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://press.vatican.va/content/salastampa/en/bollettino/pubblico/2018/12/28/181228b.html","https://www.vaticannews.va/en/church/news/2024-12/orient-news-syrian-christians-iraq-saints-syro-malabar-cardinal.print.html","https://fides.org/en/news/63376-ASIA_IRAQ_Iraqi_Christians_celebrate_the_feast_of_Mar_Behnam_in_the_shrine_devastated_by_jihadists"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-behnam'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saints Behnam, Sarah, and the Forty Martyrs were Christians%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Edmund Gennings, a priest and martyr, was born at Lichfield in 1567. He became a Catholic as a teenager, studied at the English College in Reims and was ordained in 1590. He returned to England under the assumed name Ironmonger. On 7 November 1591 he was seized while saying Mass in London, and he was executed at Gray''s Inn Fields on 10 December 1591. Pope Pius XI beatified him on 15 December 1929, and Pope Paul VI canonized him on 25 October 1970 among the Forty Martyrs of England and Wales.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/06418a.htm","https://www.encyclopedia.com/religion/encyclopedias-almanacs-transcripts-and-maps/gennings-edmund-bl","https://www.ewtn.com/catholicism/library/canonization-of-40-english-and-welsh-martyrs-5157"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-edmund-gennings'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Edmund Gennings, an English martyr, was put to death during%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Eulalia of Mérida, a virgin and martyr, suffered at Mérida in Spain under the governor Dacian during the persecution of Maximian, according to the Roman Martyrology. She was twelve years old. The Martyrology records that she was stretched on the rack, torn with iron hooks and burned with torches, and that she died when fire was forced into her throat. Her companion Julia is also remembered there. The Catholic Encyclopedia dates her death to 304 and notes that the poet Prudentius wrote a hymn for her feast. Her cult is ancient, and the Church keeps her feast on 10 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/12-10.html","https://www.newadvent.org/cathen/05603a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-eulalia-of-merida'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'In Augusta Emerita, capital city of Lusitania, a young%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Eustace White, a priest and martyr, was born at Louth in Lincolnshire around 1560 to Protestant parents. He became a Catholic, studied at Reims and then Rome, and was ordained priest. He began his mission in England in November 1588, working in the west of the country. Betrayed in September 1591 at Blandford, he was tortured in London, condemned for being a priest in England, and executed at Tyburn on 10 December 1591. Pope Pius XI beatified him on 15 December 1929, and Pope Paul VI canonized him on 25 October 1970 among the Forty Martyrs of England and Wales.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/15611b.htm","https://www.encyclopedia.com/religion/encyclopedias-almanacs-transcripts-and-maps/white-eustace-st"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-eustace-white'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Eustace White was a Catholic priest. On account of his%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Polydore Plasden, a priest and martyr, was born in London around 1563 into a family of craftsmen. He studied at Douai and Reims and was ordained priest in Rome in 1586. He went to England in 1588. In November 1591 he was arrested while attending Mass at the London house of Swithun Wells, where Edmund Gennings was the celebrant. He was condemned for his priesthood and executed at Tyburn on 10 December 1591. He was beatified in 1929 and canonized by Pope Paul VI on 25 October 1970 as one of the Forty Martyrs of England and Wales.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.encyclopedia.com/religion/encyclopedias-almanacs-transcripts-and-maps/plasden-polydore-st","https://www.newadvent.org/cathen/15611b.htm","https://www.ewtn.com/catholicism/library/canonization-of-40-english-and-welsh-martyrs-5157"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-polydore-plasden'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Polydore Plasden (1563–1591) belonged to the Catholic Forty%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Arthur Bell, a Franciscan friar, priest and martyr, was born at Temple Broughton near Worcester and was ordained priest. He received the Franciscan habit in 1618 at Segovia, taking the name Francis, and was sent to help restore the English Franciscans. He served at Douai, where he taught Hebrew, held office in his order, and worked in England from 1637. Parliamentary troops arrested him in November 1643 on suspicion of being a spy, and he was imprisoned at Newgate. Condemned for his priesthood, he reportedly sang a Te Deum and was executed in London on 11 December 1643. Pope John Paul II beatified him on 22 November 1987.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/02410b.htm","https://www.friar.org/blessed-arthur-francis-bell/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-arthur-bell'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Arthur "Francis" Bell, OFM was an English Franciscan friar.%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Damasus I, a pope and bishop of Rome, was born around 304, probably in Rome to a family of Spanish origin. Chosen pope in 366, he faced a rival party that backed the deacon Ursinus, and the dispute led to violence. He held Roman synods that condemned Apollinarianism and Macedonianism, and he sent legates to the Council of Constantinople in 381. He asked Saint Jerome to revise the Latin Bible. He also restored the catacombs and set up verse inscriptions in honour of the martyrs. He died on 11 December 384, and the Roman Martyrology keeps his feast on that day.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/04613a.htm","https://roman-martyrology.brandt.id.au/martyrs/12-11.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-damasus-i'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Pope Damasus I, also called Damasus of Rome, was Rome''s%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Miltiades, a pope and bishop of Rome, was a native of Africa. He was elected in 310 or, more probably, 311, after the see had stood vacant. In his time the persecution ended, and the emperor allowed the Roman Church to reclaim its confiscated property. On 2 October 313 he presided at the Lateran over a synod of bishops that judged Caecilian''s claim to the see of Carthage in the Donatist dispute. His death fell on 10 or 11 January 314 and was buried in the catacomb of Saint Callistus. The Roman Martyrology, which calls him Melchiades, records that he suffered greatly in the persecution of Maximian and died once the Church had peace, and keeps his feast on 10 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/10318a.htm","https://roman-martyrology.brandt.id.au/martyrs/12-10.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-miltiades'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Miltiades, likewise called Melchiades the African, was pope%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Franco Lippi, a Carmelite lay brother and hermit, was born in 1211 at Grotti near Siena. He first lived as a mercenary soldier. Around the age of fifty he was blinded in battle, vowed to change his life, and recovered his sight, which was attributed to Saint James. He afterwards lived as a penitent hermit in Siena and became a Carmelite lay brother, said to have had the gift of prophecy. He died in Siena on 11 December 1291. His cult was approved by Pope Clement V in 1308, and his feast is kept on 11 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.encyclopedia.com/article-1G2-3407704260/franco-lippi-bl.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-franco-lippi'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Franco Lippi, O.Carm., also called Francesco or Franco of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'María Emilia Riquelme y Zayas, a religious sister and founder, was born in Granada on 5 August 1847. Her mother died in an epidemic when she was about seven, and her father was an army officer. On 25 March 1896, with the bishop''s permission, she founded in Granada the Missionaries of the Most Holy Sacrament and of Immaculate Mary, whom Pope Pius X approved in 1912. She died on 10 December 1940. She was beatified in Granada on 9 November 2019 under Pope Francis. Her feast is kept on 10 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/maria-emilia-riquelme-y-zayas.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-maria-emilia-riquelme'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'María Emilia Riquelme y Zayas, a Spanish Roman Catholic%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'María Maravillas de Jesús, a Discalced Carmelite nun and founder, was born in Madrid on 4 November 1891 to the Marquis of Pidal, then ambassador to the Holy See. Drawn by the writings of Saint Teresa and Saint John of the Cross, she entered the Carmel of El Escorial in 1919. She founded the Carmel of Cerro de los Ángeles, which opened in 1926, and later monasteries across Spain and in India. She died on 11 December 1974 at La Aldehuela in Madrid. Pope John Paul II beatified her on 10 May 1998 and canonized her in Madrid on 4 May 2003.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_20030504_maravillas_en.html","https://www.vatican.va/content/john-paul-ii/en/homilies/2003/documents/hf_jp-ii_hom_20030504_canonization-spain.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-maravillas-de-jesus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'María de las Maravillas de Jesús was a Spanish Discalced%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Martín Lumbreras Peralta, known in religion as Martín de San Nicolás, a missionary friar of the Augustinian Recollects, was born in Zaragoza in 1598. He entered the order in 1618 and was sent to the Philippines in 1622. In 1632 he sailed to Japan with his companion Melchor de San Agustín to serve the hidden and persecuted Christians. Soon after reaching Nagasaki he was arrested, held in a dark cell and then burned alive for the faith. The Roman Martyrology names him on 11 December. He was beatified in 1989 by Pope John Paul II.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.archizaragoza.org/diocesis/nuestra-historia","https://agustinosrecoletos.com/2022/09/28/sangre-recoleta-derramada-en-japon/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-martin-lumbreras-peralta'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Martín Lumbreras y Peralta, who is also called Martín de%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Victoricus and Fuscian, together with Gentian, who sheltered them, were martyrs at Amiens in Gaul. According to the Roman Martyrology they were put to death under the emperor Maximian by the governor Rictiovarus, who had them cruelly tortured with iron pins, heated nails and arrows. Gentian, their host, refused to give them up and was beheaded with them. The Martyrology keeps their memory on 11 December. Their cult is ancient, and the Church honours the three together as witnesses who died rather than deny Christ.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/12-11.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-victoricus-fuscian-and-gentian'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Victoricus, Fuscian and Gentian were Christian martyrs, and%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Abra of Poitiers, in Gaul, was the daughter of Saint Hilary, bishop of Poitiers. She died at a very young age. The Church in France keeps her memory as a local feast on 12 December. Little more is securely known of her.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://nominis.cef.fr/contenus/saint/9552/Sainte-Abre.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-abra-of-poitiers'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Also called Afra or Apra, Abra of Poitiers may have lived%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Bartolo Buonpedoni of San Gimignano, a priest and tertiary of the Franciscan Third Order, was born into a noble Tuscan family and left home to escape an arranged marriage. He found refuge in Pisa, then went to Volterra, where he joined the Third Order and was ordained by the bishop. He served as chaplain and then parish priest at Picchena. Struck with leprosy, he moved to the leper hospital at Cellole, where he served the sick for years and bore his illness so patiently that he was called the Job of Tuscany. He died at San Gimignano on 12 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://calendariofrancescanosecolare.blogspot.com/2020/05/beato-bartolo-da-san-gimignano.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-bartolo-da-san-gimignano'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Bartolo da San Gimignano, an Italian Roman Catholic priest,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Columba of Terryglass, a monk and abbot in sixth-century Ireland, was the son of Crinthainn and a disciple of Saint Finnian of Clonard. When Finnian was dying of plague, Columba gave him the last Communion. After his studies he guided the formation of Caemban, Fintan and Mocumin, who are counted among the saints. In 548 he founded the well-known monastery of Terryglass, also called Tirdaglas. Tradition says he travelled to Tours and brought back relics of Saint Martin. He died of plague on 13 December 552 and was buried in the grounds of his monastery.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/04135a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-columba-of-terryglass'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'The son of Ninnidh, who descended from Crinthainn, King of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Corentin, the first bishop of Quimper in Brittany, is the principal patron of that diocese. His age cannot be fixed with certainty, though a manuscript of 897 lists a Saint Corentin. Tradition says he lived as a hermit in the woods of Ménez-Hom and kept this prayerful life even after King Gradlon and the people asked him to become bishop; he then divided his time between his duties at Quimper and solitude. Part of his relics, scattered during the Norman invasions, returned to Quimper Cathedral in 1623. His feast is on 12 December, and his cult is chiefly in old Cornouaille.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.diocese-quimper.fr/les-saints/saint-corentin-2/","https://www.newadvent.org/cathen/12611a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-corentin-of-quimper'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Corentin of Quimper, a Breton saint, was the first bishop%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Epimachus, a martyr of Alexandria in Egypt, suffered with Alexander under the emperor Decius. According to the Roman Martyrology, the two were held in chains for a long time and endured many tortures, yet they kept their faith firm. They were finally put to death by fire. The Church has honoured them since ancient times and keeps their memory on 12 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/12-12.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-epimachus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Epimachus of Alexandria, a Roman martyr, died in 250 in the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Finnian of Clonard, a monk and abbot, was born about 470 at Myshall in County Carlow. As a young man he studied in Wales under its leading saints, then returned to Ireland and settled at Clonard on the Boyne, building a small cell and church. There he became renowned for his teaching of the Scriptures. Clonard drew students from everywhere, among them the saints later called the Twelve Apostles of Erin, and one account claims thousands taught at once. He died, probably in 552, and was buried in his church. His feast falls on 12 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/04064a.htm","https://www.newadvent.org/cathen/01632a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-finnian-of-clonard'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Finnian of Clonard (470–549), whose name appears as Finian,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Vicelinus, a missionary and bishop of Oldenburg, was born about 1086 at Hameln in Germany. After schooling at Paderborn and Bremen and study at Laon, he was ordained priest by Saint Norbert. Sent to the Wends, he preached to the Holsteins and neighbouring Slavs and helped found the Augustinian monastery of Neumünster. Tribal wars interrupted the mission for two years from 1137. In 1149 he was made bishop of Oldenburg. After a stroke in 1152 he suffered for two years and died on 12 December 1154. His body was moved to Bordesholm in 1332, and his feast is 12 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/15404a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-vicelinus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Vicelinus, a German, served as bishop of Oldenburg in%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Antiochus, a martyr of Sardinia, is named in the Roman Martyrology on 13 December. It records that he was put to death on the island of Solta, near Sardinia, under the emperor Hadrian. The town and island of Sant''Antioco take their name from him, and the Diocese of Iglesias honours him as a principal patron. The Church has venerated him as a martyr since ancient times.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/12-13.html","https://gcatholic.org/churches/italy/1267.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-antiochus-of-sulcis'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Antiochus of Sulcis was a martyr of the early Christian era%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Antonio Grassi, a priest of the Oratory of Saint Philip Neri at Fermo, was born there on 13 November 1592. He joined the Oratorian community in 1609 and was ordained priest in 1617. He spent his life serving the poor and sick, teaching the ignorant, visiting prisoners and guiding young people toward holiness. He was also known as a wise confessor and as a peacemaker between feuding parties. He died on 13 December 1671 surrounded by his fellow Oratorians. Pope Leo XIII beatified him on 30 September 1900, and the Oratorians keep his feast on 15 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://birminghamoratory.org.uk/blessed-antony-grassi/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-antonio-grassi'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Born Vincenzo Grassi, Antonio Grassi became an Italian%';

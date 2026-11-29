-- @idempotent-recoverable
--
-- 46 saints' biographies in the editors' own words, from the Church's own pages.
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
        'biography', 'Agericus, also called Airy, a bishop of Verdun in Gaul in the sixth century, is remembered for his care of the poor, his zeal in teaching his flock and his attention to dignified worship. He built churches and baptisteries and raised the bodies of earlier saints of the region into shrines. Because he made his church a refuge for hunted men, he suffered much under King Childebert II. He was a friend of Gregory of Tours and of the poet Venantius Fortunatus. The Roman Martyrology names him on 1 December and places his death in the year 588; other sources give 591.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://nominis.cef.fr/contenus/saint/9439/Saint-Airy.html","https://www.newadvent.org/cathen/15350c.htm","https://roman-martyrology.brandt.id.au/martyrs/12-01.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-agericus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Agericus of Verdun, the tenth Bishop of Verdun, counselled%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Alexander Briant, a priest and martyr of the English Reformation era, was ordained at Douai and sent to work in England. Arrested and held in prison in London, he asked to be received into the Society of Jesus and was admitted. He was put to death at Tyburn on 1 December 1581, on the same day as Edmund Campion, a fellow Jesuit priest who was canonized in the same act. Pope Paul VI canonized him on 25 October 1970 together with the other Forty Martyrs of England and Wales.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/paul-vi/la/apost_letters/documents/hf_p-vi_apl_19701025_ecclesiae-filiorum.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-alexander-briant'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Alexander Briant, SJ, was an English Jesuit and martyr who%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Ansanus, a martyr of Siena, is honored as that city''s first apostle of the faith. According to the Roman Martyrology, he confessed Christ at Rome and was imprisoned there in the time of the emperor Diocletian. He was afterwards taken to Siena in Tuscany, where he completed his martyrdom by beheading. The Catholic Encyclopedia notes that Siena venerates him as the first herald of the Gospel in the city and as a sufferer under Diocletian. His memorial in the Roman Martyrology is 1 December, and his cult at Siena is ancient.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/12-01.html","https://www.ecatholic2000.com/roman-martyrology/12-dec.shtml","https://www.newadvent.org/cathen/13779a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-ansanus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Ansanus, a descendant of the Anician family of Rome,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Antony the Younger was a Byzantine monk of the ninth century. Born in a village near Jerusalem, he made his way to Attalia in Asia Minor, where he entered the service of an imperial naval officer and was later made a governor under the emperor Michael II. Desiring the monastic life, he left the court secretly and withdrew to solitude in Bithynia. Years later he was sent to the monastery of All Saints in Constantinople, where his counsel and prayers helped members of the imperial family. He died there in 865. A French Catholic calendar lists him for 1 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://nominis.cef.fr/contenus/saint/9454/Saint-Antoine-le-Jeune.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-antony-the-younger'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A Byzantine military officer turned monk, Saint Antony the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Bruna Pellesi, a nun known in religion as Sister Maria Rosa, was born on 11 November 1917 at Prignano sulla Secchia in Italy and joined the Franciscan Missionary Sisters of Christ. In November 1945 she fell ill with tuberculosis and entered a sanatorium, where she spent the remaining twenty-seven years of her life. The congregation''s present name was adopted at her suggestion. She died on 1 December 1972. Cardinal José Saraiva Martins presided at her beatification at Rimini on 29 April 2007, under Pope Benedict XVI.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_20070429_pellesi_po.html","https://www.vatican.va/roman_curia/secretariat_state/card-bertone/2007/documents/rc_seg-st_20070429_beata-pellesi_lt.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-bruna-pellesi'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'An Italian nun, Blessed Bruna Pellesi (called Maria Rosa of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Castritian, a bishop of Milan, is commemorated on 1 December. The Church''s own summary remembers him as a man of notable virtue and devout works who governed the church of Milan during a troubled time for Christians. Beyond this the sources available give almost no secure detail about his life, his dates or his death, so the length of his episcopate and the circumstances of his end should be treated with caution.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/12-01.html","https://www.ecatholic2000.com/roman-martyrology/12-dec.shtml"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-castritian'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Castritian served as Bishop of Milan in the middle of the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Charles de Foucauld, a priest and missionary hermit of the Sahara, was born at Strasbourg on 15 September 1858. After losing his faith in youth and exploring Morocco, he returned to the Church in October 1886, became a Trappist monk, and was ordained a priest in 1901. He lived at Beni Abbès and then at Tamanrasset among the Tuareg of the Hoggar, and on the evening of 1 December 1916 he was killed by raiders who surrounded his house. He was beatified on 13 November 2005 under Pope Benedict XVI, and Pope Francis canonized him on 15 May 2022.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_20051113_de-foucauld_en.html","https://press.vatican.va/content/salastampa/en/bollettino/pubblico/2022/05/15/220515a.html","https://www.vatican.va/content/benedict-xvi/en/apost_letters/documents/hf_ben-xvi_apl_20051113_beatification.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-charles-de-foucauld'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Charles de Foucauld was born Charles Eugène, a vicomte, of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Edmund Campion, a priest and martyr of the Society of Jesus, was born in London on 25 January 1540. A gifted Oxford scholar, he left the Anglican church, studied at Douai, and entered the Jesuits in Rome in 1573. Ordained at Prague in 1578, he was sent with Robert Parsons to the English mission, where he strengthened wavering Catholics. He was captured at Lyford Grange on 17 July 1581, tried at Westminster Hall, and hanged, drawn and quartered at Tyburn on 1 December 1581. The Church declared him Blessed under Pope Leo XIII in 1886, and Pope Paul VI canonized him on 25 October 1970.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/05293c.htm","https://www.vatican.va/content/paul-vi/la/apost_letters/documents/hf_p-vi_apl_19701025_ecclesiae-filiorum.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-edmund-campion'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'An English Jesuit priest and martyr, Edmund Campion, SJ,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Grwst, a hermit of Wales, is remembered as a holy man from a well-born family who lived in solitude and was sought out for spiritual advice, which earned him the name Grwst the Confessor. He is honoured at Llanrwst in Denbighshire, a town named after him, whose parish church bears his dedication. The French bishops'' saint calendar places him in the seventh century and gives his feast as 1 December, while some English sources say the sixth century. Very little else about his life is known with certainty.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://nominis.cef.fr/contenus/saint/12731/Saint-Grwst.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-grwst'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Grwst the Confessor was a saint who was active in the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Leontius, a bishop of Fréjus in Provence, lived in the fifth century and was probably born near Nîmes. He was ordained bishop at some point between 400 and 419, and may have been the brother of Saint Castor of Apt. He was closely tied to Honoratus, the founder of the monastery of Lérins, who called him his father, and John Cassian dedicated most of his Conferences to him. The Catholic Encyclopedia says that the old title of confessor is the correct one, since a later tradition of martyrdom is not credible. The year of his death is uncertain.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/09179b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-leontius-of-frejus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Fréjus, in Provence, had Leontius as one of its bishops. He%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Liduina Meneguzzi, a nun and missionary, was born Elisa Angela Meneguzzi on 12 September 1901 at Giarre, near Abano Terme, into a poor farming family. On 5 March 1926 she entered the Sisters of Saint Francis de Sales at Padua and took the name Liduina. Around 1937 she was sent to Dire Dawa in Ethiopia, where she served as a nurse, caring for wounded soldiers and baptizing dying children during the bombings. She died on 2 December 1941 after surgery. Pope John Paul II beatified her on 20 October 2002.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_20021020_meneguzzi_en.html","https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_20021020_meneguzzi_it.html","https://www.vatican.va/content/john-paul-ii/en/homilies/2002/documents/hf_jp-ii_hom_20021020_beatification.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-liduina-meneguzzi'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Elisa Angela Meneguzzi, an Italian Roman Catholic professed%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Maria Clara of the Child Jesus, a Portuguese founder of a religious congregation, was born on 15 June 1843 at Quinta do Bosque, in Amadora near Lisbon. Devoting herself to the poor, the sick, the elderly and abandoned children, she co-founded with Fr Raimundo Beirão, on 3 May 1871, the Franciscan Hospitaller Sisters of the Immaculate Conception, and she led the sisters for twenty-eight years. She died on 1 December 1899. Her heroic virtues were recognised by Pope Benedict XVI in December 2008. She was beatified at Lisbon''s Restelo Stadium on 21 May 2011 under Pope Benedict XVI.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/roman_curia/secretariat_state/card-bertone/2011/documents/rc_seg-st_20110513_beata-maria-chiara-di-gesu-bambino_lt.html","https://confhic.com/en/congregation/historical-landmarks"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-maria-clara-do-menino-jesus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Maria Clara of the Child Jesus, a Portuguese religious%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Marie-Clémentine Anuarite Nengapeta, a nun and martyr of Zaire (now the Democratic Republic of the Congo), spent her whole life in the upper region of the country between Wamba and Bafwabaka. Baptised as a child with her mother, she entered religious life young, joining the Congregation of the Holy Family (Jamaa Takatifu), which devoted itself mainly to education. On the night of 30 November 1964, during an attack on her community, she offered herself in place of her superior, was beaten and died, forgiving her attackers. Pope John Paul II beatified her at Kinshasa on 15 August 1985, calling her a martyr of the faith.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/john-paul-ii/es/homilies/1985/documents/hf_jp-ii_hom_19850815_beatificazione-kinshasa.html","https://www.ewtn.com/catholicism/library/solemn-beatification-of-maria-clementina-anuarite-28003"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-marie-clementine-anuarite-nengapeta'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Anuarite Nengapeta, later called Marie-Clémentine Anuarite%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Natalia, a holy woman of Nicomedia, lived in the time of the emperor Diocletian. She was the wife of Adrian, who gave his life for the faith there. The Roman Martyrology says that for a long while she served the holy martyrs held in prison at Nicomedia. When their struggles were over she went to Constantinople and died there peacefully in the Lord. The Catholic Encyclopedia adds, with reserve, that she had secretly become a Christian herself, comforted her husband in prison, and is supposed to have carried his remains to Constantinople; it calls the surviving accounts legendary. Her cult is ancient and she is remembered on 1 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/12-01.html","https://www.newadvent.org/cathen/07105a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-natalia-of-nicomedia'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Adrian of Nicomedia, also called Saint Adrian, served in%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Ralph Sherwin, a priest and martyr, was born at Rodesley in Derbyshire and became a fellow of Exeter College, Oxford. Leaving England, he was ordained priest at Douai on 23 March 1577 and then spent nearly three years at the English College in Rome. Returning to England in 1580, he was imprisoned in the Marshalsea and then the Tower, where he was racked. Convicted in November 1581 of treasonable conspiracy, he was executed at Tyburn on 1 December 1581 together with Blessed Alexander Briant. Pope Paul VI canonised him on 25 October 1970 among the Forty Martyrs of England and Wales.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/12636b.htm","https://www.ewtn.com/catholicism/library/canonization-of-40-english-and-welsh-martyrs-5157","https://www.vatican.va/content/paul-vi/en/homilies/1970.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-ralph-sherwin'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Ralph Sherwin, an English Roman Catholic priest, was put to%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'John Beche, known also as Thomas Marshall, a Benedictine monk, abbot and martyr of England, held a doctorate in divinity from Oxford and ruled first the abbey of St Werburgh at Chester. On 10 June 1530 he was elected abbot of St John''s Abbey at Colchester. He and sixteen of his monks took the Oath of Supremacy to Henry VIII on 7 July 1534. Arrested on a charge of treason, he was tried at Colchester by a special commission in November 1539, convicted and put to death there on 1 December 1539. Pope Leo XIII''s decree of beatification is dated 13 May 1895.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/02381a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-thomas-marshall'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Thomas Marshall (the Blessed John Beche), who was also%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Tudwal, also called Tugdual or Tudual, a monk, abbot and bishop of Tréguier in Brittany, came from the Brittonic kingdom of Domnonée and was a disciple of Saint Maudez. According to a biography written after the middle of the ninth century, he founded the monastery of Tréguier, where his uncle Saint Brieuc made him superior, and King Childebert had him consecrated bishop. He worked as an evangelizer in Cornouaille during the sixth century and is counted among the great saints of Brittany. Churches across the region bear his name. The diocese of Quimper and Léon keeps his feast on 1 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/13340a.htm","https://www.diocese-quimper.fr/les-saints/saint-tudual-tugdual/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-tudwal'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Tudwal was a monk from Brittany and counts among the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Ursicinus, a bishop of Brescia in northern Italy, is honoured as a saint. The Roman Martyrology marks him on 1 December with a single line recording him as bishop at Brescia, and no further account of his life is given there. The Catholic Encyclopedia notes that many of the bishops who governed the church of Brescia between the fourth and seventh centuries are counted among the saints, and Brescia''s faith is said to have come early, probably through Milan. The sources consulted give no details of his episcopate.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/12-01.html","https://www.newadvent.org/cathen/02760a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-ursicinus-of-brescia'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Ursicinus of Brescia, an Italian saint, was bishop of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Bibiana, a virgin and martyr of Rome, is recalled in the Roman Martyrology on 2 December, which records her martyrdom at Rome under the emperor Julian, scourged with leaded whips for the sake of Christ until she died. The earliest firm evidence of her cult is the Liber Pontificalis, which says Pope Simplicius (468 to 483) consecrated a basilica holding her body, a church that still stands. The Catholic Encyclopedia says nothing more is known about her death for certain, and treats the later story making her a prefect''s daughter as legend without historical foundation. Her cult is ancient.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/02542b.htm","https://roman-martyrology.brandt.id.au/martyrs/12-02.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-bibiana'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'An early Christian Virgin martyr, Bibiana of Rome has a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Chromatius, a bishop of Aquileia, was born at Aquileia around 345, served as deacon and priest, and as a priest took part in the Synod of Aquileia in 381. Saint Ambrose ordained him bishop in 388. He supported Jerome in revising and translating the Bible and tried to keep peace between Jerome and Rufinus in their dispute over Origen. His homilies and treatises on the Gospel of Matthew have largely been recovered in modern times. He most probably died around 407 at Grado, in exile before invading barbarians. The Roman Martyrology honours him on 2 December as bishop and confessor.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/benedict-xvi/en/audiences/2007/documents/hf_ben-xvi_aud_20071205.html","https://www.newadvent.org/cathen/03730a.htm","https://roman-martyrology.brandt.id.au/martyrs/12-02.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-chromatius'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Chromatius, a bishop of Aquileia, died c. 406/407 AD.%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Habakkuk, a prophet of Israel, is the eighth of the twelve Minor Prophets and probably lived toward the end of the seventh century before Christ. His short book consists of a dialogue between the prophet and God, followed by a prayer in the form of a lyric ode, and it teaches that the wicked carry in themselves the seeds of their ruin while the faithful one lives. Nothing sure is known of his family or birthplace, and later Jewish and Christian traditions about him conflict. The Roman Martyrology names the holy prophets Habacuc and Michaeas, whose bodies were found by divine revelation under Theodosius the Elder.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/07097a.htm","https://roman-martyrology.brandt.id.au/martyrs/01-15.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-habakkuk'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Around 612 BC the prophet Habakkuk (Habacuc) was active;%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Jan Franciszek Macha, a priest and martyr of the Archdiocese of Katowice in Silesia, was born on 18 January 1914 at Chorzów. During the Nazi occupation of Poland he was condemned and killed in hatred of the faith at Katowice on 3 December 1942. Pope Francis approved the recognition of his martyrdom on 29 November 2019. The Pope later said that in prison Macha had found in God the strength and gentleness to bear his suffering. He was beatified at Katowice on 20 November 2021 under Pope Francis, and the Pope spoke of the new blessed at the Angelus the next day.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://press.vatican.va/content/salastampa/en/bollettino/pubblico/2019/11/29/191129a.html","https://www.vatican.va/content/francesco/en/angelus/2021/documents/papa-francesco_angelus_20211121.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-jan-macha'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Jan Franciszek Macha, a Polish Roman Catholic priest, was%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'John of Ruysbroeck, a priest and mystic of Brabant, was born in 1293 at Ruysbroeck near Brussels. After his ordination in 1317 he served as a canon at the church of St. Gudule in Brussels, living an austere life with his uncle and a fellow priest and writing in Flemish. In 1343 the three withdrew to a hermitage at Groenendael in the forest of Soignes, which became a community of canons regular in 1349, and John became its prior. His best-known work is The Spiritual Espousals. He died at Groenendael on 2 December 1381. A decree of 1 December 1908 confirmed his long-standing cult and the title Blessed.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/13280c.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-john-of-ruysbroeck'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'John of Ruusbroec, also Jan van Ruusbroec and in modernized%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Pigmenius, a priest and martyr of Rome, is named in the Roman Martyrology on 24 March. According to its entry, he suffered under the emperor Julian the Apostate, who had him thrown into the Tiber. The Martyrology calls him blessed and records his passion in a single line; it gives no further details of his life or of how the Church''s veneration began, and the cult is ancient. The same day also lists a separate Roman priest-martyr, Epigmenius, put to the sword under Diocletian, so the two entries should not be confused.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/03-24.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-pigmenius-van-rome'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Pimenius, who also goes by the names Pigmenius,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Rafał Chyliński, a Conventual Franciscan friar of Poland, came from the lower nobility and lived in the Saxon period of the Polish-Lithuanian Commonwealth. Pope John Paul II described him as a man of deep prayer and great love for the poor. During the epidemic that struck Kraków in 1736 he gave himself to the sick without regard for his own safety, and he served the poor and ailing who came to his convent at Łagiewniki. He died in 1741. A process for his beatification began soon after his death but was interrupted by the partitions of Poland. John Paul II beatified him in Warsaw on 9 June 1991.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/john-paul-ii/it/homilies/1991/documents/hf_jp-ii_hom_19910609_beatificazione-varsavia.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-rafa-chylinski'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Melchor Chyliński, whose name as a religious was Rafał, was%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Abbo, a monk and abbot of the abbey of Saint-Germain at Auxerre in Burgundy, was elected bishop of Auxerre in the ninth century. The faithful held him in high esteem for his merit, but he died in 860, before he could carry out the office for long. His feast is kept locally on 3 December. He should not be confused with Abbo of Fleury, a Benedictine abbot who died in 1004, nor with Abbo, a bishop of Metz.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://nominis.cef.fr/contenus/saint/9410/Saint-Abbon.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-abbo-of-auxerre'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A Benedictine abbot, Abbo of Auxerre was also bishop of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Birinus, a bishop and missionary, was the first bishop of Dorchester in Oxfordshire and is called the apostle of Wessex. According to Bede, he was consecrated at Genoa and came to Britain on the advice of Pope Honorius I, arriving in 634. Finding the West Saxons still pagan, he stayed to preach to them. He baptized their king Cynegils in 635, with Oswald of Northumbria as sponsor, and later Cynegils'' son Cwichelm and grandson Cuthred. The kings gave him Dorchester as his see. He died there on 3 December 650 and was buried in his church; about 680 his remains were taken to Winchester. The Roman Martyrology keeps his feast on 3 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/02578a.htm","https://roman-martyrology.brandt.id.au/martyrs/12-03.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-birinus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Birinus, the first Bishop of Dorchester, earned the title%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Cassian, a martyr of Tangier in Roman Mauritania, was an official recorder of the court there. When Christians were being condemned in a persecution, he refused to take part, openly declared his own faith in Christ, and was put to death for it. The Roman Martyrology names him under 3 December, as does the Holy See''s martyrology of the Pontifical Committee for the study of martyrdom, which lists him as a martyr at Tangier. His cult is ancient, and he is honoured as a martyr; the Church''s records give few further details about his life.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/12-03.html","https://www.vatican.va/roman_curia/pontifical_academies/cult-martyrum/martiri/009.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-cassian-of-tangier'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Cassian of Tangier lived in the 3rd century.%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Edward Colman, an English martyr, was the son of a Suffolk clergyman and studied at Cambridge, where he became a Catholic. He served as secretary to the Duchess of York and corresponded with churchmen on the Continent. After Titus Oates raised his invented Popish Plot in 1678, Colman was accused and tried on 28 November 1678; he denied any design against the king. He was found guilty and executed at Tyburn on 3 December 1678, on testimony the Catholic Encyclopedia calls false. The Holy See''s martyrology lists him as Blessed on 3 December and describes him as a martyr for the Catholic faith.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/04097b.htm","https://www.vatican.va/roman_curia/pontifical_academies/cult-martyrum/martiri/009.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-edward-colman'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Edward Colman, sometimes spelled Coleman, was an English%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Emma of Lesum, also called Imma, was a countess of Saxony remembered for her generosity to the Church and the poor. She married Count Liudger, to whom Emperor Otto III gave the royal estate at Stiepel, now part of Bochum, in 1001. In 1008 Archbishop Heribert of Cologne allowed her to build a church to Mary there, which became a pilgrimage place. After her husband died in 1011 she lived at Lesum near Bremen, supported Bremen Cathedral with large gifts, and gave the chapter her Stiepel property. She died on 3 December 1038 and was buried in Bremen Cathedral. People venerated her as a saint soon after her death; her feast is 3 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.domradio.de/person/heilige-emma-von-lesum-stiepel","https://www.kloster-stiepel.de/2022/12/03/gedenken-der-hl-imma-von-stiepel/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-emma-of-lesum'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Emma of Lesum, also called Emma of Stiepel, was a countess%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Johann Nepomuk von Tschiderer zu Gleifheim, a bishop of Trent, was born at Bolzano (Bozen) on 15 April 1777 and ordained a priest there on 27 July 1800. He worked as a pastor in German-speaking parishes of the diocese of Trent and later as an auxiliary bishop at Brixen. Named bishop of Trent in 1834 and confirmed by Pope Gregory XVI on 19 December 1834, he entered the city on 1 May 1835. He cared especially for priestly vocations, and the diocesan seminary known as the Johanneum bears his name. He died on 3 December 1860. Pope John Paul II beatified him at Trent on 30 April 1995; his memorial is 3 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/giovanni-nepomuceno-de-tschiderer.html","https://www.vatican.va/content/john-paul-ii/it/homilies/1995/documents/hf_jp-ii_hom_19950430_trento.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-johann-nepomuk-von-tschiderer-zu-gleifheim'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Johann Nepomuk von Tschiderer zu Gleifheim, a Roman%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Anno II, an archbishop of Cologne, had trained for arms before entering the clergy under an uncle who was a canon of Bamberg. He became archbishop in 1055, accepting the office with great reluctance. After the death of Emperor Henry III, Empress Agnes made him regent and tutor of the young Henry IV, but the prince resented his strictness and he lost the regency; he took up government again in 1072. Working with Hildebrand and Peter Damian for reform, he supported Pope Alexander II against the antipope Cadalus at Augsburg in 1062. He reformed every monastery in his diocese and founded five new ones. He died on 4 December 1075 and was canonized soon afterward.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/01541b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-anno-ii-archbishop-of-cologne'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Anno II held the see of Cologne as archbishop from 1056%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Bernard degli Uberti, a Benedictine monk and bishop of Parma, was born in Florence and joined the Vallombrosan congregation. He became abbot general of his order and was made a cardinal in 1097 before being raised to the see of Parma. His loyalty to the pope brought trouble: in 1104 he was driven from his see, he returned in peace in 1106, and he fled again after opposing the coronation of Conrad in 1127. He died in 1133 and was buried in the crypt of Parma Cathedral. The Roman Martyrology names him on 4 December as a saint, cardinal and bishop of Parma.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["http://newadvent.org/cathen/11505a.htm","https://nominis.cef.fr/contenus/saint/216/Saint-Bernard-de-Parme.html","https://roman-martyrology.brandt.id.au/martyrs/12-04.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-bernard-degli-uberti'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Bernardo degli Uberti, an Italian Roman Catholic prelate,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Clement of Alexandria, a Greek Christian theologian and teacher, was born in an unknown year, probably at Athens. After his conversion he travelled widely to learn from many masters before finding his teacher Pantaenus at Alexandria, whom he assisted and succeeded as head of the catechetical school around 190. Origen was among his pupils. When persecution struck Egypt in 202 he left the city and later cared for the church of Caesarea in Cappadocia; he was dead by about 215. His works include the Exhortation to the Greeks, the Tutor and the Miscellanies. His name was long in the martyrologies with a feast on 4 December, but Benedict XIV upheld its removal from the Roman Martyrology.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/04045a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-clement-of-alexandria'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Clement of Alexandria, born Titus Flavius Clemens, was a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'John of Damascus, a priest, monk and Doctor of the Church of the eighth century, was born at Damascus and first served as a chief councillor in that city. Later he was ordained priest by John V, Patriarch of Jerusalem, and entered the monastery of Saint Sabas, some eighteen miles from Jerusalem. There he wrote the Fountain of Wisdom, whose third part, the Exact Exposition of the Orthodox Faith, gathered the teaching of the Greek Fathers, and he also composed homilies and hymns, among them an Easter canon. He died between 754 and 787. Pope Leo XIII enrolled him among the Doctors of the Church. The 1916 Roman Martyrology records his festival on 4 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/08459b.htm","https://archive.org/details/romanmartyrology00cathuoft","https://nominis.cef.fr/contenus/saint/calendrier/complet/2022/12.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-john-of-damascus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'John of Damascus, or John Damascene, was a Christian monk,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Osmund, a bishop of Salisbury, was a Norman by birth who came to England with the Conqueror''s court, served as chancellor of the realm and helped with the Domesday survey. Consecrated bishop of Sarum in 1078 by Lanfranc, with the authority of Pope Gregory VII, he oversaw the building of the cathedral at Old Sarum, consecrated in 1092, and organised its canons and clergy school on the Norman model. He is also credited with shaping the Sarum Use, the liturgical customs that spread widely through Britain. He died on the night of 3 December 1099. Pope Callistus III issued the bull of his canonization on 1 January 1457; his feast is 4 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/11340a.htm","https://roman-martyrology.brandt.id.au/martyrs/12-04.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-osmund'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A Norman noble and clergyman, Osmund was Count of Sées.%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Pier Pettinaio, a lay member of the Third Order of Saint Francis, was a comb merchant of Siena in Tuscany. After he was widowed he joined the Third Order. He was remembered for his charity toward the poor and the sick, for his humility and for his silence. He died at Siena in 1289, and the Church keeps his memorial on 4 December. The Church honours him with the title Blessed.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://nominis.cef.fr/contenus/saint/11237/Bienheureux-Pierre.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-pier-pettinaio'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Pietro Pettinaio, an Italian comb-maker, belonged to the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Sigiramnus, also called Cyran, was a monk, pilgrim and abbot of the seventh century in the diocese of Bourges. He first served as cupbearer at the court of King Clotaire II, then as archdeacon of Tours, where his father was bishop. He founded several abbeys, among them the monastery of Longoret in the Berry, which later took his name; the village of Saint-Cyran-du-Jambot honours him as patron. History says little about his life, but he is held to have lived in great holiness. He died in 657, and his feast is kept locally on 4 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://nominis.cef.fr/contenus/saint/217/Saint-Cyran.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-sigiramnus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Sigiramnus, also called Saint Cyran, was a 7th-century%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Ada, an abbess of Le Mans in the seventh century, was the niece of Aiglibert, bishop of Le Mans, and received a sound religious education. She became a Benedictine nun at Soissons and was afterwards made abbess of the convent of Saint Julien du Pre at Le Mans. Her relics were placed in the cathedral of Le Mans beside those of Saint Julian. No dates of her birth or death are recorded. Her feast is kept on 4 December, although some places observe it on 4 May or 28 June.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://nominis.cef.fr/contenus/saint/10150/Sainte-Ada.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-st-ada'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Ada was an abbess and a saint, either the niece or the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Bartolomeo Fanti, a Carmelite priest of the Mantuan Congregation, was spiritual father and restorer from 1 January 1460 of the confraternity of the Virgin at the Carmelite church in Mantua. He wrote its rule, in twelve short chapters, and its statutes, and kept a register of notable events. He was known for devotion to the Eucharist and to the Blessed Virgin. He died about 1495. His body, moved several times, is now kept incorrupt in the Chapel of the Crowned Virgin in the cathedral of Mantua. Pope Pius X confirmed his cult on 18 March 1909. The Carmelites keep his optional memorial on 5 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://ocarm.org/en/item/5979-blessed-bartolome-fanti"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-bartolomeo-fanti'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Bartolomeo Fanti, an Italian Roman Catholic priest,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Crispina, a martyr of Africa, was born at Thagara in the Roman province of Africa into a distinguished family, and was a wealthy married woman with children. During the persecution of Diocletian she was brought before the proconsul Anulinus and ordered to sacrifice to the gods; she refused, saying she honoured only one God. Her head was shaved and she was mocked in public, yet she stood firm even when her children wept. Sentenced to death, she thanked God and was beheaded at Thebeste in Numidia on 5 December 304. Her cult is ancient: Saint Augustine praised her in his sermons, and the Roman Martyrology names her on 5 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/04490b.htm","https://roman-martyrology.brandt.id.au/martyrs/12-05.html","https://archive.org/details/romanmartyrology00cathuoft"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-crispina'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Crispina, a virgin and martyr of Africa, suffered during%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Gerald, a bishop and archbishop of Braga in Portugal, came from the Quercy region, with Cahors named as his birthplace, and was a monk of the abbey of Moissac, where he later served as abbot. Bernard, bishop of Toledo, admired the chant at Moissac and asked him to renew the liturgical music of Toledo. His reputation led to his appointment to Braga, where he restored divine worship, built churches and re-established church discipline after years of decline under Moorish rule. He died around 1108, or 1109 by another reckoning, at Bornos while on a pastoral visit to a remote part of his diocese. He is patron of the city of Braga, and his feast is 5 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://nominis.cef.fr/contenus/saint/224/Saint-G%C3%A9rald.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-gerald-of-braga'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Gerald of Braga, a saint, served as archbishop of Braga.%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Jean-Baptiste Fouque, a diocesan priest of the archdiocese of Marseille, was born there on 12 September 1851 and ordained priest on 10 June 1876. He remained a vice-parish priest all his life and gave himself to the poor, becoming known as the Marseille Saint Vincent de Paul. In 1888 he opened a house for young women, then cared for orphans and poor boys, and began a restaurant, a boarding school and works for elderly women. He founded a hospital dedicated to Saint Joseph and, in 1921, a home for disabled children near Avignon. He died on 5 December 1926. He was declared Venerable on 21 December 2016 and beatified at Marseille on 30 September 2018 under Pope Francis.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/jean-baptiste-fouque.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-jean-baptiste-fouque'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Jean-Baptiste Fouque, a French Roman Catholic priest, cared%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'John Almond, a priest and martyr, was born about 1577 at Allerton near Liverpool and spent his boyhood and early manhood in Ireland. At about twenty he went to the English College in Rome, where he finished his studies with a public defence of theses presided over by Cardinals Baronius and Tarugi. Returning as a priest to a persecuted England, he was arrested in 1608 and again in 1612. After seven priests escaped from prison in November 1612, the persecutors grew still more zealous, and Almond was put to death at Tyburn on 5 December 1612, the Holy Name on his lips. Pope Paul VI canonized him on 25 October 1970 among the forty martyrs of England and Wales.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/01328d.htm","https://www.causesanti.va/it/santi-e-beati/40-martiri-di-inghilterra-e-galles.html","https://www.causesanti.va/it/celebrazioni/canonizzazioni/1970/10/25.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-john-almond'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'John Almond, an English Catholic priest, received%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Nicolas Steno, or Niels Stensen, a bishop and scientist, was born in Copenhagen on 1 January 1638 and made his name as an anatomist and geologist. Doubts about Lutheran teaching led him to the Catholic faith, which he entered at Florence on 4 November 1667. He was ordained priest in 1675 and consecrated bishop in 1677, receiving consecration from Saint Gregorio Barbarigo, and Pope Innocent XI sent him as apostolic vicar to the Protestant lands of northern Germany. He served at Hannover, Munich, Paderborn, Hamburg and Schwerin, and died at Schwerin on 25 November 1686. Pope John Paul II beatified him on 23 October 1988 in Saint Peter''s Basilica; his memorial is 5 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/14286a.htm","https://www.causesanti.va/it/santi-e-beati/niels-stensen.html","https://www.vatican.va/content/john-paul-ii/it/homilies/1988/documents/hf_jp-ii_hom_19881023_niels-stensen.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-nicolas-steno'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Niels Steensen, a Danish scientist, was a pioneer of both%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Pelinus, a bishop of Brindisi and martyr, suffered under the emperor Julian the Apostate. According to the Roman Martyrology, his prayers caused a temple of Mars to fall to the ground, and the pagan priests, enraged, scourged him most severely. He was then pierced with eighty-five wounds and so won the crown of martyrdom. His feast is 5 December. His cult is ancient, as the Church has long named him in the martyrology on that day.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://archive.org/details/romanmartyrology00cathuoft","https://roman-martyrology.brandt.id.au/martyrs/12-05.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-pelinus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Pelinus, also called Pelinus of Brindisi, began as a%';

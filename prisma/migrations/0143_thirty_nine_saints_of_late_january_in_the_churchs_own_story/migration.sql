-- @idempotent-recoverable
--
-- 39 saints' biographies in the editors' own words, from the Church's own pages.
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
        'biography', 'The Pratulin Martyrs were Wincenty Lewoniuk and twelve companions, thirteen lay Greek Catholic men of the Podlasie region, most of them farmers, husbands and fathers. On 24 January 1874, at Pratulin, Russian troops fired on them as they gathered unarmed to defend their parish church, which the tsarist authorities wanted to place in Orthodox hands. They had refused to give up communion with the Catholic Church, and they kept their Eastern tradition. Pope John Paul II beatified them in Saint Peter''s Square on 6 October 1996 and said that they defended both the church where they fell and the Church entrusted to Peter.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vaticannews.va/en/pope/news/2026-09/pope-at-audience-remembers-polish-martyrs.html","https://www.vatican.va/content/john-paul-ii/la/apost_letters/1996/documents/hf_jp-ii_apl_19961006_apprehensis-servis.html","https://www.vatican.va/content/john-paul-ii/en/homilies/1999/documents/hf_jp-ii_hom_19990610_siedlce.html","https://www.vatican.va/content/john-paul-ii/it/homilies/1996/documents/hf_jp-ii_hom_19961006_beatificazione.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-pratulin-martyrs'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'On January 24, 1874, soldiers of the Imperial Russian Army%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'William Ireland, a Jesuit priest and martyr, was born in Lincolnshire in 1636 and educated at the English College at Saint-Omer. He entered the Society of Jesus at Watten, was ordained in 1667, and in 1677 came back to England as procurator of the English province, working in London. Titus Oates falsely accused the Jesuits of plotting to kill the king, and Ireland was arrested on 28 September 1678. He was convicted on false testimony although he showed that he had been away from London. He was hanged and quartered at Tyburn on 24 January 1679 together with the layman John Grove. He was beatified on 15 December 1929.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/08130a.htm","https://www.jesuit.org.sg/?p=7202"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-william-ireland'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'William Ireland, from Lincolnshire, was an English Jesuit%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Bretannio, a bishop of Tomis in Scythia, lived under the Arian emperor Valens. The 1916 Roman Martyrology names him on 25 January as a bishop who stood out in the Church for his holiness and for his zeal for the Catholic faith, and who opposed the emperor with courage.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/01-25.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-bretannio'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Bretannio, a bishop of Tomi in the fourth century,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Poppo of Stavelot, a monk and abbot, was born in 977 into a noble Flemish family. According to the Catholic Encyclopedia, a flame over his head and a shining lance turned him from a planned marriage to the monastic life, and he entered Saint-Thierry at Reims in 1005. He became prior of Saint-Vaast at Arras, and in 1020 Emperor Henry II made him abbot of the royal abbeys of Stavelot and Malmedy; in 1023 he also received Saint-Maximin at Trier. He spread the Cluniac reform to many monasteries. He died at Marchiennes on 25 January 1048 and was buried at Stavelot. The 1916 Roman Martyrology records him as an abbot renowned for miracles.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/12275a.htm","https://roman-martyrology.brandt.id.au/martyrs/01-25.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-poppo-of-stavelot'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A knight of noble descent, Saint Poppo turned to the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Praejectus, also called Prix, a bishop of Clermont in Auvergne, was assassinated at Volvic on 25 January 676. The Catholic Encyclopedia names him as the historian of the martyrs of Clermont. The 1916 Roman Martyrology lists him under 25 January together with Marinus, a man of God, both murdered by the leading men of that city.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/04053a.htm","https://roman-martyrology.brandt.id.au/martyrs/01-25.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-praejectus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A bishop of Clermont, Praejectus (also Prejectus or%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Teresa Grillo Michel, a widow and founder of the Little Sisters of Divine Providence, was born at Spinetta Marengo in the province of Alessandria on 25 September 1855, into a wealthy aristocratic family of Piedmont. She married Captain Giovanni Battista Michel of the Bersaglieri; they had no children, and after his death she gave herself wholly to the poor, caring for orphans, the elderly and the sick in Alessandria. Prayer before the Blessed Sacrament sustained her work and her missionary projects, which took her several times to Brazil. She died at Alessandria on 25 January 1944. Pope John Paul II beatified her at Turin on 24 May 1998.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/john-paul-ii/en/homilies/1998/documents/hf_jp-ii_hom_19980524.html","https://www.vatican.va/content/john-paul-ii/la/apost_letters/1998/documents/hf_jp-ii_apl_19980524_si-vis.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-teresa-grillo-michel'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Teresa Grillo Michel, known in religion as Maria Antonia,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Alberic of Cîteaux, a monk and abbot, is honoured by the Cistercians with Saints Robert and Stephen Harding as one of the founders of Cîteaux, and he was its second abbot. He succeeded Saint Robert, who was recalled to Molesme about a year after his election as abbot. Alberic gave the monks the white habit and placed the monastery directly under the protection of the Holy See. Saint Stephen Harding succeeded him.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/03792a.htm","https://newmelleray.org/?p=8523"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-alberic-of-citeaux'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A French monk and abbot, Alberic of Cîteaux (at times%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Ansurius, a bishop of Ourense in Galicia, held the see until 922. The Diocese of Ourense lists him among the saints who lived in Ourense and credits him with building San Esteban de Ribas de Sil.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://obispadodeourense.com/santos/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-ansurius'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Ansurius was a bishop in Galicia. In 915 he was made bishop%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Michał Kozal, an auxiliary bishop of Włocławek and a martyr of Dachau, was ordained a priest in 1918 and served as rector of the seminary at Gniezno from 1929. He was named auxiliary bishop of Włocławek in June 1939 and consecrated on 13 August 1939. When Bishop Karol Radoński left the country, he took over the duties of the diocese. He was arrested with priests and seminarians on 7 November 1939 and, after stays in transit camps, was taken to Dachau in 1941. He died there a martyr''s death on 26 January 1943. Pope John Paul II beatified him in 1987.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://diecezja.wloclawek.pl/swieci","https://www.vatican.va/content/john-paul-ii/en/homilies/1999/documents/hf_jp-ii_hom_19990607_bydgoszcz.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-micha-kozal'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Michał Kozal, a Polish Roman Catholic bishop, was noted for%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Paula of Rome, a widow and disciple of Saint Jerome, was born in Rome in 347 into one of the city''s first families. Widowed in 379, she became a model of Christian widowhood through the circle of Saint Marcella. She met Jerome in 382, left Rome with her daughter Eustochium in 385, visited the Holy Land and Egypt, and settled in Bethlehem, where a monastery for men and one for women were founded. Her generosity left her short of money. She died at Bethlehem in 404. The 1916 Roman Martyrology records her on 26 January and says Jerome wrote her life.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://newadvent.org/cathen/11582a.htm","https://roman-martyrology.brandt.id.au/martyrs/01-26.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-paula-of-rome'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Paula of Rome was a saint of ancient Rome, a Christian and%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Maria di Gesù Santocanale, baptized Carolina, a religious sister and founder of the Capuchin Sisters of the Immaculate of Lourdes, was born in Palermo on 2 October 1852. Drawn to Franciscan spirituality, she took the name Suor Maria di Gesù at Cinisi and received the habit of the Regular Tertiaries. In 1910 she was declared foundress of the Capuchin Sisters. She died at Cinisi on 27 January 1923. She was beatified at Monreale in June 2016 under Pope Francis, who canonized her in Rome on 15 May 2022.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/maria-di-gesu-santocanale.html","https://www.vatican.va/news_services/liturgy/libretti/2022/20220515-libretto-canonizzazione.pdf"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-carolina-santocanale'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Carolina Santocanale, an Italian nun of the Roman Catholic%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Giovanni Schiavo, a missionary priest of the Congregation of St Joseph, the Giuseppini del Murialdo, was born at Sant''Urbano near Montecchio Maggiore, Italy, and ordained in 1927. Sent to Brazil in 1931, he trained novices, directed schools and served as a parish priest. In 1946 he became the first Provincial Superior of the new Brazilian province. He also began institutions for poor children and adolescents, and supported the Murialdine Sisters. He died of liver cancer at Caxias do Sul in 1967. He was declared Venerable by Pope Francis on 14 December 2015, and beatified on 28 October 2017, under Pope Francis, after a healing in Brazil recognized as a miracle.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/giovanni-schiavo.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-giovanni-schiavo'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Giovanni Schiavo, CSI, was an Italian Catholic priest of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Julian, according to tradition the first bishop of Le Mans, is commemorated on 27 January. The 1916 Roman Martyrology says he was sent to that city by Saint Peter to preach the Gospel. The Acts of the church of Le Mans count him among the seventy-two disciples of Christ. The Catholic Encyclopedia observes that Monsignor Duchesne found impossible chronology in those Acts, and held that the earliest bishop of Le Mans whose time can be dated with certainty is Victurius.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/01-27.html","https://www.newadvent.org/cathen/09143b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-julian-of-le-mans'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Julian of Le Mans, honoured as Le Mans''s first bishop, is a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Julian, a martyr of Sora, is commemorated in the 1916 Roman Martyrology on 27 January. The Martyrology says he was arrested during the persecution under Antoninus and beheaded, because a pagan temple fell to the ground while he was being tortured. In this way he won the crown of martyrdom.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/01-27.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-julian-of-sora'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Julian was a martyr from Sora in Lazio, Italy, though%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Jurgis Matulaitis-Matulevičius, also called Giorgio Matulewicz, a bishop and founder, was born on 13 April 1871 at Lūginė in Lithuania, the youngest of eight children. Ordained a priest in 1898 at St Petersburg, he studied at Fribourg and taught in seminaries. He reformed the Marian Clerics Regular and became their Superior General in 1911. He also founded the Sisters of the Poor of the Immaculate Conception in 1918 and the Handmaids of Jesus in the Eucharist in 1924. Appointed Bishop of Vilnius in 1918, he later became titular archbishop of Aduli and Apostolic Visitor to Lithuania. He died at Kaunas on 27 January 1927. Pope John Paul II beatified him in Rome on 28 June 1987.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/giorgio-matulaitis-matulewicz.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-jurgis-matulaitis-matulevicius'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Jurgis Matulaitis-Matulevičius was a Catholic prelate of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Paul Joseph Nardini, a priest and founder of the Franciscan Sisters of the Holy Family, was born on 25 July 1821 at Germersheim, Germany. He was ordained at Speyer on 22 August 1846. From 1851 until his death he served the poor, largely Protestant parish of Pirmasens, where he was called the Father of the Poor. In 1855 he began the Poor Franciscans with four young women of the Third Order of St Francis. He died on 27 January 1862 of typhus caught after bringing Viaticum to a dying parishioner. Pope Benedict XVI recognized a miracle on 26 June 2006, and Nardini was beatified at Speyer on 22 October 2006, under Pope Benedict XVI.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_20061022_nardini_en.html","https://www.vatican.va/roman_curia/secretariat_state/card-bertone/2006/documents/rc_seg-st_20061022_beato-nardini_lt.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-paul-joseph-nardini'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Paul Joseph Nardini was a diocesan priest from Germany and%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Vitalian, a pope and bishop of Rome from 657 to 672, was a native of Segni, according to the Liber Pontificalis as cited by the Catholic Encyclopedia. He was elected after the death of Pope Eugene I and consecrated on 30 July 657. He restored relations with Constantinople, supported the Roman practices adopted at the Synod of Whitby, and sent Theodore of Tarsus, consecrated on 26 March 668, to be Archbishop of Canterbury. He died on 27 January 672 and was buried at St Peter''s. The 1916 Roman Martyrology lists him among the saints on 27 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/15484b.htm","https://roman-martyrology.brandt.id.au/martyrs/01-27.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-vitalian'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Pope Vitalian, bishop of Rome, held that office from 30%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Agatha Lin Zao, a catechist and martyr of China, was one of three catechists known as the Martyrs of Maokou in Guizhou province, with Jerome Lu Tingmei and Laurence Wang Bing. On the order of the mandarin of Maokou each was told to renounce the Christian religion. All three refused and were condemned to be beheaded, and they were put to death on 28 January 1858. Pope John Paul II canonized her on 1 October 2000, among Augustine Zhao Rong and his companions, martyrs in China.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_20001001_zhao-rong-compagni_en.html","https://www.vatican.va/news_services/liturgy/documents/ns_lit_doc_20000914_notification_en.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-agathe-lin-zhao'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Agatha Lin (林昭) was a Chinese saint and martyr, born in%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Ephrem the Syrian, a Doctor of the Church and a deacon of Edessa, was probably born at Nisibis or Edessa. He took up the religious life, devoted himself to Scripture, and became the greatest commentator of the school of Nisibis under Bishop James. When the Persians took Nisibis in 363 he settled at Edessa, where he taught, preached and wrote commentaries, hymns and sermons. He was ordained deacon but never became a priest, and during a famine he organized relief for the poor. The Catholic Encyclopedia gives his death as June 373. On 5 October 1920 Pope Benedict XV declared him a Doctor of the Universal Church.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/benedict-xv/en/encyclicals/documents/hf_ben-xv_enc_05101920_principi-apostolorum-petro.html","https://www.newadvent.org/cathen/05498a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-ephrem-the-syrian'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Ephrem the Syrian was a leading Christian theologian and%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Julian of Cuenca, a bishop and the second bishop of the Diocese of Cuenca in Spain, is its patron. A deed of July 1197 shows him as archdeacon of Calatrava. He is attested as bishop in early 1198 and was ordained at Toledo, and in 1201 he gave the cathedral chapter its first statute. The diocese remembers him as a peacemaker and administrator who supported rural parishes. By tradition he was born at Burgos and supported the poor by weaving baskets. The cathedral obituary records his death on 20 January 1208. His cult has continued since 1471, and Rome formally canonized him in 1595. The 1916 Roman Martyrology commemorates him on 28 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.diocesisdecuenca.es/nuestro-patron/","https://roman-martyrology.brandt.id.au/martyrs/01-28.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-julian-of-cuenca'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Julián of Cuenca, also called Saint Julián, was a Spanish%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Mosè Tovini, a diocesan priest of Brescia, was born at Cividate Camuno on 27 December 1877. He was ordained deacon on 10 March 1900 and priest in the cathedral of Brescia on 9 June 1900. He taught at the Brescia seminary from 1904, became a canon of the cathedral in 1923 and was the seminary''s rector from 1926. He died on 28 January 1930. He was beatified in the cathedral of Brescia on 17 September 2006, under Pope Benedict XVI.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/mose-tovini.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-mose-tovini'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Blessed Mosè Tovini was a Roman Catholic priest from Italy.%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Richard of Vaucelles, an English Cistercian abbot, was trained in the monastic life by Saint Bernard of Clairvaux. Bernard himself brought him to the abbey of Vaucelles, near Cambrai, which was Bernard''s thirteenth foundation, and entrusted its government to him. He died around 1160.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://nominis.cef.fr/contenus/saint/10677/Bienheureux-Richard-de-Vaucelles.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-richard-of-vaucelles'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'An English Cistercian monk, Richard of Vaucelles was named%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Aquilinus of Milan was a priest and martyr of the Church of Milan. The 1916 Roman Martyrology records that Arians pierced his throat with a sword and that he was crowned with martyrdom there. His body rests in a chapel bearing his name in the church of San Lorenzo in Milan. Authorities are unsure when he lived: the New Catholic Encyclopedia notes that the Breviary lessons, the martyrologies and Bollandist criticism link his death to the conflict with Arianism. His feast is 29 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/01-29.html","https://www.encyclopedia.com/religion/encyclopedias-almanacs-transcripts-and-maps/aquilinus-milan-st"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-aquilinus-of-milan'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Aquilinus of Milan, who is also called Aquilinus of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Bolesława Lament, a religious sister and founder of the Missionary Sisters of the Holy Family, was born at Łowicz, Poland, on 3 July 1862. She opened charitable and educational works and centres of spiritual care in Saint Petersburg, Mohylew and Zhytomyr and, after the First World War, in the Pinsk, Białystok and Vilnius regions. Her congregation twice lost all its property. The unity of Christians, especially between Catholics and the Orthodox, became the aim of her life. She died at Białystok on 29 January 1946. Pope John Paul II beatified her at Białystok on 5 June 1991.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/boleslava-lament.html","https://www.vatican.va/content/john-paul-ii/it/homilies/1991/documents/hf_jp-ii_hom_19910605_beatificazione-bialystok.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-boles-awa-lament'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Bolesława Maria Lament, a religious sister from Poland, was%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Bronisław Markiewicz, a priest and founder of religious congregations, was born at Pruchnik, Poland, on 13 July 1842 and was ordained on 15 September 1867. He served as a curate and parish priest, taught pastoral theology at the seminary of Przemyśl, and joined the Salesians in Italy, professing vows before Saint John Bosco on 25 March 1887. Moved by Saint John Bosco''s example, he gathered poor and orphaned youth at Miejsce Piastowe and later at Pawlikowice, and founded two congregations. He died on 29 January 1912. He was beatified on 19 June 2005, under Pope Benedict XVI.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/dam/wss/news_services/liturgy/saints/ns_lit_doc_20050424_markiewicz_en.html","https://www.vatican.va/content/benedict-xvi/la/apost_letters/documents/hf_ben-xvi_apl_20050604_beatifications-warsaw.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-bronis-aw-markiewicz'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Bronisław Markiewicz, SDB, was a Polish Roman Catholic%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Constantius of Perugia, a bishop of Perugia, is venerated as the principal patron of its diocese, which tradition says he effectively founded. The 1916 Roman Martyrology records him as a bishop and martyr at Perugia who died with companions for the faith. The diocese''s account of the passions places his martyrdom around the year 150, under Emperor Antoninus Pius, and says he was beheaded near Foligno. His body was brought back to Perugia and now lies in a Roman sarcophagus under the high altar of the church dedicated to him. His feast is 29 January; the city officially recognised his cult in 1310.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://diocesi.perugia.it/29-gennaio-san-costanzo/","https://roman-martyrology.brandt.id.au/martyrs/01-29.html","https://www.newadvent.org/cathen/11736a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-constantius-of-perugia'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Constantius of Perugia, who died c. 170 AD, is counted%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Dallán Forgaill, a poet and martyr of Ireland, was born in Connacht and was a relative of Saint Aidan of Ferns. The Catholic Encyclopedia describes him as the chief poet of his time. Tradition credits him with the Amra of Columcille, a eulogy of Saint Columba, which scholars date variously from about 575 to about 800 in its present form. He also wrote an Amra for Conall of Inishkeel, with whom he was buried in one grave. He is said to have been killed by pirates in 598 at Iniscol. His feast is 29 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/01440b.htm","https://nominis.cef.fr/contenus/saint/10674/Saint-Dallan-Forgaill.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-dallan-forgaill'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Dallán, or Dallán Forgaill, whose given name was%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'David Galván Bermúdez, a priest and martyr of Guadalajara, Mexico, was born there on 29 January 1881. He taught at the seminary of Guadalajara, helped organise a guild of shoemakers alongside his father, and showed great charity to the poor and to workers. On 30 January 1915 he was arrested while spiritually assisting wounded soldiers after a battle in the city and was shot by a firing squad. Pope John Paul II beatified him on 22 November 1992 and canonized him on 21 May 2000 in Saint Peter''s Square, among Cristóbal Magallanes and his companions.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/dam/wss/news_services/liturgy/saints/ns_lit_doc_20000521_galvan-bermudes_it.html","https://www.causesanti.va/it/santi-e-beati/cristobal-magallanes-jara.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-david-galvan-bermudez'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'David Galván Bermúdez was a Mexican Catholic priest killed%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Gildas, a British monk and abbot, was born into a noble British family, tradition says in the region of the Clyde. He was educated in Wales, became a priest in Ireland, and made a pilgrimage to Rome. He withdrew to the island of Houat off Brittany, then founded a monastery at Rhuys on the mainland at the request of the Bretons. He is the author of De excidio Britanniae, regarded as the earliest British history. He is said to have died about 570. The Catholic Encyclopedia notes that his medieval biographies contain errors. His feast is 29 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/06557c.htm","https://nominis.cef.fr/contenus/saint/526/Saint-Gildas.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-gildas'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Gildas, also called Gildas Badonicus, Gildas fab Caw and%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Julian Maunoir, a Jesuit priest and missionary in Brittany, was born on 1 October 1606 near Rennes. He entered the Society of Jesus in Paris, taught at the Jesuit college in Quimper, and learned Breton so that he could preach to country people. Ordained in 1637 and back in Brittany from 1640, he followed the methods of Michel Le Nobletz, using pictures and hymns in his parish missions, and he trained helpers who continued the work. He died at Plévin on 28 January 1683. Pope Pius XII declared him blessed on 20 May 1951.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.jesuit.org.sg/?p=7206","https://www.vatican.va/content/pius-xii/fr/speeches/1951/documents/hf_p-xii_spe_19510522_beato-maunoir.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-julian-maunoir'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Julien Maunoir was a Jesuit priest, born in France, who%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Aldegund, an abbess of Maubeuge, belonged to a family related to the Merovingian kings; her parents, Walbert and Bertilia, are themselves venerated as saints. Pressed to marry, she chose virginity and left home, and Amandus, bishop of Maastricht, gave her the veil. On the banks of the Sambre she built a small nunnery at Malbode, which grew into the famous Benedictine abbey of Maubeuge. The Catholic Encyclopedia dates her about 639 to 684 and gives 30 January as her feast, which the 1916 Roman Martyrology also assigns to her at Maubeuge in Hainaut.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/01279a.htm","https://roman-martyrology.brandt.id.au/martyrs/01-30.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-aldegund'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A Frankish Benedictine abbess, Aldegund (also Aldegundis or%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Armentarius, a bishop of Pavia, is commemorated on 30 January. The 1916 Roman Martyrology records him under that day as a bishop and confessor.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/01-30.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-armentarius-of-pavia'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Armentarius governed the see of Pavia as bishop from 711%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Balthild, a queen of the Franks and later a nun at Chelles, was a slave in the household of Erchinoald, mayor of the palace of Neustria, until King Clovis II freed her and married her in 649. After his death in 656 she governed as regent for her young son Clothaire III. She ended the trade in Christian slaves, opposed simony among the clergy, and founded hospitals and monasteries, among them Corbie and Chelles. She later withdrew to Chelles, lived there among the nuns serving the poor and sick, and died in 680. The Catholic Encyclopedia says Pope Nicholas I canonized her and that France keeps her feast on 30 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://newadvent.org/cathen/02348b.htm","https://roman-martyrology.brandt.id.au/martyrs/01-26.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-balthild'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Balthild became queen consort of Neustria and Burgundy%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Hyacintha Mariscotti, a nun of the Third Order of St. Francis, was born in 1585 at Vignanello near Viterbo and baptized Clarice. She entered the convent of St. Bernardine in Viterbo but for about ten years lived comfortably. After a grave illness she embraced real penance, wearing a worn habit, fasting, and praying devoutly to the Eucharist and the sufferings of Christ. During an epidemic at Viterbo she nursed the sick, and she started two confraternities, called the Sacconi, to help the poor, prisoners and the aged. She died at Viterbo on 30 January 1640. Pope Benedict XIII beatified her in 1726, and Pope Pius VII canonized her on 24 May 1807.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/07591c.htm","https://roman-martyrology.brandt.id.au/martyrs/01-30.html","https://www.causesanti.va/it/santi-e-beati/giacinta-marescotti.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-hyacintha-mariscotti'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Hyacintha Mariscotti, T.O.R., also called Hyacintha of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Maria Bolognesi, a lay woman of the diocese of Adria-Rovigo, was born on 21 October 1924 at Bosaro near Rovigo. She grew up in great poverty as one of eight children, with only elementary schooling. She worked in the fields, cared for younger children, and later gave herself to the sick, the poor and orphans, visiting patients and keeping night vigils in hospitals. In 1949 she offered herself as a victim for her brothers and sisters in the faith, especially priests. She died on 30 January 1980. She was beatified at Rovigo on 7 September 2013 under Pope Francis.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/roman_curia/secretariat_state/parolin/2013/documents/rc_seg-st_20130907_beata-maria-bolognesi_lt.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-maria-bolognesi'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Maria Bolognesi was an Italian Catholic. Debilitating%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Martina, a virgin and martyr of Rome, was the orphaned daughter of an ex-consul. During the persecution under Alexander Severus she professed Christianity openly, refused when ordered to return to idol worship, and was tortured and beheaded, in 226 or, more probably, 228 under Pope Urban I. On 25 October 1634 her relics were found in a crypt beneath an ancient church near the Mamertine prison that bore her name; Pope Urban VIII had that church repaired. The Catholic Encyclopedia notes that her surviving acts are late and embellished. Her feast is 30 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/09730a.htm","https://roman-martyrology.brandt.id.au/martyrs/01-30.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-martina-of-rome'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Martina of Rome was a Christian virgin who, according to%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Matthias, a bishop of Jerusalem in the second century, endured many trials under the Emperor Hadrian and nevertheless died in peace. The 1916 Roman Martyrology commemorates him on 30 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/01-30.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-matthias-of-jerusalem'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Matthias of Jerusalem was a Christian saint of the 2nd%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Mutien-Marie Wiaux, a Belgian religious brother of the Brothers of the Christian Schools, the institute of Saint John Baptist de La Salle, spent about sixty years in religious life. He served the college of Malonne quietly, assisting the music and drawing teachers and performing many small duties. Pupils and fellow brothers called him the Brother who always prayed. He visited the Lourdes grotto in the college garden every day and influenced children through catechism. Pope John Paul II canonized him on 10 December 1989, holding him up as a model of holiness in ordinary tasks, prayer, humility and service.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/john-paul-ii/it/homilies/1989/documents/hf_jp-ii_hom_19891210_fratel-wiaux.html","https://www.vatican.va/content/john-paul-ii/fr/speeches/1989/december/documents/hf_jp-ii_spe_19891211_pellegrini-belgio.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-mutien-marie-wiaux'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Mutien-Marie Wiaux, from Belgium, belonged to the Brothers%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Savina, a devout woman of Milan, went to her rest in the Lord as she prayed beside the grave of the holy martyrs Nabor and Felix. The 1916 Roman Martyrology commemorates her on 30 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/01-30.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-savina-of-milan'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Savina of Milan, a Christian martyr from Milan, was put to%';

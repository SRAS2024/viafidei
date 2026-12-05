-- @idempotent-recoverable
--
-- 20 saints' biographies in the editors' own words, from the Church's own pages.
--
-- WHY: these biographies were quoted word for word from Wikipedia (each page ended "Text
-- from Wikipedia (...), CC BY-SA 4.0"). Each is now new text written only from the Holy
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
-- changes only while it still holds the Wikipedia text (its opening words, and provenance
-- "wikipedia" or none as the import wrote it); afterwards the guard no longer matches.
SET LOCAL lock_timeout = '5s';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Adílio Daronch, a layman and martyr, was born on 25 October 1908 at Dona Francisca, in Rio Grande do Sul, Brazil. He was the third of eight children of Pedro Daronch and Judite Segabinazzi. As a boy he served faithfully at the altar and studied at the school founded by the Spanish priest Manuel Gómez González, whom he accompanied on pastoral journeys, including visits to the Kaingang people. In May 1924 soldiers led the two into a remote part of the forest near Três Passos, tied them to separate trees and shot them on 21 May 1924. On 16 December 2006 Pope Benedict XVI proclaimed the decree recognising that they were killed in hatred of the faith. Adílio was beatified on 21 October 2007 at Frederico Westphalen, Brazil, in the pontificate of Pope Benedict XVI.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_20071021_daronch_en.html","https://www.causesanti.va/it/santi-e-beati/manuel-gomez-gonzalez-e-adilio-da-ronch.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-adilio-daronch'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Adílio Daronch (25 October 1908 – 21 May 1924) was a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Alix Le Clerc, a religious sister and the co-founder of the Congregation of Notre Dame, was born on 2 February 1576 at Remiremont, France. After a serious illness she resolved to leave worldly life and give herself to God. On Christmas night 1597 she and four other young women consecrated themselves to God without vows or a convent. Together with Pierre Fourier, the priest of Mattaincourt, who drew up the first rules, she established a community of women devoted to the free education of girls. Its first school opened at Poussay in 1598, and many more followed in Lorraine and elsewhere in France. She took the religious name Thérèse de Jésus and died in 1622. Pope Pius XII beatified her in 1947.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.archivesvirtuelles-cnd.org/en/archives-gallery/portrait-sister-alix-le-clerc-named-mother-therese-de-jesus","https://www.vatican.va/content/pius-xii/fr/speeches/1947/documents/hf_p-xii_spe_19470505_beata-alessia-le-clerc.html","https://www.vatican.va/content/pius-xii/fr/speeches/1947.index.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-alix-le-clerc'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Alix Le Clerc, known as Mother Alix, was a French religious%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Aloisius (Luigi) Scrosoppi, a priest and the founder of the Sisters of Providence of Saint Cajetan of Thiene, was born on 4 August 1804 at Udine, in northern Italy. He entered the diocesan seminary at twelve and was ordained a priest in 1827; his two brothers also became priests. He gave himself to the poor, working with other priests and a group of young women teachers to shelter and educate the abandoned girls of the Casa delle Derelitte. His congregation began on 1 February 1837, when nine women gave up their jewellery to live in poverty. In 1846 he joined the Congregation of the Oratory of Saint Philip Neri. He died on the night of 3 April 1884. Pope John Paul II beatified him on 4 October 1981 and canonized him on 10 June 2001 in Saint Peter''s Square.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/luigi-scrosoppi.html","https://www.vatican.va/news_services/liturgy/saints/index_canoniz-beat_en.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-aloisius-scrosoppi'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Luigi Scrosoppi was an Italian priest of the Catholic%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Alphonse Marie Eppinger, a religious sister and the founder of the Sisters of the Most Holy Saviour, was born Elisabeth Eppinger on 9 September 1814 at Niederbronn-les-Bains in Alsace, the eldest of eleven children in a devout farming family. Poor health kept her in bed for long periods, and the Eucharist became the centre of her life. Because her bishop did not allow her to enter an existing order, in 1849 she moved with other young women into a small house, where they contemplated the heart of Jesus in the Gospel and served the sick and poor like the Good Samaritan. She took the name Alphonsa Maria in honour of Saint Alphonsus Liguori. She died at Niederbronn on 31 July 1867. She was beatified at Strasbourg on 9 September 2018, in the pontificate of Pope Francis.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/alfonsa-maria-eppinger.html","https://press.vatican.va/content/salastampa/it/bollettino/pubblico/2018/09/09/0622/01328.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-alphonse-marie-eppinger'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Alphonse-Marie Eppinger, SDR, born Elisabeth Eppinger, was%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Anna Maria Janer Anglarill, a religious sister and the founder of the Sisters of the Holy Family of Urgell, was born on 18 December 1800 at Cervera, in the province of Lleida, Spain, into a devout Christian family. In 1819 she joined the Daughters of Charity of Cervera, a diocesan institute under the bishop of Solsona whose sisters nursed the sick in the city hospital. She later founded the Institute of the Sisters of the Holy Family of Urgell, whose Rule the bishop approved in 1860. She spent her last years at the mother house in Talarn and died on 11 January 1885. She was beatified on 8 October 2011 at La Seu d''Urgell, Spain, under Pope Benedict XVI.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["http://www.causesanti.va/it/santi-e-beati/anna-maria-janer-anglarill.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-ana-maria-janer-anglarill'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Anna Maria Janer Anglarill, also called Maria Janer, was a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Giovanna Francesca della Visitazione Michelotti, a religious sister and the founder of the Little Sisters of the Sacred Heart of Jesus for the Poor Sick, was born on 29 August 1843 at Annecy in Savoy. She felt called to care for poor sick people and in 1863 entered a religious association at Lyon, taking the name Giovanna Francesca della Visitazione; that association was dissolved in 1871. In 1874 she began a new institute at Turin with two postulants, and it received approval in 1875. She died at Turin on 1 February 1888. Pope Paul VI beatified her on 1 November 1975.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/giovanna-francesca-della-visitazione-michelotti.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-anna-michelotti'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Giovanna Francesca Michelotti, born Anna Michelotti, was an%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'María Vicenta de Santa Dorotea Chávez Orozco, a religious sister and the founder of the Servants of the Most Holy Trinity and of the Poor, was born on 6 February 1867 at Cotija, Michoacán, Mexico, the youngest of four children. In 1892, while in hospital, she resolved to devote her life to the sick and poor. In 1895 she and two companions consecrated themselves to serving poor sick people. The congregation was founded on 12 May 1905 in Guadalajara and cares for the sick and the elderly. She professed canonical vows in 1911 and led the institute as superior general for about thirty years. She died on 30 July 1949 at the Hospital of the Most Holy Trinity in Guadalajara. Pope John Paul II beatified her on 9 November 1997 in Saint Peter''s Square.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/maria-vicenta-de-santa-dorotea-chavez-orozco.html","https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_19971109_orozco_po.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-dorotea-chavez-orozco'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Vicenta Chávez Orozco, also known by her religious name%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Enrique de Ossó y Cervelló, a priest and the founder of the Sisters of the Company of Saint Teresa of Jesus, was born on 16 October 1840 at Vinebre, in the diocese of Tortosa, Spain. He was ordained at Tortosa on 21 September 1867 and said his first Mass at Montserrat. He taught at the seminary, organised catechism classes in the city''s churches and, from 1872, published a monthly review on Saint Teresa of Ávila that ran for twenty-four years. In 1873 he founded an association of young women devoted to prayer and apostolic work, and his major work, the congregation of Teresian sisters, grew to serve on three continents. He died on 27 January 1896 at a Franciscan convent in Gilet, Valencia. Pope John Paul II beatified him on 14 October 1979 and canonized him in Madrid on 16 June 1993.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/enrique-de-osso.html","https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_19930616_de-osso_sp.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-enrique-de-osso-y-cervello'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Enric d''Ossó i Cervelló was a Spanish Catholic priest and%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Eugenia Ravasco, a religious sister and the founder of the Daughters of the Sacred Hearts of Jesus and Mary, was born on 4 January 1845 at Milan, the child of the banker Francesco Matteo Ravasco and the noblewoman Carolina Mozzoni Frosconi. On 6 December 1868, at Genoa, she founded her congregation. The diocese approved the institute in 1882, and it became of pontifical right in 1909. She died at the institute''s mother house in Genoa on 30 December 1900. Pope John Paul II declared her heroic virtues on 1 July 2000, recognised a miracle attributed to her intercession on 5 July 2002, and beatified her on 27 April 2003.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/eugenia-ravasco.html","https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_20030427_ravasco_en.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-eugenia-ravasco'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Eugenia Maria Ravasco was an Italian Roman Catholic nun of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Francisco Coll y Guitart, a priest of the Order of Preachers and the founder of the Dominican Sisters of the Annunciation, was born on 18 May 1812 at Gombrèn, in the diocese of Vic, Spain. He entered the Dominicans at Girona in 1830. When Spain suppressed religious orders in 1835 he had to leave his convent, and he was ordained a priest at Solsona on 28 May 1836. He became a missionary preacher, giving popular missions across Catalonia. On 15 August 1856 he founded his congregation, to give girls a Christian education. He died at Vic on 2 April 1875. Pope John Paul II beatified him on 29 April 1979, and Pope Benedict XVI canonized him in Saint Peter''s Square on 11 October 2009.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/francisco-coll-y-guitart.html","https://www.vatican.va/news_services/liturgy/saints/2009/ns_lit_doc_20091011_coll_en.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-francisco-coll-guitar'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Francisco Coll Guitart was a Spanish Catholic priest of the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Gaetana Sterni, a widow and the founder of the Daughters of the Divine Will, was born on 26 June 1827 at Cassola, in the province of Vicenza. Married young to Liberale Conte, she lost her husband suddenly and her baby soon afterwards. In 1853 she entered the Ricovero, a poorhouse at Bassano del Grappa, and spent thirty-six years there caring for the poor, the sick and the elderly. The first two sisters of the congregation she founded made their profession in 1865, and the Bishop of Vicenza approved its first rules in 1875. She died on 26 November 1889. Pope John Paul II beatified her on 4 November 2001.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/gaetana-sterni.html","https://www.vatican.va/news_services/liturgy/documents/ns_lit_doc_20011104_beat-sterni_it.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-gaetana-sterni'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Gaetana Sterni was an Italian Roman Catholic nun and the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Gaetano Errico, a priest and the founder of the Missionaries of the Sacred Hearts of Jesus and Mary, was born on 19 October 1791 at Secondigliano, near Naples. He was ordained on 23 September 1815, taught for about twenty years and served in the parish of Saints Cosmas and Damian. He built the church of Our Lady of Sorrows at Secondigliano, blessed on 9 December 1830, and gathered the community that became his congregation. Its statutes were approved in 1836, and Pope Pius IX confirmed it by an apostolic brief on 7 August 1846, after which Errico became Superior General. He died at Secondigliano on 29 October 1860. Pope John Paul II beatified him on 14 April 2002, and Pope Benedict XVI canonized him on 12 October 2008.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/saints/2008/ns_lit_doc_20081012_errico_en.html","https://www.causesanti.va/it/santi-e-beati/gaetano-errico.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-gaetano-errico'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Gaetano Errico, MSSCC was an Italian Catholic priest from%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Genoveva Torres Morales, a religious sister and the founder of the Congregation of the Sacred Heart of Jesus and the Holy Angels, was born on 3 January 1870 at Almenara, in the province of Castellón, Spain. With two companions she began the Angelic Society, which grew into the institute known as the Angelicas. The Holy See gave it pontifical approval in 1953. She died at Zaragoza on 5 January 1956. Pope John Paul II beatified her on 29 January 1995, and on 4 May 2003 he canonized her at Madrid.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/genoveva-torres-morales.html","https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_20030504_torres-morales_en.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-genoveva-torres-morales'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Genoveva Torres Morales was a Spanish Roman Catholic nun%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Giovannina Franchi, a religious sister and the founder of the Sisters Nurses of Our Lady of Sorrows, was born on 24 June 1807 at Como, the daughter of the magistrate Giuseppe Franchi and Giuseppina Mazza. In 1853, encouraged by her spiritual director, Canon Giovanni Crotti, she began to care for the suffering. With three companions she opened a first house for the sick and convalescent on Via Vitani in Como, and she also visited the sick in their homes. Bishop Giuseppe Marzorati approved her rule of life. She died on 23 February 1872 after catching smallpox while nursing the sick. She was beatified on 20 September 2014 under Pope Francis.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/giovannina-franchi.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-giovannina-franchi'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Giovannina Franchi was an Italian Roman Catholic professed%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Giulia Salzano, a religious sister and the founder of the Sisters Catechists of the Sacred Heart, was born on 13 October 1846 at Santa Maria Capua Vetere, in the province of Caserta. Trained as a primary teacher, she taught in the municipal school at Casoria, near Naples, from 1865, and gave herself to catechesis, devotion to the Sacred Heart, the Eucharist and the Virgin Mary. On 21 November 1905 she founded her congregation. She died on 17 May 1929, having examined about a hundred children for First Communion the day before. Pope John Paul II beatified her on 27 April 2003, and Pope Benedict XVI canonized her on 17 October 2010.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/giulia-salzano.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-giulia-salzano'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Giulia Salzano was an Italian Roman Catholic professed%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Giuseppina Gabriella Bonino, a religious sister and the founder of the Congregation of the Sisters of the Holy Family of Savigliano, was born on 5 September 1843 at Savigliano, in the province of Cuneo. She grew up in a wealthy and devout family and looked after her parents until their deaths. She then became a mother figure to many girls and young women who had no family. Her charism was family-style charity, and the congregation she founded educates orphans and assists the poor and the sick. She died on 8 February 1906 of a sudden pneumonia. Pope John Paul II beatified her in Saint Peter''s Square on 7 May 1995.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/giuseppina-gabriella-bonino.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-giuseppina-gabriela-bonino'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Giuseppina Gabriela Bonino, also known by her religious%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'José María de Yermo y Parres, a priest and the founder of the Servants of the Sacred Heart of Jesus and of the Poor, was born on 10 November 1851 at the Jalmolonga estate in Malinalco, in the State of Mexico. His mother died fifty days after his birth. He was ordained a priest on 24 August 1879 for the diocese of León. On 13 December 1885 he opened the Asylum of the Sacred Heart on the hill of Calvario, which began his congregation. He died at Puebla de los Ángeles on 20 September 1904. Pope John Paul II beatified him on 6 May 1990 at the Basilica of Our Lady of Guadalupe in Mexico City and canonized him on 21 May 2000 in Saint Peter''s Square.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/jose-maria-de-yermo-y-parres.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-jose-maria-de-yermo-y-parres'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'José María de Yermo y Parres was a Mexican Roman Catholic%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Louise-Thérèse de Montaignac de Chauvance, a consecrated virgin and the founder of the Oblates of the Sacred Heart of Jesus, was born on 14 May 1820 at Le Havre, France. On 8 September 1843 she vowed herself to the Sacred Heart. She began works for rural churches in 1848, an orphanage at Moulins in 1852 and a work of reparative adoration in 1854. In March 1874 she founded the Pious Union of the Oblates, approved by the Bishop of Moulins; the Holy See approved the congregation on 4 October 1881. She died at Montluçon on 27 June 1885. Pope John Paul II beatified her on 4 November 1990.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/louise-therese-de-montaignac-de-chauvance.html","https://www.vatican.va/content/john-paul-ii/it/homilies/1990/documents/hf_jp-ii_hom_19901104_quattro-beatificaz.html","https://oblatesducoeurdejesus.org/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-louise-therese-de-montaignac'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Louise-Thérèse de Montaignac de Chauvance was a French%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Tiburcio Arnáiz Muñoz, a Jesuit priest and the co-founder of the Missionaries of the Rural Doctrines, was born on 11 August 1865 at Valladolid, Spain. After about twelve years as a diocesan priest he entered the Society of Jesus. At Málaga he was a zealous confessor and preacher, and he opened schools and workshops for the poor in the city''s poorest districts, the corralones. He also drew lay women into rural catechesis, and they became the Missionaries of the Rural Doctrines. He died at Málaga on 18 July 1926, of bronchopneumonia caught while preaching a novena to the Sacred Heart. He was beatified at Málaga on 20 October 2018 under Pope Francis.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/tiburcio-arnaiz-munoz.html","https://www.causesanti.va/it/archivio-del-dicastero-cause-santi/promulgazione-decreti/decreti-pubblicati-nel-2016.html","https://www.causesanti.va/it/celebrazioni/beatificazioni/2018/10/20.html","https://press.vatican.va/content/salastampa/es/bollettino/pubblico/2018/10/20/bec.html","https://diocesismalaga.es/beato-tiburcio-arnaiz"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-tiburcio-arnaiz-munoz'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Tiburcio Arnaiz Muñoz was a Spanish Roman Catholic priest%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Thérèse Couderc, a religious sister and the co-founder of the Sisters of the Cenacle, was born on 1 February 1805 at Mas de Sablières, in the Ardèche region of France. At La Louvesc she worked with Father Terme to turn a hostel for women into a house of retreat, and she is regarded as the first religious of the Cenacle. In 1828 Father Terme made her superior of the community there, but she was later asked to step down. She died at Lyon on 26 September 1885, and her body rests at La Louvesc. Pope Pius XII beatified her on 4 November 1951, and Pope Paul VI canonized her on 10 May 1970.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/teresa-couderc.html","https://cenacle-gen.org/en/saint-therese-couderc/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-therese-couderc'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Thérèse Couderc, born Marie-Victoire Couderc, was a French%';

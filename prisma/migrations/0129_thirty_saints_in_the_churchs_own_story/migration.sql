-- @idempotent-recoverable
--
-- 30 saints' biographies in the editors' own words, from the Church's own pages.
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
        'biography', 'Eugénie Joubert, a religious sister, was born on 11 February 1876 at Yssingeaux in France. She joined the Sisters of the Holy Family of the Sacred Heart, made her novitiate at Saint-Denis in 1896 and professed her vows in 1897. She spent her working life teaching catechism to children and preparing them for first confession and first communion. Falling gravely ill in 1902, she lived in Rome from April 1903 to May 1904, then returned to Liège, where she was confined to bed. She died there on 2 July 1904. Pope John Paul II beatified her on 20 November 1994.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/eugenie-joubert.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-eugenie-joubert'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Eugénie Joubert was a French Roman Catholic professed%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Ippolito Galantini, a layman and the founder of the Congregation of Christian Doctrine, was born on 12 October 1565 at Florence. While still young he began gathering people to teach the poor and the faithful the Christian religion. His congregation, placed under the patronage of Saint Francis, spread to Lucca, Pistoia, Modena and other cities; Pope Clement VIII dedicated its oratory in 1602, and Pope Leo XII confirmed its statutes on 17 September 1824. The Florentines called its members Vanchetoni for their modesty. Galantini died at Florence on 20 March 1619. Pope Leo XII beatified him on 13 May 1825.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/08097b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-ippolito-galantini'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Ippolito Galantini was an Italian Roman Catholic and the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Jean-Martin Moye, a priest and the founder of the Sisters of Divine Providence, was born on 27 January 1730 at Cutting in Lorraine. He was ordained for the diocese of Metz on 9 March 1754. Troubled by the ignorance and poverty of country people, he began in 1762 to send women to teach in remote villages, which gave rise to his sisters. He later served as a missionary in Sichuan, China, where he organised a community of women called the Christian Virgins. Driven into exile by the Revolution, he went to Trier, where he died in 1793 caring for the sick. Pope Pius XII beatified him on 21 November 1954.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["http://newadvent.org/cathen/10609a.htm","https://www.divine-providence-stjean.org/en/65th-anniversary-of-the-beatification-of-jean-martin-moye/","https://www.divine-providence-stjean.org/en/origin-and-history/","https://www.bdcconline.net/en/stories/moye-jean-martin"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-jean-martin-moye'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Jean-Martin Moye was a French Catholic priest who served as%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'John Nelson, a martyr and a priest of the Society of Jesus, was born in 1534 at Skelton, near York. He studied at Douay from 1573 and was ordained priest at Binche in Hainault on 11 June 1576. He was arrested in London on 1 December 1577. Condemned for treason after calling the queen a schismatic, he became a Jesuit while in prison, shortly before his death. He was put to death at Tyburn on 3 February 1578, reportedly forgiving the queen and those responsible for his death as he died. He was beatified on 29 December 1886 under Pope Leo XIII.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/08466d.htm","https://www.vatican.va/roman_curia/pontifical_academies/cult-martyrum/martiri/002.html","https://www.causesanti.va/it/celebrazioni/beatificazioni/1886/12/29.html","https://www.jesuits.global/saint-blessed/blessed-john-nelson/","https://www.causesanti.va/it/santi-e-beati/40-martiri-di-inghilterra-e-galles.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-john-nelson'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'John Nelson (1535 – 3 February 1578) was an English Jesuit%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Luigi Caburlotto, a priest and the founder of the Daughters of Saint Joseph, was born on 7 June 1817 at Venice. A diocesan priest and educator, he was ordained on 24 September 1842 and in 1849 became parish priest of San Giacomo dell''Orio. He directed the Manin institute for boys in Venice, and in 1850 he founded the Congregation of the Daughters of Saint Joseph. He died on 9 July 1897, assisted by the Patriarch Giuseppe Sarto, later Saint Pius X. He was beatified at Venice on 16 May 2015 under Pope Francis.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/luigi-caburlotto.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-luigi-caburlotto'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Luigi Caburlotto (7 June 1817 – 9 July 1897) was an Italian%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Marcantonio Durando, a priest and the founder of the Sisters of Jesus of Nazareth, was born on 22 May 1801 at Mondovì in Piedmont. He entered the Congregation of the Mission, hoping to be a missionary in China, and was ordained on 12 June 1824. He preached missions across Piedmont, brought the Daughters of Charity to northern Italy, and from 1837 until his death led the Congregation of the Mission''s northern Italian province. On 21 November 1865 he entrusted the first postulants of a new community to Luigia Borgiotti; it became the Sisters of Jesus of Nazareth. He died at Turin on 10 December 1880. Pope John Paul II beatified him on 20 October 2002.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/marcantonio-durando.html","https://www.causesanti.va/it/celebrazioni/beatificazioni/2002/10/20.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-marcantonio-durando'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Marcantonio Durando was an Italian Roman Catholic priest%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'María del Tránsito de Jesús Sacramentado, a religious sister and the founder of the Franciscan Tertiary Missionaries of Argentina, was born Dolores Cabanillas on 15 August 1821 at Santa Leocadia, now Carlos Paz, in the province of Córdoba. After her mother''s death in 1858 she entered the Franciscan Third Order. On 8 December 1878 she began the congregation with Teresa Fronteras and Brígida Moyano, and they made their first profession on 2 February 1879. The congregation was joined to the Franciscan Order in 1880. She died on 25 August 1885. Pope John Paul II beatified her on 14 April 2002.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/maria-del-transito-de-jesus-sacramentado.html","https://www.vatican.va/news_services/liturgy/2002/documents/ns_lit_doc_20020414_transito_en.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-maria-del-transito-cabanillas'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'María del Tránsito Cabanillas was an Argentine Roman%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'María Guadalupe García Zavala, a religious sister and the co-founder of the Servants of Saint Margaret Mary and of the Poor, was born Anastasia Guadalupe García Zavala on 27 April 1878 at Zapopan, Jalisco, in Mexico. A nurse by profession, she took private vows on 8 December 1901, the year she helped establish the congregation, and served as its superior general for life. She died at Guadalajara on 24 June 1963. Pope John Paul II beatified her on 25 April 2004, and Pope Francis canonized her on 12 May 2013.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/maria-guadalupe-garcia-zavala.html","https://www.vatican.va/content/francesco/en/events/event.dir.html/content/vaticanevents/en/2013/5/12/papa-francesco_20130512_omelia-canonizzazioni.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-maria-guadalupe-garcia-zavala'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'María Guadalupe García Zavala – born Anastasia Guadalupe%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'María Inés Teresa del Santísimo Sacramento, a religious sister and the founder of the Missionary Clarisses of the Blessed Sacrament, was born Manuela de Jesús Arias Espinosa on 7 July 1904 at Ixtlán del Río in Nayarit, Mexico. She entered religious life in 1929. In 1944 the archbishop of Cuernavaca approved a monastery in his diocese, and in 1951 the Holy See approved its change into a missionary congregation. In 1979 she founded the Missionaries of Christ for the Universal Church, a male branch. She died on 22 July 1981 in Rome. She was beatified on 21 April 2012 under Pope Benedict XVI.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/maria-agnese-teresa-del-ss-mo-sacramento.html","https://www.vatican.va/spirit/documents/spirit_20010209_arias_en.html","https://www.vatican.va/content/benedict-xvi/es/angelus/2012/documents/hf_ben-xvi_reg_20120422.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-maria-ines-teresa-arias'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Manuela de Jesús Arias Espinosa, also known by her%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Maria Margherita Caiani, a religious sister and the founder of the Franciscan Minim Sisters of the Sacred Heart, was born Maria Anna Caiani on 2 November 1863 at Poggio a Caiano near Prato. She first joined the Bettine Sisters at Campi Bisenzio but left, feeling called to something else, and opened a school for poor children. The bishop of Pistoia approved a first rule and habit, and on 15 December 1902 she took the habit with the first five sisters. The congregation, which educates the young and nurses the sick, received papal approval in 1926. She died at Florence on 8 August 1921. Pope John Paul II beatified her on 23 April 1989.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/maria-margherita-caiani.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-maria-margherita-caiani'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Maria Anna Rosa Caiani was an Italian Roman Catholic nun%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Maria Theresia Haze, a religious sister and the founder of the Daughters of the Cross, was born on 28 February 1782 at Liège, into a wealthy Christian family. Baptized Joanna, she opened a school in a poor quarter of the city and on 8 September 1833 founded the Daughters of the Cross. The sisters began with education and went on to nurse the sick in their homes and to care for orphans, for women and girls rescued from prostitution, and for women in prison. She died on 7 January 1876, and was regarded as a holy woman. Pope Pius XII declared her virtues heroic in 1941, and Pope John Paul II beatified her on 21 April 1991.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/john-paul-ii/la/apost_letters/1991/documents/hf_jp-ii_apl_19910421_videbunt-in-quem.html","https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_list_blesseds-jp-ii_en.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-maria-theresia-haze'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Jeanne Haze, also known by her religious name Marie-Thérèse%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Marie Rose Durocher, a religious sister and the founder of the Sisters of the Holy Names of Jesus and Mary, was born on 6 October 1811 at Saint-Antoine-sur-Richelieu in Canada, the youngest of ten children, and was baptized Eulalia. Her fragile health kept her out of the existing communities, so for thirteen years she kept house for her priest brother and led the charitable work of his parish. At the request of the Bishop of Montreal she founded a congregation at Longueuil to teach and form girls in the faith. She died on 6 October 1849. Pope John Paul II beatified her on 23 May 1982.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/john-paul-ii/la/apost_letters/1982/documents/hf_jp-ii_apl_19820523_sicut-mater.html","https://www.vatican.va/content/john-paul-ii/it/homilies/1982/documents/hf_jp-ii_hom_19820523_beati.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-marie-rose-durocher'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Marie-Rose Durocher, SNJM was a Canadian Catholic religious%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Mykolas Giedraitis, known in Polish as Michał Giedroyć, a layman and professed religious of the Order of Saint Augustine, was born about 1420 at Giedrojce in Lithuania. He died at Kraków on 4 May 1485. He was buried in the Church of Saint Mark in that city, where his reputation for holiness spread and the veneration of him never ceased. On 7 November 2018 Pope Francis authorized the decree on his heroic virtues and the confirmation of his veneration from time immemorial, an equivalent beatification. The Mass of thanksgiving for his beatification was celebrated at Kraków on 8 June 2019.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://press.vatican.va/content/salastampa/en/bollettino/pubblico/2018/11/08/181108b.html","https://press.vatican.va/content/salastampa/en/bollettino/pubblico/2019/06/08/190608e.html","https://www.vaticannews.va/lt/baznycia/news/2021-05/pal-mykolas-giedraitis.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-mykolas-giedraitis'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Blessed Michał Giedroyć was a Lithuanian Roman Catholic%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Paulina of the Agonizing Heart of Jesus, born Amabile Lucia Visintainer, a religious sister and the founder of the Little Sisters of the Immaculate Conception, was born on 16 December 1865 at Vigolo Vattaro in the Trentino, Italy, to poor Catholic parents. Her family emigrated to Brazil in 1875. In 1890 she and a friend, Virginia Nicolodi, began caring for the sick, and from this the congregation grew. She served as superior general and cared for orphans, former slaves and the elderly. She died on 9 July 1942. Pope John Paul II beatified her on 18 October 1991 at Florianópolis and canonized her on 19 May 2002.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/2002/documents/ns_lit_doc_20020519_paulina_en.html","https://www.vatican.va/content/john-paul-ii/en/homilies/2002/documents/hf_jp-ii_hom_20020519_canonization.html","https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_list_blesseds-jp-ii_en.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-paulina'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Pauline of the Agonizing Heart of Jesus, C.I.I.C., was a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Rafaela Porras y Ayllón, a religious sister and the founder of the Handmaids of the Sacred Heart of Jesus, was born on 1 March 1850 at Pedro Abad, near Córdoba, Spain. After her parents died, she and her sister Dolores gave themselves to prayer and charity, and together they became founders of the institute, devoted to adoring the Blessed Sacrament and educating young women, with a preference for the poor. She led it for sixteen years, until she was removed from office on unfounded grounds, which she accepted humbly. She died at Rome on 6 January 1925. She was beatified under Pope Pius XII in May 1952 and canonized by Pope Paul VI on 23 January 1977.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/paul-vi/es/homilies/1977/documents/hf_p-vi_hom_19770123.html","https://www.vatican.va/content/pius-xii/es/speeches/1952/documents/hf_p-xii_spe_19520519_pilgrims-rafaela.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-rafaela-porras-y-ayllon'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Rafaela Porras Ayllón, religious name Mary of the Sacred%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Rita Pujalte Sánchez, a religious sister and martyr, was born in 1853 at Aspe, in the province of Alicante, Spain. She took the habit of the Sisters of Charity of the Sacred Heart of Jesus in 1888, made her temporary vows on 21 June 1890, held important offices in the institute from 1891, among them novice mistress, and in 1900 was elected superior general, an office she held until 1928. She then retired to Saint Susanna''s College in Madrid and stayed with the orphans in her care during the religious persecution. On 20 July 1936 she was taken from the college and shot on a lonely road near the cemetery of Canillejas. Pope John Paul II beatified her at Rome on 10 May 1998.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/john-paul-ii/la/apost_letters/1998/documents/hf_jp-ii_apl_19980510_venit-sponsus.html","https://www.vatican.va/content/john-paul-ii/en/homilies/1998/documents/hf_jp-ii_hom_10051998.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-rita-josefa-pujalte-sanchez'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Rita Josefa Pujalte Sánchez also known by her religious%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Sancja Szymkowiak, baptized Janina and a religious sister of the Daughters of Our Lady of Sorrows, was born on 10 July 1910 at Możdżanów in Poland. She studied letters at the University of Poznań, spent a year with the Oblate Sisters of the Sacred Heart in France, and in 1936 entered the Poznań congregation. She made her first vows on 30 July 1938 and her perpetual vows on 6 July 1942. During the German occupation she cared for soldiers and foreign prisoners, who called her an angel of goodness. Tuberculosis ended her life on 29 August 1942. Pope John Paul II beatified her at Kraków on 18 August 2002.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/john-paul-ii/la/apost_letters/2002/documents/hf_jp-ii_apl_20020818_et-si-distribuero.html","https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_20020818_szymkowiak_en.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-sancja-szymkowiak'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Janina Szymkowiak - in religious Sancja - was a Polish%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Symeon Lukach, a bishop and martyr of the Ukrainian Greek Catholic Church, was born on 7 July 1893 at Starunia, in the Stanislaviv region, to villagers who worked the land. He entered the seminary in 1913 and was ordained a priest in 1919 by Bishop Hryhory Khomyshyn. He taught at the Stanislaviv seminary until April 1945, when he is believed to have been secretly ordained a bishop. The Soviet security police arrested him on 26 October 1949 and held him until 11 February 1955. Arrested again in July 1962, he contracted tuberculosis in prison and died on 22 August 1964. Pope John Paul II beatified him on 27 June 2001.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/documents/ns_lit_doc_20010627_carneckyj_en.html","https://www.vatican.va/news_services/liturgy/saints/20010626_beatif_ucraina_en.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-symeon-lukach'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Symeon Lukach (Ukrainian: Симеон Лукач; 7 July 1893 – 22%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Thomas Alfield, also spelled Aufield, a priest and martyr, was born in Gloucestershire. He studied at Eton and Cambridge, crossed to Douai in 1576 to train for the priesthood, and was ordained and sent out from Reims in 1581. He ministered chiefly in the north of England and was imprisoned in the Tower of London in 1582. Under pressure he briefly lapsed, then repented. In 1584 he began distributing Dr. Allen''s book in defence of persecuted Catholics. Arrested again and condemned, he was hanged at Tyburn on 6 July 1585, with the layman Thomas Webley. He is honoured as Blessed.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/14663a.htm","https://www.vatican.va/roman_curia/pontifical_academies/cult-martyrum/martiri/009.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-thomas-aufield'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Thomas Aufield (1552 – 6 July 1585), also called Thomas%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Thomas Garnet, a Jesuit priest and martyr, was born about 1575 at Southwark in London. He entered the college at Saint-Omer in 1592, set out for the English seminary at Valladolid in 1595 but was captured at sea; after his escape he reached Valladolid in March 1596 and was ordained in 1599. After his return he worked in England and was arrested in 1605 near Warwick. He spent months in the Tower of London and was banished in 1606 with other priests. He came back in 1607, was arrested again within weeks and was promised that he would live if he swore the Oath of Allegiance. He refused and was hanged at Tyburn on 23 June 1608. Pope Paul VI canonized him on 25 October 1970 among the Forty Martyrs of England and Wales.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/06388a.htm","https://www.vatican.va/roman_curia/pontifical_academies/cult-martyrum/martiri/002.html","https://www.vatican.va/content/paul-vi/it/homilies/1970/documents/hf_p-vi_hom_19701025.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-thomas-garnet'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Thomas Garnet, SJ was an English Jesuit priest who was%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Tommaso da Olera, a Capuchin friar and lay brother, was born in 1563 at Olera, a hamlet of Alzano Lombardo in Italy. The son of peasants, he worked as a shepherd and had no schooling. At seventeen he entered the Capuchins at Verona, where he learned to read and write and was sent out to beg for the community. He later served at Vicenza, Rovereto and Padua, where he was doorkeeper. Known as a preacher, he became a spiritual adviser at the courts of Bavaria and of Emperor Ferdinand II. In 1619 Archduke Leopold called him to Innsbruck to help restore Catholicism in Tyrol. He died at Innsbruck on 3 May 1631. He was beatified on 21 September 2013 under Pope Francis.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/tommaso-da-olera.html","https://press.vatican.va/content/salastampa/it/bollettino/pubblico/2012/05/10/0266/00631.html","https://www.causesanti.va/it/celebrazioni/beatificazioni/2013.francesco.html","https://www.vatican.va/content/francesco/it/angelus/2013/documents/papa-francesco_angelus_20130922_cagliari.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-tommaso-da-olera'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Tommaso da Olera - born Tommaso Acerbis was a Roman%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Vincenzo Grossi, a priest and the founder of the Daughters of the Oratory, was born on 9 March 1845 at Pizzighettone in Italy. The son of a miller, he entered the seminary in 1864 and was ordained on 22 May 1869. After serving as a curate in several villages, he became pastor at Regona and then at Vicobellignano, where he worked especially for the education of poor and country youth and was known for hearing confessions and preaching. From about 1885 small groups of women gathered under his guidance to help parish priests with catechesis, schooling and oratory work; Bishop Geremia Bonomelli approved their constitutions in 1901. Grossi died on 7 November 1917. Pope Paul VI beatified him on 1 November 1975, and Pope Francis canonized him on 18 October 2015.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/vincenzo-grossi.html","https://press.vatican.va/content/salastampa/it/bollettino/pubblico/2015/10/18/0796/01759.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-vincenzo-grossi'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Vincenzo Grossi was an Italian Roman Catholic priest and%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Jacques Hamel, a priest of the Archdiocese of Rouen, was born on 30 November 1930 at Darnétal in Seine-Maritime, France. He was ordained at Rouen on 30 June 1958 and served as a curate at Petit-Quevilly and Sotteville-lès-Rouen, then as pastor of Saint-Pierre-lès-Elbeuf and of Cléon. From 2000 he worked at Saint-Étienne-du-Rouvray, and from 2005 as an auxiliary priest there. On 26 July 2016 he was killed in the church of Saint-Étienne-du-Rouvray while celebrating Mass. Pope Francis waived the usual five-year waiting period, and the diocesan inquiry into his cause opened at Rouen on 20 May 2017 and closed on 9 March 2019, after which the file was sent to Rome for study as a possible martyrdom.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://eglise.catholique.fr/actualites/441768-pere-jacques-hamel-1930-2016/","https://eglise.catholique.fr/actualites/477543-session-de-cloture-de-lenquete-diocesaine-vue-de-beatification-pere-jacques-hamel/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-jacques-hamel'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Jacques Hamel was a French Catholic priest who served in%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Nano Nagle, a religious sister and the founder of the Sisters of the Presentation of the Blessed Virgin Mary, was born in 1718 at Ballygriffin, in the Cork area of Ireland. She was educated in France, then returned to Cork, where Catholic schooling was forbidden, and quietly gathered poor children to teach them. Within a year she had opened seven schools, and she also founded a home for aged women. Finding that the Ursuline rule did not allow the care of the sick and poor she wanted, she established the Presentation Sisters in 1775. She died at Cork on 26 April 1784. On 31 October 2013 Pope Francis authorized the decree recognizing her heroic virtues, and she is called Venerable.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://press.vatican.va/content/salastampa/it/bollettino/pubblico/2013/10/31/0712/01597.html","https://www.newadvent.org/cathen/12397a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-nano-nagle'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Honora "Nano" Nagle was an Irish Catholic religious sister%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'María Luisa Josefa of the Most Blessed Sacrament, a religious sister and the founder of the Carmelite Sisters of the Sacred Heart, was born as María Luisa de la Peña Navarro on 21 June 1866 at Atotonilco el Alto in Jalisco, Mexico. At fifteen she married the physician Pascual Rojas, who died in 1896, leaving her a widow. On 24 December 1904 she and six companions began the community life regarded as the founding of her congregation. She cared for the sick and for orphans. In June 1927, fleeing the religious persecution in Mexico, she crossed into the United States, and later she returned to live in Mexico. She died on 11 February 1937 at Guadalajara. She was declared Venerable by a decree on her heroic virtues in 2000.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://press.vatican.va/content/salastampa/it/bollettino/pubblico/2000/07/01/0420/01510.html","https://carmelitesistersocd.com/foundress/ml-timeline/","https://carmelitesistersocd.com/favors/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-maria-luisa-josefa'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'María Luisa Josefa of the Most Blessed Sacrament, also%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Juliana Falconieri, a religious sister and the founder of the Mantellate, the women''s branch of the Servants of Mary, was born in 1270 into a noble family of Florence. She was a niece of Saint Alexis Falconieri, one of the seven founders of the Servite Order. About 1285 she received the habit of the Third Order of the Servites. In 1305 she and several companions began living in a house of their own, the first convent of the Sisters of the Third Order of Servites; their black cloaks gave them the name Mantellate, and they gave themselves to the sick and to works of mercy. She remained their superior until she died in June 1341. She was beatified on 26 July 1678 and canonized by Pope Clement XII on 16 June 1737.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/giuliana-falconieri.html","https://www.causesanti.va/it/celebrazioni/beatificazioni/1678/07.html","https://www.newadvent.org/cathen/08556a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-juliana-falconieri'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Juliana Falconieri, O.S.M., was the Italian foundress of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'John of Matha, a priest and the founder of the Order of the Most Holy Trinity, was born at Faucon de Barcelonnette, a village in the French Alps, on 24 June 1154 (the Order also gives 1160). A doctor of the University of Paris, he was ordained by Bishop Maurice de Sully and celebrated his first Mass on 28 January 1193. With the hermit Felix of Valois at Cerfroid, near Paris, he conceived an order devoted to freeing Christians held captive. Pope Innocent III approved its Rule on 17 December 1198. John spent his last years in Rome and died there on 17 December 1213. The Order states that Pope Alexander VII recognized and confirmed his long-standing cult, and his feast is kept on 17 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.trinitari.org/en/trinitarian-saints/","https://www.trinitari.org/en/history/","https://www.newadvent.org/cathen/15045d.htm","https://trinitarians.org/pages/our-roots","https://www.vatican.va/content/francesco/it/letters/2013/documents/papa-francesco_20131217_ministro-trinitari.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-john-of-matha'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'John of Matha was a French Catholic priest and co-founder%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Joan of Valois, a religious and the founder of the Order of the Annunciation of the Blessed Virgin Mary, was born on 23 April 1464 at Nogent-le-Roy. The daughter of Louis XI of France, she was married in 1476 to Louis of Orléans, who became King Louis XII. When he took the throne in 1498 he sought an annulment, which was pronounced on 17 December 1498. She then lived austerely at Bourges, governed her duchy justly and gave generously to the poor. With the Franciscan Gilbert Nicolas she founded a community devoted to the Virgin Mary; its rule was approved in 1501 and the first sisters received the habit in 1502. She died on 4 February 1505. She was beatified on 21 April 1742 by Pope Benedict XIV and canonized on 28 May 1950 by Pope Pius XII.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/giovanna-di-valois.html","https://www.causesanti.va/it/celebrazioni/canonizzazioni/1950/05.html","https://www.causesanti.va/it/celebrazioni/beatificazioni/1742.html","https://www.newadvent.org/cathen/08327b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-joan-of-valois'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Joan of France, sometimes called Joan the Lame, was briefly%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Henry Suso, a Dominican friar and mystic, was born at Constance about 1295. He entered the Dominican convent there at about thirteen and was later sent to study theology at Cologne from 1324 to 1327, where he came to know Meister Eckhart. Returning to Constance, he taught as lector and defended Eckhart''s teaching in his Little Book of Truth. His Little Book of Eternal Wisdom was published early in 1328, and from 1334 he worked as a preacher and spiritual guide, especially to communities of women. About 1343 he was elected prior of a convent, probably at Diessenhofen. When the Dominicans left Constance in 1348 he went to Ulm, where he died on 25 January 1366. Pope Gregory XVI beatified him in 1831.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/07238c.htm","https://english.op.org/godzdogz/great-dominicans-bl-henry-suso-the-acceptable-face-of-german-mysticism/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-henry-suso'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Henry Suso, OP was a German Dominican friar and the most%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Bernardo Tolomei, a monk and the founder of the Congregation of Santa Maria di Monte Oliveto, was born on 10 May 1272 at Siena and baptized Giovanni. A nobleman who studied law, he gave up public life as his sight failed. In 1313 he withdrew with two companions to Accona, taking the name Bernardo. On 26 March 1319 a decree authorized the monastery of Monte Oliveto, which followed the Rule of Saint Benedict, and he later served as abbot for many years. Pope Clement VI approved the congregation in bulls of 21 January 1344. When the plague struck, he went to Siena to care for stricken monks and died of it on 20 August 1348. He was beatified on 24 November 1664 and canonized by Pope Benedict XVI on 26 April 2009.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/bernardo-tolomei.html","https://www.vatican.va/news_services/liturgy/saints/2009/ns_lit_doc_20090426_tolomei_en.html","https://www.vatican.va/content/benedict-xvi/en/homilies/2009/documents/hf_ben-xvi_hom_20090426_canonizzazioni.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-bernardo-tolomei'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Bernardo Tolomei was an Italian Catholic priest and the%';

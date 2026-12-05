-- @idempotent-recoverable
--
-- 10 saints' biographies in the editors' own words, from the Church's own pages.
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
        'biography', 'Pope Pius IX was born Giovanni Maria Mastai Ferretti at Senigallia on 13 May 1792, the son of Count Gerolamo Mastai Ferretti and Caterina Solazzi. He was ordained a priest in 1819, became Archbishop of Spoleto, was transferred to Imola in 1832 and was made a cardinal in 1840. Elected pope on 16 June 1846, he took the name Pius IX. On 8 December 1854 he defined the dogma of the Immaculate Conception, and in 1869 he opened the First Vatican Council. He died on 7 February 1878, ending what the Holy See calls the longest pontificate in history. Pope John Paul II beatified him on 3 September 2000.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/dam/wss/news_services/liturgy/saints/ns_lit_doc_20000903_pius-ix_en.html","https://www.causesanti.va/it/santi-e-beati/pio-ix.html","https://www.vatican.va/content/john-paul-ii/en/homilies/2000/documents/hf_jp-ii_hom_20000903_beatification.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-pius-ix'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Pope Pius IX (Italian: Pio IX; born Giovanni Maria Battista%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Zygmunt Szczęsny Feliński, Archbishop of Warsaw and founder of the Franciscan Sisters of the Family of Mary, was born on 1 November 1822 at Wojutyn in Volhynia. He studied mathematics in Moscow and was ordained a priest on 8 September 1855. He founded that congregation in 1857. Pope Pius IX named him Archbishop of Warsaw on 6 January 1862. When Russia crushed the January Uprising of 1863 he protested to the Tsar, and he was deported to Yaroslavl, where he spent about twenty years and was known as the holy Polish bishop. Freed in 1883, he served as a parish priest in Dzwiniaczka in Galicia until the end of his life. He died in Kraków on 17 September 1895. John Paul II beatified him on 18 August 2002, and Benedict XVI canonized him on 11 October 2009.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/saints/2009/ns_lit_doc_20091011_felinski_en.html","https://www.vatican.va/content/benedict-xvi/en/homilies/2009/documents/hf_ben-xvi_hom_20091011_canonizzazioni.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-zygmunt-szczesny-felinski'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Zygmunt Szczęsny Feliński was a professor of the Saint%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Giuseppina Vannini, a religious sister and, with Father Luigi Tezza, the founder of the Daughters of Saint Camillus, was born in Rome on 7 July 1859 and lost her father in 1863 and her mother in 1866. She entered the novitiate of the Daughters of Charity in Siena in 1883 but was sent away in 1888 because of poor health. She met Father Tezza in December 1891, and together they began the congregation in Rome in 1892. She received the habit on 19 March 1892 as Sister Maria Giuseppina, made her perpetual vows on 8 December 1895 and was elected Superior General. Her sisters cared for the sick, a service the community''s fourth vow extended even to risking their own lives. She died on 23 February 1911. John Paul II beatified her on 16 October 1994, and Pope Francis canonized her on 13 October 2019.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/giuseppina-vannini.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-giuseppina-vannini'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Giuditta Vannini – also known as Giuseppina – was an%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Giuseppe Marello, Bishop of Acqui and founder of the Oblates of Saint Joseph, was born in Turin on 26 December 1844 and grew up at San Martino Alfieri, near Asti. He studied in the Asti seminary and was ordained a priest on 19 September 1868. He then served the diocese as secretary to its bishop and in the diocesan curia. On 14 March 1878 he founded the Oblates of Saint Joseph, known as the Giuseppini, in Asti. Later he was appointed Bishop of Acqui. He died in Savona on 30 May 1895, where he had gone for the third centenary of the death of Saint Philip Neri. Pope John Paul II beatified him in Asti on 26 September 1993 and canonized him in Saint Peter''s Square on 25 November 2001.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/giuseppe-marello.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-joseph-marello'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Giuseppe Marello was an Italian Roman Catholic prelate who%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Gaetano Catanoso, a priest and the founder of the Sisters Veronica of the Holy Face, was born on 14 February 1879 at Chorio di San Lorenzo in the Archdiocese of Reggio Calabria, to Antonio Catanoso and Antonina Tripodi, a farming family. He was ordained a priest in Reggio Calabria on 20 September 1902. He served as a parish priest, and his work centred on devotion to the Holy Face. In 1919 he established the Pious Union of the Holy Face at Pentidattilo, and in 1934 he founded his congregation. He died at his congregation''s mother house in Reggio Calabria on 4 April 1963. Pope John Paul II beatified him on 4 May 1997, and Pope Benedict XVI canonized him in Saint Peter''s Square on 23 October 2005.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/gaetano-catanoso.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-gaetano-catanoso'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Gaetano Catanoso was an Italian Catholic priest and the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Filippo Smaldone, a priest and the founder of the Salesian Sisters of the Sacred Hearts, was born in Naples on 27 July 1848, into a family strongly loyal to the Bourbon monarchy. He was ordained a priest in Naples on 23 September 1871. On 25 March 1885 he went to Lecce with Father Lorenzo Apicella to open an institute for deaf people, and there he founded his sisters to carry on this work. A house at Bari followed in 1897. He died in Lecce on 4 June 1923. Pope John Paul II beatified him on 12 May 1996, and Pope Benedict XVI canonized him in Saint Peter''s Square on 15 October 2006.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/filippo-smaldone.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-filippo-smaldone'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Filippo Smaldone was an Italian Roman Catholic priest and%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'James Alberione, a priest and the founder of the Pauline Family, was born on 4 April 1884 at San Lorenzo di Fossano, near Cuneo, the fourth of six children of a peasant family, and was baptized the next day. He was ordained a priest on 29 June 1907. Convinced that the Gospel should reach people through the modern means of communication, he founded the Pious Society of Saint Paul at Alba on 20 August 1914, the beginning of the Pauline Family. He went on to found the Daughters of Saint Paul in 1915 with Teresa Merlo, and several other congregations and institutes. His periodicals included Famiglia Cristiana, begun in 1931. He died on 26 November 1971. Pope John Paul II beatified him on 27 April 2003.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/giacomo-alberione.html","https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_20030427_alberione_en.html","https://www.vatican.va/content/john-paul-ii/en/homilies/2003/documents/hf_jp-ii_hom_20030427_beatification.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-james-alberione'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'James Alberione, SSP, was an Italian Catholic priest, and%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Anton Martin Slomšek, a bishop of Lavant (Maribor), was born on 26 November 1800 in the village of Slom, in the diocese of Lavant-Maribor. He was ordained a priest in 1824 and spent some twenty-two years in pastoral ministry. In his ministry he preached parish missions, promoted confraternities and spiritual exercises, spread popular hymns and religious writings, opened schools and made possible the publication of books for young people. He was later made bishop of the diocese now called Maribor. He died in Maribor on 24 September 1862. Pope John Paul II beatified him on 19 September 1999.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/anton-martin-slomsek.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-anton-martin-slomsek'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Blessed Anton Martin Slomšek was a Slovene Roman Catholic%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Edmund Bojanowski, a Polish layman and the founder of the Servants of the Blessed Virgin Mary Immaculate, was born on 14 November 1814 into a noble family of the Greater Poland region. Frail health kept him from finishing his studies, but he used his many gifts for the benefit of rural families. He set up public reading rooms in Gostyń, nursed the sick during the cholera epidemic of 1849 and helped open the first rural nursery for children, at Podrzecze, in 1850. From these works came his congregation, which he founded although he was not ordained. He died on 7 August 1871. Pope John Paul II beatified him in Warsaw on 13 June 1999.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/edmund-bojanowski.html","https://archpoznan.pl/pl/blogoslawiony-edmund-bojanowski"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-edmund-bojanowski'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Edmund Bojanowski was a Polish Roman Catholic and the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Alberto Marvelli was an Italian layman, engineer and member of Catholic Action. He was born in Ferrara on 21 March 1918, the second of six children in a devout family, and graduated in mechanical engineering on 30 June 1941. From 1943 he devoted himself to helping the victims of the war in Rimini. After the city''s liberation he worked on its reconstruction and sat on the first Liberation Committee council. He joined the Christian Democrats, helped found ACLI, and set up a workers'' cooperative and a soup kitchen for the poor. On the evening of 5 October 1946, as he cycled to an election rally, a military truck struck him, and he died a few hours later at the age of twenty-eight. Pope John Paul II beatified him near Loreto on 5 September 2004.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/alberto-marvelli.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-alberto-marvelli'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'biography' LIKE 'Alberto Marvelli was an Italian Catholic and a member of%';

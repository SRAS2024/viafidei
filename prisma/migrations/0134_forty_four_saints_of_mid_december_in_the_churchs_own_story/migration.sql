-- @idempotent-recoverable
--
-- 44 saints' biographies in the editors' own words, from the Church's own pages.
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
        'biography', 'Aubert, a bishop of Cambrai and Arras in the seventh century, governed the two sees that were then joined under one bishop. He gave the monastic habit to Vincent at Hautmont and protected the hermit Ghislain after summoning him to explain his purpose. According to the Catholic Encyclopedia he began building an abbey at Arras in 667, on the site of a small chapel raised by Saint Vedast, and died about 668; his successor Vindicianus completed it. The 1916 Roman Martyrology names him on 13 December as bishop and confessor at Cambrai.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/03209c.htm","https://www.newadvent.org/cathen/15248a.htm","https://www.newadvent.org/cathen/15445a.htm","https://www.newadvent.org/cathen/06547a.htm","https://www.newadvent.org/cathen/15434a.htm","https://roman-martyrology.brandt.id.au/martyrs/12-13.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-aubert-of-cambrai'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Aubert of Cambrai (French: Aubert de Cambrai), also called%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Giovanni Marinoni, a priest and member of the Theatine order, was born in Venice in 1490 into a noble family originally from Bergamo. Ordained in 1515, he served as chaplain and then superior of the hospital for incurables, and in 1521 became a canon of Saint Mark''s. He professed as a Theatine on 29 May 1530 under Saint Cajetan, followed him to Naples, preached, held the office of superior several times, guided Andrew Avellino and declined the archbishopric of Naples. He died in Naples on 13 December 1562. Pope Clement XIII beatified him on 11 September 1762 and in 1764 granted his order an office in his honour.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://teatinos.org/en/juan-marinoni/","https://www.ecatholic2000.com/butler/vol12/december45.shtml"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-giovanni-marinoni'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Francesco Marinoni was an Italian Roman Catholic priest of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Judoc, also called Josse, a monk and hermit of Ponthieu, was a Breton, son of Juthaël, ruler of Domnonée, and lived in the seventh century in the days of King Dagobert. He gave up the throne, went on pilgrimage to Rome, and on the way became chaplain to Haymon, Duke of Ponthieu. He then returned to an ascetic life and finally settled on a wooded height by the sea, where a community grew that became the abbey of Saint-Josse-sur-Mer. He died on 13 December, probably in 669. His relics rest there, and the 1916 Roman Martyrology names him as confessor in Ponthieu.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://arras.catholique.fr/le-diocese/histoire-du-diocese/","https://roman-martyrology.brandt.id.au/martyrs/12-13.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-judoc'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Judoc, also called Jodoc, Joyce or Josse, was a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Odile, an abbess of Hohenburg in Alsace, was born at the end of the seventh century, daughter of the Frankish lord Adalrich and his wife Bereswinda. A tenth-century Life says she was born blind and received her sight at baptism. She established the convent of Hohenburg, also called Odilienberg, to which Charlemagne granted immunity; Louis the Pious confirmed it in 837 and endowed it. She died about 720 and is buried in a chapel beside the convent church. The 1916 Roman Martyrology names her on 13 December, and she is honoured as patroness of Alsace.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/11207b.htm","https://www.newadvent.org/cathen/07384b.htm","https://roman-martyrology.brandt.id.au/martyrs/12-13.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-odile-of-alsace'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Odile of Alsace, also called Odilia and Ottilia, was born%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Agnellus, an abbot of Naples in the late sixth century, ruled the monastery founded by Gaudiosus, a bishop from Africa who had fled the Vandals; the house later took his name. He died aged about sixty-one between 590 and 604, possibly in 596. The earliest account, a tenth-century book of miracles by the subdeacon Peter, records his healings, including Peter''s own cure. Later writers credit him with saving Naples and Sorrento from Saracen sieges, which that early source does not mention. The 1916 Roman Martyrology names him as abbot at Naples on 14 December, and he has been counted among the patrons of Naples since the fifteenth century.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.chiesadinapoli.it/agnello-di-napoli-2/","https://roman-martyrology.brandt.id.au/martyrs/12-14.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-agnellus-of-naples'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Agnellus of Naples, also called Aniello the Abbot, began as%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Matronian, a hermit of Milan, is commemorated on 14 December. The 1916 Roman Martyrology records him as a hermit at Milan. The Archdiocese of Milan records that his small early-medieval sarcophagus stands in the basilica of San Nazaro, where tradition says Saint Ambrose laid it beside the body of the martyr Nazarus. A chapel there bears his name; Cardinal Litta enlarged and decorated it.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/12-14.html","https://www.chiesadimilano.it/news/arte-cultura/san-nazaro-sulle-tracce-dei-primi-cristiani-32872.html","https://www.chiesadimilano.it/museo-della-basilica-dei-santi-apostoli-e-nazaro-maggiore"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-matronian'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Matronian(us), called San Matroniano in Italian, lived as a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Nicasius, a bishop and martyr of Rheims, was killed in 406 or 407 when invaders, named as Vandals by the Catholic Encyclopedia, attacked the city. They beheaded him at the doorway of his church. His sister Eutropia, his deacon Florens and his lector Jucundus died with him, and soon afterwards his disciple Oriculus and the latter''s sisters Oricula and Basilica were also killed. The 1916 Roman Martyrology names Bishop Nicasius and his sister Eutropia, with their companions, on 14 December as slain by barbarians hostile to the Church.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/12725a.htm","https://roman-martyrology.brandt.id.au/martyrs/12-14.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-nicasius-of-rheims'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Nicasius of Reims served as Bishop of Reims. He%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Nimatullah Kassab Al-Hardini, a monk and priest of the Lebanese Maronite Order, was born Youssef Kassab at Hardine in 1808. He entered the order in 1828, began his novitiate at Saint Anthony''s monastery in Qozhaya, professed vows in November 1830, and after study at Kfifan was ordained priest in December 1833. He directed the scholasticate and taught there; Saint Charbel was among his students. From 1845 he served as Assistant General of the order but declined to become Abbot General. Devoted to the Eucharist and to Our Lady, he died at Kfifan on 14 December 1858. Pope John Paul II beatified him on 10 May 1998 and canonized him on 16 May 2004.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_20040516_al-hardini_en.html","https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_19980510_kassab_po.html","https://www.vatican.va/content/john-paul-ii/en/homilies/2004/documents/hf_jp-ii_hom_20040516_canonizations.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-nimattullah-kassab'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Nimatullah Kassab, called "Al-Hardini" after the village%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Pompeius, a bishop of Pavia in northern Italy, is remembered by the Church on 14 December. The 1916 Roman Martyrology records him simply as a bishop at Pavia.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/12-14.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-pompeius-of-pavia'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Pompeius of Pavia served as bishop of that city. Some%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Venantius Fortunatus, a poet and later bishop of Poitiers, was born in upper Italy between Ceneda and Treviso and educated at Ravenna. About 565 he crossed the Alps into Gaul, visiting King Sigebert''s court at Metz and praying at Saint Martin''s tomb at Tours, whose intercession he credited with healing his eyes. He settled at Poitiers, drawn by the monastery of Saint Radegunde, and remained her close friend until her death on 13 August 587. He later succeeded to the see of Poitiers, probably about the year 600. His poems fill eleven books, and the Church adopted two of his hymns, Vexilla Regis and Pange Lingua.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/06149a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-venantius-fortunatus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Venantius Honorius Clementianus Fortunatus, called Saint%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Charles Steeb, a priest and founder of the Sisters of Mercy at Verona, was born in Tübingen in Württemberg on 18 December 1773 into a Protestant family. He came to Verona to complete his professional training, became a Catholic there, and lost the support of his relatives. He was soon ordained and gave himself to the poor, the sick and the afflicted, serving in Verona''s hospital, refuge, lazaretto and schools, and as a wise confessor. In 1840, with Luigia Poloni, he began the Sisters of Mercy in two small rooms. Pope Paul VI beatified him on 6 July 1975. His feast is kept on 15 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/carlo-steeb.html","https://www.vatican.va/content/paul-vi/it/homilies/1975/documents/hf_p-vi_hom_19750706.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-charles-steeb'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Charles Steeb, a German Catholic priest, was a cofounder of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'The Drina Martyrs were five sisters and martyrs of the Daughters of Divine Charity: Maria Giulia Ivanišević, Maria Bernadetta Banja, Maria Krizina Bojanc, Maria Antonija Fabjan and Maria Berchmana Leidenix. On 11 December 1941 armed Chetniks raided their convent at Pale in Bosnia, burned it and led them off on a march of about sixty-five kilometres through snow. The sisters refused to give up their vow of chastity. Four were stabbed on 15 December 1941 at Goražde, and Berchmana, who had been left behind, was killed a few days later. Their bodies were thrown into the Drina. They were beatified on 24 September 2011, under Pope Benedict XVI. Their feast is 15 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/martiri-della-drina.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-drina-martyrs'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'The Blessed Martyrs of Drina were nuns, who had professed%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'János Brenner, a priest and martyr of the diocese of Szombathely in Hungary, was born there on 27 December 1931 into a devout Catholic family. He was ordained in 1955 and served for about two and a half years, chiefly as a parish assistant at Rábakethely. On the night of 14 December 1957 a boy asked him to come and anoint a sick uncle, and on the way he was attacked by several people. He was stabbed repeatedly and was found dead on 15 December, still clutching the pyx holding the Blessed Sacrament. The Church recognised his martyrdom, killed out of hatred for the faith, and he was beatified at Szombathely on 1 May 2018, under Pope Francis. His feast is 15 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/janos-brenner.html","https://press.vatican.va/content/salastampa/en/bollettino/pubblico/2017/11/09/171109a.html","https://www.causesanti.va/it/celebrazioni/beatificazioni/2018/05/01.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-janos-brenner'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'János Brenner, O.Cist, was a Hungarian Catholic priest%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Maria Crocifissa di Rosa, a nun and founder of the Handmaids of Charity of Brescia, was born Paola Francesca Maria Di Rosa on 6 November 1813 into a noble family of Brescia. Her work began as volunteer nursing of the sick during the cholera epidemic of 1836, and grew into an institute caring for the sick, the elderly, children and pupils in hospitals, homes and schools. In 1852 she took vows and received the name Maria Crocifissa. She died in Brescia in 1855. Pope Pius XII beatified her on 26 May 1940 and canonized her on 12 June 1954. Her feast is kept on 15 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/maria-crocifissa-di-rosa.html","https://www.vatican.va/content/pius-xii/it/speeches/1954/documents/hf_p-xii_spe_19540612_canonizzazione.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-maria-crocifissa-di-rosa'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Maria Crocifissa Di Rosa, an Italian Roman Catholic%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Maria Vittoria Fornari Strata, a widow and founder of the Celestial Annunciades of Genoa, was born in 1562. After her husband Angelo Strata died she raised six children, and when they had entered religious life she was free to pursue her own calling. Her Jesuit director, Bernardino Zannoni, and the archbishop first withheld consent for lack of funds, but it was given in 1602, and a convent rose at the cost of her companion Vincenza Lomellini. The nuns followed the Rule of St. Augustine and made solemn vows in 1605. Pope Clement VIII approved the order in 1604. She died on 15 December 1617 and is venerated as Blessed.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/01543a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-maria-vittoria-de-fornari-strata'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Maria Vittoria De Fornari Strata was an Italian Roman%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Mesmin, also called Maximinus, a monk and abbot, founded the abbey of Micy near Orléans with his uncle, Saint Euspicius. In the year 508 King Clovis granted the two of them the estate of Micy, where the Loire and the Loiret meet, for a monastery. When Euspicius died, Mesmin became abbot, and under his rule the monastic life flourished and the house produced many saints. The community also drained and cleared land, and taught the local people the value of farm work. From Micy came monks who founded or inspired other communities. The 1916 Roman Martyrology names Saint Maximinus as a confessor in the diocese of Orléans on 15 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/11318b.htm","https://archive.org/details/romanmartyrology00cathuoft","https://roman-martyrology.brandt.id.au/martyrs/12-15.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-mesmin'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Mesmin, a French saint, is linked to the Bishopric of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Urbicius, known in Aragon as San Úrbez, a monk and hermit of the Sierra de Guara, lived about a century after the Muslim invasion of the Iberian Peninsula. The diocese of Huesca describes him as a shepherd and monk, and lists the monastery of San Úrbez de Nocito among the hermit-founded monasteries of its early history.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://diocesisdehuesca.org/diocesis/nuestra-historia","https://www.diocesisdejaca.org/?start=15"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-urbicius'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Urbicius, a French monk, is now a Catholic saint. Saracens%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Valerian, a bishop of Abbenza in Africa and a confessor of the faith, was more than eighty years old when the Vandals under their Arian king Genseric persecuted the Catholic Church. He was ordered to hand over the sacred vessels of his church, and he steadfastly refused. He was driven alone out of the city, and everyone was forbidden to take him into a house or onto their land. He lay for a long time in the open on the public road, and there, defending the Catholic faith, he ended his holy life. The 1916 Roman Martyrology remembers him on 15 December, and the present Roman Martyrology commemorates him on the same day as a true confessor of the right faith.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://archive.org/details/romanmartyrology00cathuoft","https://ewtnmission.com/dailysaint/st-valerian-of-abbenza/","https://www.vatican.va/roman_curia/pontifical_academies/cult-martyrum/martiri/009.html","https://gcatholic.org/saints/data/martyrology2004-12b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-valerian-of-abbenza'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Valerian (377–457) was a bishop in North Africa, at%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Virginia Centurione Bracelli, a widow and founder of charitable works in Genoa, was born there on 2 April 1587, the daughter of a doge of the Republic. She married Gaspare Grimaldi Bracelli in 1602 and was widowed in 1607, when she vowed perpetual chastity. From 1610 she felt called to serve God through the poor. She took in abandoned children, refugees and poor women, and in 1631 moved her work to Monte Calvario under Our Lady of Refuge. Her institution later divided into the Sisters of Our Lady of Refuge in Mount Calvary and the Daughters of Our Lady on Mount Calvary. She died on 15 December 1651. Pope John Paul II beatified her at Genoa on 22 September 1985 and canonized her on 18 May 2003.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_20030518_bracelli_en.html","https://www.vatican.va/content/john-paul-ii/en/homilies/2003/documents/hf_jp-ii_hom_20030518_canoniz.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-virginia-centurione-bracelli'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'An Italian noblewoman of Genoa, Virginia Centurione%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Adelaide, a queen of Italy and later empress, was born in 931, the daughter of Rudolph II of Burgundy. A peace of 933 pledged her to Lothaire, son of Hugh of Provence, and they married some years later. After Lothaire''s death Berengarius pressed her to marry his son, and when she refused she was imprisoned at the castle of Garda, from which she escaped. She married Otto the Great at Pavia on Christmas Day 951. Later she served as regent for her grandson, ruled with restraint, filled her court with the spirit of a religious house, and aided monasteries and the conversion of northern pagans. She died at Seltz in Alsace on 16 December 999. Odilo of Cluny wrote her life.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/01140c.htm","https://www.ewtn.com/catholicism/library/st-adelaide-5162"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-adelaide-of-italy'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Adelaide of Italy, also known as Adelaide of Burgundy,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Ado, a Benedictine monk and bishop of Vienne in France, was born about 800 in the diocese of Sens and was trained at the abbey of Ferrières. He taught at Prüm, spent five years in Rome, and at Ravenna found an old Roman martyrology that became the basis of his own, published in 858. He also wrote a chronicle of the world to 874 and lives of Saints Desiderius and Theuderius. Named archbishop of Vienne in 860, he received the pallium from Pope Nicholas I, worked to reform the clergy and to have priests teach the people, and lived humbly. He died on 16 December 875. The 1916 Roman Martyrology names him on that day.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/01145b.htm","https://archive.org/details/romanmartyrology00cathuoft"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-ado-of-vienne'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Ado was a Frankish writer and churchman. From 850 until he%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Clemente Marchisio, parish priest of Rivalba in Piedmont and the founder of the Daughters of Saint Joseph, was born at Racconigi on 1 March 1833 and ordained at Susa on 20 September 1856. In 1860 he was entrusted with the parish of Rivalba, near Turin, where he served for forty-three years. There he began the Institute of the Daughters of St. Joseph and guided it for twenty-eight years. John Paul II''s homily presents him as a man of prayer, devoted to the Eucharist, to adoration and to worthy liturgy, and as an example to the faithful. He died in his parish on 16 December 1903. Pope John Paul II beatified him in St. Peter''s Square on 30 September 1984; his feast is 16 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/john-paul-ii/la/apost_letters/1984/documents/hf_jp-ii_apl_19840930_sacerdotalis-usquequaque.html","https://www.vatican.va/content/john-paul-ii/it/homilies/1984/documents/hf_jp-ii_hom_19840930_beatificazioni.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-clemente-marchisio'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Clemente Marchisio, an Italian Roman Catholic priest,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Marianna Fontanella, called Marie of the Angels, a Discalced Carmelite nun, was born in Turin in 1661 to a noble family and entered Carmel despite her family''s opposition. She served as novice mistress and prioress. In 1703, encouraged by Sebastian Valfré, she established the Carmelite monastery of St. Joseph in Moncalieri. She died on 16 December 1717. Pope Pius VI declared her venerable in 1778, and Pope Pius IX beatified her in 1865. She was the first native of Turin to be beatified.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.carmelitaniscalzi.com/en/?p=19280","https://www.carmelites.com/?p=1340"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-marie-des-anges'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'An Italian Catholic Discalced Carmelite, Marianna%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'The Martyrs of Laos are priests, missionaries and lay catechists who gave their lives for the faith in Laos between 1954 and 1970, killed by Pathet Lao communist guerrillas. They include Joseph Thao Tien, the first Laotian priest, missionaries of the Paris Foreign Missions Society and the Oblates of Mary Immaculate, and indigenous catechists. Two of them were the Oblate priest Mario Borzaga and the young catechist Paul Thoj Xyooj, who set out together on 25 April 1960 and were never seen again. Pope Francis recognised their martyrdom in 2015, and they were beatified in Vientiane on 11 December 2016 under Pope Francis.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://fides.org/en/news/60705-ASIA_LAOS_Three_new_priests_and_the_beatification_of_17_martyrs_historic_step_for_the_Church","https://www.causesanti.va/it/santi-e-beati/mario-borzaga-e-pauli-thoj-xyooj.html","https://www.archivioradiovaticana.va/storico/2016/12/11/pope_francis_remembers_martyrs_of_laos_during_sunday_angelus/en-1278271"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-martyrs-of-laos'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Seventeen Catholic priests and professed religious,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Sebastian Maggi, a Dominican friar, was born in Brescia in 1414 into a noble family and entered the Order of Preachers in 1429. He twice served as vicar general of the reformed Dominican province of Lombardy and was prior of several convents. He was strict with himself but kind and patient toward others, and is counted among the notable reformers of Dominican life in the fifteenth century. He died in 1496 at the monastery of Santa Maria di Castello in Genoa. Pope Clement XIII beatified him on 15 April 1760.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://dominicanfriars.org/blessed-sebastian-maggi/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-sebastian-maggi'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'An Italian Roman Catholic priest and professed Dominican,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Begga, a widow and abbess of Andenne, was a daughter of Pepin of Landen and sister of St. Gertrude of Nivelles. She married Anseghisel, and their son Pepin of Herstal became the ancestor of the Carolingian line. She is remembered as abbess at Andenne, in what is now Belgium. The Catholic Encyclopedia gives 698 as the year of her death. The 1916 Roman Martyrology names her on 17 December as a widow of Andenne, at the Seven Churches, and as the sister of Gertrude.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/12-17.html","https://www.newadvent.org/cathen/10104a.htm","https://www.newadvent.org/cathen/06533c.htm","https://www.newadvent.org/cathen/01752b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-begga'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Begga was the daughter of Itta and of Pepin of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Briac, a monk of Brittany who was probably bishop of Tréguier, was a follower of St. Tugdual and helped to bring the faith to the northern Breton coast. Tradition says he came of Irish nobility, though some think his name is Breton. He is said to have built a monastery that gave rise to the place called Bourbriac, and an oratory near the village that now bears his name. Preferring contemplation, he withdrew into solitude and, growing old and frail, returned to his monastery to die. His feast is 17 December; accounts give 627 or 555 as the year of his death, and his main Life was written only in the seventeenth century.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://nominis.cef.fr/contenus/saint/9628/Saint-Briac.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-briac'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Briac (French) or Briag (Breton) was an Irish monk%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Sturm, a monk and disciple of St. Boniface, founded the abbey of Fulda in Germany and was its first abbot. Boniface chose him to look for a site in the forest of Buchonia, and on 12 March 744 he took possession of the land and raised the cross there. The monastery was dedicated to the Holy Redeemer and followed a rule modelled on Monte Cassino, which Sturm visited in 748 to study. He died in 779. The 1916 Roman Martyrology, on 17 December, calls him abbot and apostle of Saxony and records that Pope Innocent II ranked him among the saints at the Second Lateran Council.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/06313b.htm","https://roman-martyrology.brandt.id.au/martyrs/12-17.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-sturm'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Sturm, a disciple of Boniface, is also called Sturmius or%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Wivina, a Benedictine nun and abbess, left her family around 1126 and with the guidance of the monks of Affligem began a community in 1129 at Grand-Bigard, near Brussels. Godfrey I, Duke of Brabant, confirmed the foundation by charter in 1133, and she was its first abbess. She died on 17 December 1170 and was buried in the choir of the little church there. When the monastery was suppressed in 1796 her relics were taken to Brussels and later placed in Notre-Dame du Sablon. The 1916 Roman Martyrology names her on 17 December, attesting her sanctity by frequent miracles.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://nominis.cef.fr/contenus/saint/276/Sainte-Wivine.html","https://roman-martyrology.brandt.id.au/martyrs/12-17.html","https://en.fondsamiseglisesablon.be/portfolio-items/holy-wivina-brotherhood-and-medals-of-pope-leon-xiii/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-wivina'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'The Benedictine abbess Wivina lived from 1103 to 1168. A%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Flannan, the first bishop of Killaloe in Ireland, was of royal lineage, the son of Theodoric (also called Turlough), king of Thomond, and a pupil of St. Molua. According to report, he was consecrated at Rome by Pope John IV about the year 640. He is the patron of the diocese of Killaloe, whose people keep his feast on 18 December. His father, the Catholic Encyclopedia adds, later received the monastic habit from St. Colman at Lismore. Flannan is remembered as a man of prayer, holiness and penance, and a cathedral named for him was built in 1160 by Donald O''Brien, king of Limerick.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/08641a.htm","https://www.killaloediocese.ie/feast-of-st-flannan/","https://www.catholicbishops.ie/dioceses/killaloe/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-flannan'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'An Irish saint of the 7th century, Flannán mac Toirrdelbaig%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Frumentius, a bishop of Axum and apostle of Ethiopia, was a Greek of Tyre who as a boy was taken captive to the court of the king of Axum. Freed by the king shortly before he died, he helped to govern during the young prince''s minority and encouraged Christians there. He then went to Alexandria, where St. Athanasius judged him the right man and consecrated him bishop. Returning, he made Axum his see, baptized the king, built churches and spread the faith; the people called him Abuna and Abba Salama.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/05281b.htm","https://roman-martyrology.brandt.id.au/martyrs/10-27.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-frumentius'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Frumentius, a Phoenician Christian missionary, became the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Dabheog, also called Davog, an abbot and the traditional founder of the monastery of Lough Derg in County Donegal, is remembered as one of the disciples of St. Patrick. The pilgrimage sanctuary of Lough Derg records that the original monastery on Saints Island in the lake claimed him as its founder abbot. The site''s history places the beginnings of the holy island in the fifth century. The pilgrimage later centred on nearby Station Island.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.loughderg.org/about-lough-derg.html","https://www.loughderg.org/history.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-dabheog'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A monastery built on an island in Lough Derg has Saint%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Eberhard, also called Evrard, a Frankish duke of Friuli, was one of the most powerful lords of the Carolingian empire and is remembered as a virtuous husband and a firm yet gentle father of seven children. He founded a monastery at Cysoing, near Bouvines, in what is now northern France, and two of his sons became its abbots in turn. He died in the ninth century and was laid to rest at Cysoing. He is honoured there as a saint, with a local feast on 16 December in the Diocese of Lille.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://nominis.cef.fr/contenus/saint/268/Saint-Evrard.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-eberhard-of-friuli'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'From 846 Eberhard was Frankish Duke of Friuli. His name%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Gatianus, the first bishop of Tours, probably came from Rome. According to the Catholic Encyclopedia he reached Gaul around the year 250 and spent some fifty years preaching in the region of Tours against strong pagan opposition. By the time he died, on 20 December 301 at Tours, the church there stood on firm ground. The old tale that he was one of the seventy-two disciples of Christ is rejected as untenable, since it first appears long after his time. The 1916 Roman Martyrology, on 18 December, names him Gratian, says Pope Fabian consecrated him, and notes that he was renowned for miracles and died in peace.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/06392d.htm","https://roman-martyrology.brandt.id.au/martyrs/12-18.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-gatianus-of-tours'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'In the third century AD, Gatianus became the first bishop%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Giulia Valle, known in religion as Sister Nemesia, was a nun of the Sisters of Charity of Saint Joan Antida Thouret. Born at Aosta on 26 June 1847, she lost her mother in early childhood and studied at a boarding school run by the Sisters of Charity in Besançon. She entered the novitiate at Vercelli on 8 September 1866. She taught at Tortona, where she later served as superior, and then spent about thirteen years in Borgaro as novice mistress. She died on 18 December 1916. Pope John Paul II beatified her in St Peter''s Square on 25 April 2004, holding her up as one who made God''s love known to the poor.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_20040425_valle_fr.html","https://www.vatican.va/content/john-paul-ii/en/homilies/2004/documents/hf_jp-ii_hom_20040425_beatifications.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-giulia-valle'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Giulia Valle, SCSJA, was an Italian Catholic nun, professed%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Rufus and Zosimus were two early Christian martyrs whom the 1916 Roman Martyrology counts among the disciples. Saint Polycarp mentions them in his letter to the Church at Philippi. The 1916 Roman Martyrology records them on 18 December as martyrs at Philippi in Macedonia, while the Catholic Encyclopedia says they were brought to Rome with Saint Ignatius of Antioch and put to death there in the persecution under Trajan for steadfastly confessing Christ. The sources therefore differ on the place of their death.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/13222b.htm","https://roman-martyrology.brandt.id.au/martyrs/12-18.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-rufus-and-zosimus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Rufus and Zosimus were Christian martyrs of the 2nd%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Winibald, a Benedictine monk and abbot who founded the double monastery of Heidenheim with his brother, was born in 702, probably in Wessex in England, the brother of Saint Willibald and of Saint Walburga. He lived for a time in a monastery at Rome and was ordained a priest after reaching Thuringia on 30 November 740 to join Saint Boniface in the mission to Germany. He took part in early German church councils. The brothers established Heidenheim in 752, and there he governed the monks as abbot while Walburga ruled the nuns. He died there on 18 or 19 December 761. His body was found incorrupt eighteen years later, and he is honoured among the Benedictine saints.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/15644c.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-winibald'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Winibald served as abbot of Heidenheim am Hahnenkamm, a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Anastasius I, a bishop of Rome and pope, was Roman by birth and was elected in 399. He is chiefly remembered for condemning the errors of Origen, and he counted Augustine, Jerome and Paulinus among his friends. Saint Jerome praised him as a man rich in poverty and full of apostolic zeal, and said that Rome did not deserve to keep him long, since the city fell to the Goths soon after his death. The Roman Martyrology commemorates him on 19 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/01454c.htm","https://gcatholic.org/saints/data/martyrology2004-12b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-anastasius-i'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Pope Anastasius I was bishop of Rome starting 27 November%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Berardo, a bishop of Teramo, was probably born around 1060 at the castle of Pagliara in the Abruzzo, of a noble family. Drawn to monastic life by the Benedictines of San Salvatore near Castelli, he took the habit at Montecassino, where he was ordained a priest, and later withdrew to live as a hermit at San Giovanni in Venere. When Bishop Uberto died in 1116 the clergy and people of Teramo chose him, and he accepted only after Pope Paschal II approved. During his short episcopate he was known for prayer and for charity to the poor. He died on 19 December 1122 and was buried in his cathedral, where veneration began almost at once. He is patron of Teramo and its diocese.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.diocesiteramoatri.it/con-san-berardo-riscopriamo-la-gioia-del-vangelo-e-lesperienza-della-misericordia/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-berardo'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Berardo, an Italian saint who lived from the 11th century%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Boniface of Tarsus was a martyr who, the 1916 Roman Martyrology says, suffered at Tarsus in Cilicia under the emperors Diocletian and Maximian. It adds that his body was afterwards brought to Rome and buried on the Latin Way. The Catholic Encyclopedia names him among the martyrs put to death at Tarsus but gives no further details.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/05-14.html","http://newadvent.org/cathen/14461b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-boniface-of-tarsus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'According to legend, Saint Boniface of Tarsus was put to%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Conrad of Offida, a Franciscan friar, priest and preacher, was born around 1241 at Offida in the March of Ancona and entered the Friars Minor at Ascoli at about fourteen. After studies he served for years as cook and questor before his superiors had him ordained and sent him out to preach. He lived in great poverty, barefoot and in one habit, modelling himself on Saint Francis, and Brother Leo entrusted his writings to him. In 1294 Pope Celestine V allowed him to leave the main order for a stricter community, but after Boniface VIII suppressed it he returned to his superiors. He died at Bastia in Umbria on 12 December 1306. Pope Pius VII confirmed his cult in 1817, and the Friars Minor keep his feast on 19 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/04260a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-conrad-of-offida'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'An Italian Friar Minor and preacher, Conrad of Offida was%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Fausta was a Christian noblewoman and mother of Saint Anastasia. The 1916 Roman Martyrology, which records her on 19 December, describes her as a woman distinguished by noble birth and piety, and places her at Rome. Her chief title to remembrance in the Church''s own summary is that she was the mother of Saint Anastasia.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/12-19.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-fausta-of-sirmium'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Fausta, mother of St. Anastasia of Sirmium, was a model%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Urban V, born Guillaume de Grimoard in 1310 at Grisac in Languedoc, was a Benedictine monk and a bishop of Rome as pope. He was professed at the abbey of Saint Victor in Marseilles, taught canon law at Montpellier, served as abbot of Saint-Germain at Auxerre and later of Saint Victor. He was elected pope in 1362 while on a mission in Naples, and took the name Urban. In October 1367 he brought the papacy back to Rome and worked to reform the clergy. He died at Avignon in 1370. The 1916 Roman Martyrology, which lists him on 19 December, notes that Pope Pius IX approved the long-standing veneration paid to him.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/15214a.htm","https://roman-martyrology.brandt.id.au/martyrs/12-19.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-urban-v'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'From 28 September 1362 to his death on 19 December 1370,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Anton Durcovici, a bishop of Iași in Romania and a martyr, was a zealous pastor who died in prison at Sighet on 10 December 1951. Pope Francis, speaking after the Regina Coeli on 18 May 2014, said that he had been persecuted by the Romanian communist regime and had died in prison of hunger and thirst, and that he was proclaimed blessed as a martyr for the faith in Iași on 17 May 2014.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/francesco/en/angelus/2014/documents/papa-francesco_regina-coeli_20140518.html","https://www.causesanti.va/it/santi-e-beati/anton-durcovici.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-anton-durcovici'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Anton Durcovici, a prelate from Romania, belonged to the%';

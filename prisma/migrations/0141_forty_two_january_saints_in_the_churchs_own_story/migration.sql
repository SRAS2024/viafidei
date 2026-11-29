-- @idempotent-recoverable
--
-- 42 saints' biographies in the editors' own words, from the Church's own pages.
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
        'biography', 'Ninnidh of Lough Erne, an early Irish churchman known as "the Saintly", is counted among the Twelve Apostles of Erin. These were the men who travelled to Clonard to study beside Saint Finian, whose famous school there began around the year 520 and drew students from every part of Ireland. Old Irish writers gave the twelve their title because the learning of each rested on the Scriptures as Finian explained them. The Catholic sources consulted give no dates for his birth or death.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/01632a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-ninnidh-laimhdhearg'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Ninnidh was an Irish Christian saint of the 6th century,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Prisca, a virgin and martyr of Rome, is honoured by the Roman Church from very early times. The Roman Martyrology records that she suffered many torments under the emperor Claudius and was crowned with martyrdom, and it keeps her on 18 January. The Catholic Encyclopedia says the exact dates of her life are unknown and that her tomb was venerated in the Catacomb of Priscilla on the Via Salaria, as seventh-century pilgrim guides attest. The ancient title church of Santa Prisca on the Aventine bears her name. The Encyclopedia treats the later stories that make her a young girl beheaded on the Via Ostiensis, or identify her with Paul''s friend Priscilla, as unhistorical.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/12428c.htm","https://roman-martyrology.brandt.id.au/martyrs/01-18.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-prisca'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Prisca was a young Roman woman who was tortured and put to%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Regina Protmann, a religious sister and founder, was born in 1552 in Braniewo in Warmia. In 1571 she established the Congregation of the Sisters of Saint Catherine, which joined prayer with caring for the sick in their own homes and teaching young children and older girls. She gave special attention to the pastoral care of women, in the years of renewal after the Council of Trent. She died in 1613. Pope John Paul II beatified her in Warsaw on 13 June 1999, and the Church keeps her memorial on 18 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/regina-protmann.html","https://www.vatican.va/content/john-paul-ii/en/travels/1999/documents/hf_jp-ii_hom_19990613_beatification.html","https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_19990613_protmann_po.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-regina-protmann'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Regina Protmann, a Roman Catholic religious sister, founded%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Volusianus, a bishop of Tours, held the see from 491 to 498, succeeding Saint Perpetuus. He came from a wealthy senatorial family and was related to his predecessor. In his day the Visigoths were overrunning the region, and they suspected him of sympathy for Clovis and the Franks. The Catholic Encyclopedia records that they removed him from his see and sent him to Toulouse, adding that he was perhaps a martyr. The Roman Martyrology says he died in exile and gave up his soul to God, and keeps his memory on 18 January. Gregory of Tours, who held the same see about a century later, is the chief source on him.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/15002a.htm","https://roman-martyrology.brandt.id.au/martyrs/01-18.html","https://www.ewtn.com/catholicism/saints/volusian-801"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-volusianus-of-tours'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Volusian, the seventh Bishop of Tours (491 to 498), is a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Andrea Grego da Peschiera, a Dominican priest and preacher, was born around 1400 at Peschiera on Lake Garda. He joined the Order in a reformed priory of the Lombard Congregation and spent forty-five years on foot as a travelling preacher in the Valtellina, among the poor, earning the title Apostle of the Valtellina. He helped establish Dominican houses, including the one at Morbegno, where he died on 18 January 1485. His long-standing cult was confirmed on 23 September 1820 by Pope Pius VII, and he is remembered as Blessed, with a feast on 19 January in the Dominican calendar.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://dominicanfriars.org/blessed-andrew-peschiera/","https://www.encyclopedia.com/religion/encyclopedias-almanacs-transcripts-and-maps/andrew-peschiera-bl"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-andrea-grego-da-peschiera'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Andrea Grego was a Dominican friar who worked as a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Bassian, a bishop of Lodi in northern Italy, is honoured there as the patron of the city. The Catholic Encyclopedia says only that he was certainly bishop in the year 378, and it names him as the saint who watches over Lodi. The Roman Martyrology calls him a bishop and confessor who, in company with Saint Ambrose, courageously opposed the heretics of his time, and it keeps his feast on 19 January. His cult at Lodi is ancient. The sources consulted give no dates for his birth or death and no further account of his life or burial place.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/09322b.htm","https://roman-martyrology.brandt.id.au/martyrs/01-19.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-bassian'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Bassianus of Lodi, an Italian saint, was the patron of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Beatrice II d''Este, a Benedictine nun of Ferrara, was born around 1226, a daughter of Azzo VII d''Este. After a time of solitude and prayer at the family villa on the island of San Lazzaro, she entered religious life in 1254 with companions at the monastery of Santo Stefano della Rotta, near Ferrara, following the Rule of Saint Benedict. She spent her last years at the monastery of Sant''Antonio in Polesine, which her father had bought in 1257 for the community. She died in 1262 and was buried in the cloister, where her tomb can still be visited. The Church honours her as Blessed.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://monasterosantantonioinpolesine.org/800-anni-beata-beatrice-ii-deste/","https://www.museoferrara.it/view/s/336a1081aed241cc90fdee778ed81f3f"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-beatrice-d-este-q3822690'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Beatrix II d''Este was a daughter of the Marquis of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Catellus, known in Italian as Catello, was a bishop of Castellammare di Stabia, near Naples. Pope John Paul II, speaking to the clergy of Sorrento on 19 March 1992, named him together with Saint Antoninus the abbot as a patron of the archdiocese of Sorrento-Castellammare di Stabia. The Pope noted that these two holy men, though sought out by many people and burning with missionary zeal, often left the crowds to find silence and rest on Mount Faito. Church tradition remembers Catello above all as a bishop who lived close to Antoninus and shared his love for prayer in solitude, and he is honoured in his city as its patron.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/john-paul-ii/it/speeches/1992/march/documents/hf_jp-ii_spe_19920319_sacerdoti-sorrento.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-catellus-of-castellammare'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Catellus of Castellamare was bishop of Castellamare%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Contest, also called Contentius, was a bishop of Bayeux in Normandy. The diocese of Bayeux-Lisieux lists him among its early saintly bishops, with an episcopate of about 480 to 510, and the French bishops'' calendar gives his death as 513. He became bishop after many years in solitude. Because of his apostolic zeal he met persecution and had to live away from his episcopal city for some years. The proper of the saints of Bayeux describes him as an excellent prelate, and his feast is kept locally on 19 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://nominis.cef.fr/contenus/saint/5238/Saint-Conteste.html","https://bayeuxlisieux.catholique.fr/diocese/histoire-du-diocese/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-contest'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Contentius held the see of Bayeux as bishop from 480 until%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Germanicus, a young Christian of Smyrna, is honoured as a martyr of the second century. The letter of the Church of Smyrna on the martyrdom of Polycarp says he strengthened the more timid Christians by his own endurance and fought the wild beasts heroically. When the proconsul urged him to take pity on his youth, he refused, drew the beast toward himself, and so hastened his death. The Roman Martyrology records his birthday into heaven at Smyrna, under Marcus Antoninus and Lucius Aurelius, and keeps his memory on 19 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/fathers/0102.htm","https://roman-martyrology.brandt.id.au/martyrs/01-19.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-germanicus-of-smyrna'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Germanicus was a youth arrested in Smyrna and%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Henry, a bishop and martyr, who became the first bishop of Finland after serving at Uppsala, is believed to have been born in England. He served as a missionary bishop during the reign of King Eric of Sweden, joined the king''s crusade to Finland, and stayed behind to organise the life of the Church there. Tradition says he was killed by a farmer named Lalli on the frozen Lake Köyliö in the winter that followed, in January 1156. He was buried at Nousiainen, and his remains were moved to Turku Cathedral on 18 June 1300. The earliest document calling him a saint is a letter of Pope Boniface VIII from 1296. The Catholic Church in Finland keeps his solemnity on 19 January as patron of the country.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://katolinen.fi/en/saint-henry-the-heavenly-patron-of-finland/","https://www.newadvent.org/cathen/15207a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-henry'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Henry was a clergyman from medieval England. In 1153 he%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Józef Sebastian Pelczar, a priest, professor and bishop of Przemyśl, was born on 17 January 1842 at Korczyna in southern Poland. Ordained in 1864, he taught at the seminary of Przemyśl and then at the Jagiellonian University in Kraków, where he was rector in 1882 and 1883. In 1894 he founded the Congregation of the Sister Servants of the Most Sacred Heart of Jesus in Kraków. He became auxiliary bishop of Przemyśl in 1899 and its bishop in 1900. He died on 28 March 1924. Pope John Paul II beatified him at Rzeszów on 2 June 1991 and canonized him on 18 May 2003. His feast is 19 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_20030518_pelczar_en.html","https://www.vatican.va/content/john-paul-ii/en/homilies/2003/documents/hf_jp-ii_hom_20030518_canoniz.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-jozef-sebastian-pelczar'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Józef Sebastian Pelczar, a Polish Roman Catholic bishop,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Lomer, also spelled Laumer, a monk and abbot of Corbion in the diocese of Chartres, in France. The Catholic Encyclopedia gives his death as about the year 590. After his death his body was carried to Blois by monks who fled the Norman invasions, and they founded the Abbey of St. Laumer in that city, which became his resting place and the home of his memory.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/11318b.htm","https://www.newadvent.org/cathen/02602b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-lomer'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A Christian saint, Lomer is commemorated on January 19. He%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Marcelo Spínola y Maestre, a bishop who served as bishop of Coria, then of Málaga, and finally archbishop of Seville in Spain. He also founded the Handmaids of the Divine Heart, a congregation devoted to educating young people, and was known for his care for the poor and for the humble formation of the people, living simply and austerely. His episcopal motto was ''I can do all things in him'', from Philippians 4:13. Pope John Paul II beatified him on 29 March 1987 with four other Spanish servants of God, and set his feast for 19 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/john-paul-ii/es/homilies/1987/documents/hf_jp-ii_hom_19870329_beatificazione.html","http://www.vatican.va/content/john-paul-ii/la/apost_letters/1987/documents/hf_jp-ii_apl_19870329_absit-ut.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-marcelo-spinola-y-maestre'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Marcelo Rafael José María de los Dolores Hilario Spínola y%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Marius, Martha, Audifax and Abachum, a family of martyrs of Rome. The Roman Martyrology says they were noble Persians who came to the city out of devotion during the reign of the emperor Claudius. For their faith they were beaten with rods, racked, burned and had their hands cut off. Martha was put to death at a place called Nympha, while the three men were beheaded and their bodies burned. The Church has honoured them since ancient times, and the Roman Martyrology commemorates them on 19 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/01-19.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-marius-martha-abachum-and-audifax'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'According to their passio of the 6th century, which is%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Pontian, a martyr of Spoleto in Italy. The Roman Martyrology says he suffered in the time of the emperor Antoninus, under the judge Fabian. He was scourged, made to walk barefoot on burning coals, then stretched on the rack and torn with iron hooks. In prison an angel comforted him. He was later exposed to lions, had molten lead poured over him, and was finally put to death by the sword. The Roman Martyrology commemorates him on 19 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/01-19.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-pontianus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Pontianus was a Christian martyr of the second century who%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Angelo Paoli, a Carmelite priest and friar who spent his life in Rome, was born in Lunigiana and lived in the seventeenth and early eighteenth centuries. He was called the father of the poor and gave himself especially to the sick at the hospital of San Giovanni, caring also for those recovering. His work drew strength from the Eucharist, devotion to Our Lady of Carmel, and an intense life of penance. He was beatified in Rome on 25 April 2010 under Pope Benedict XVI, who held him up as an example to priests.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/benedict-xvi/en/angelus/2010/documents/hf_ben-xvi_reg_20100425.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-angelo-paoli'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'His strong charitable outreach earned Angelo Paoli, O.Carm,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Basil Moreau, a priest of the diocese of Le Mans in France and founder of the Congregation of Holy Cross, was born on 11 February 1799 at Laigné-en-Belin. He was ordained in 1821. In 1837 he brought together priests and brothers in the Congregation of Holy Cross, which he founded; the Holy See formally recognised it as a religious congregation in 1857. He died on 20 January 1873. He was beatified on 15 September 2007 under Pope Benedict XVI, and his congregation keeps his memory on 20 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.holycrossusa.org/about-us/history-spirituality/blessed-basil-moreau-c-s-c/","https://www.holycrossusa.org/article/prayer-for-the-canonization-of-blessed-basil-moreau/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-basil-moreau'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Basile-Antoine Marie Moreau, C.S.C., was a French priest%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Cyprian Michael Iwene Tansi, a priest and later a monk, was a Nigerian from near Aguleri. He was ordained for the diocese of Onitsha in 1937, ran schools and served parishes, and baptised the future Cardinal Francis Arinze. Bishop Heerey sent him to Mount Saint Bernard Abbey in England to follow a monastic vocation, hoping he would one day bring contemplative life to Africa. He entered the Cistercians in 1950 and was solemnly professed in December 1956. He died on 20 January 1964. Pope John Paul II beatified him on 22 March 1998 at Oba in Nigeria.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/john-paul-ii/en/homilies/1998/documents/hf_jp-ii_hom_19980322_nigeria-beatification.html","https://www.ocso.org/about-us/cistercian-saints/blessed-cyprian-michael-iwene-tansi/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-cyprian-michael-iwene-tansi'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Cyprian Michael Iwene Tansi, OCSO, was a Catholic priest%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Eustochia Smeralda Calafato, a Poor Clare nun of Messina in Sicily, was born there on 25 March 1434, the daughter of a small trader and a devout Franciscan tertiary. At the end of 1449 she entered the Poor Clare monastery of Santa Maria di Basico. She later led the foundation of the Montevergine monastery, where her mother and sister joined her. She died in 1485. Pope Pius VI approved her cult in 1782, and Pope John Paul II canonized her at Messina on 11 June 1988.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/eustochia-smeralda-calafato.html","https://www.vatican.va/content/john-paul-ii/it/homilies/1988/documents/hf_jp-ii_hom_19880611_messina.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-eustochia-smeralda-calafato'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Eustochia Smeralda Calafato, an Italian Franciscan saint,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Féchín of Fore, a monk and abbot of early Christian Ireland. Fore, in Westmeath, is the place named with him, and the Catholic Encyclopedia says the Abbey of Cong was founded by Saint Fechin in 626. His disciple Saint Ronan is described there as a follower of the great Fechin of Fore, and a Life of him is said to have been written by Saint Aileran, who died in 664.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/15079d.htm","https://www.newadvent.org/cathen/13180a.htm","https://www.newadvent.org/cathen/01234c.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-fechin-of-fore'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Féchín, or Féichín, also called Mo-Ecca, was an Irish%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Maria Cristina Brando, a religious sister and founder, was born in Naples on 1 May 1856. A strong inclination to prayer marked her youth, and at twelve she vowed perpetual chastity. Illness twice forced her out of convents she had entered. In 1878 she began the community now called the Sisters Victims Expiatory of Jesus the Sacrament, which settled at Casoria near Naples and educated children; the Holy See approved it on 20 July 1903. She spent nights before the tabernacle and died on 20 January 1906. John Paul II beatified her on 27 April 2003, and Pope Francis canonized her on 17 May 2015.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_20030427_brando_it.html","https://www.causesanti.va/it/santi-e-beati/maria-cristina-brando.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-maria-cristina-brando'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Born Adelaida Brando, Maria Cristina of the Immaculate%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Alban Roe, a Benedictine monk, priest and martyr, was hanged at Tyburn in London for his priesthood on 21 January 1642, according to the Catholic Encyclopedia. The Church counts him among the Forty Martyrs of England and Wales. In his canonization homily Pope Paul VI recalled his words before death, asking God to forgive his many offences as he forgave his persecutors, and calling his suffering small beside the crueller death Christ bore for him. Pope Paul VI canonized the forty martyrs on 25 October 1970.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/paul-vi/it/homilies/1970/documents/hf_p-vi_hom_19701025.html","https://www.causesanti.va/it/santi-e-beati/40-martiri-di-inghilterra-e-galles.html","https://www.newadvent.org/cathen/05474a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-alban-roe'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Alban Roe was an English Benedictine put to death in%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Augurius, a deacon and martyr of Tarragona in Spain, served under Bishop Fructuosus alongside a second deacon, Eulogius. During a third-century persecution the three were jailed and brought before the judge Aemilianus. Fructuosus confessed that he was a Christian and a bishop, and all three were sentenced to be burned alive. The Catholic Encyclopedia dates their deaths to 21 January 259; they died praying, with arms stretched out. Augustine spoke of them in a sermon, and the poet Prudentius honoured them in a hymn. The Roman Martyrology keeps their memory on 21 January, and their cult is ancient.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/06311b.htm","https://roman-martyrology.brandt.id.au/martyrs/01-21.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-augurius-of-tarragona'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A Hispano-Roman Christian cleric, Augurius of Tarragona%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Epiphanius, a bishop of Pavia, appears in the Catholic Encyclopedia''s list of that city''s bishops, with his time in office dated to 466, between Crispinus and Maximus. The same article calls him a providential blessing to Italy in the age of Ricimer, Odoacer and Theodoric. The Roman Martyrology names him on 21 January as a bishop and confessor of Pavia, and his cult is ancient. The sources consulted give no fuller account of his life or of the date of his death.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["http://newadvent.org/cathen/11592b.htm","https://roman-martyrology.brandt.id.au/martyrs/01-21.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-epiphanius-of-pavia'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Epiphanius of Pavia (438–496), who came to be venerated as%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'John Yi Yun-il, a farmer and lay catechist of Korea, taught the faith to his neighbours with great zeal and was honoured with martyrdom during the nineteenth-century persecutions of the Korean Church. He belonged to the second group of Korean martyrs, who were beatified on 6 October 1968 under Pope Paul VI. On 6 May 1984, in Seoul, Pope John Paul II canonized him with Andrew Kim Taegon, Paul Chong Hasang and 101 companions. John Paul II recalled that Korea''s first Christian community was founded entirely by lay people.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/john-paul-ii/la/apost_letters/1984/documents/hf_jp-ii_apl_19840506_universae-ecclesiae.html","https://www.vatican.va/content/john-paul-ii/en/homilies/1984/documents/hf_jp-ii_hom_19840506_martiri-coreani.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-john-yi-yun-il'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'John Yi Yun-il was a Korean Catholic put to death in the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Meinrad, a monk of Reichenau and later a hermit, belonged to the family of the Counts of Hohenzollern. He was educated at the abbey school on Reichenau under his relatives, the abbots Hatto and Erlebald, and there became a monk and was ordained. After some years at Reichenau and its priory at Bollingen he chose solitude and built a hermitage on Mount Etzel, bringing a statue of Our Lady given by Abbess Hildegarde of Zurich. Robbers who wanted the offerings left by pilgrims killed him in 861. His relics were moved from Reichenau to Einsiedeln in 1039. The Roman Martyrology names him on 21 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/05367a.htm","https://roman-martyrology.brandt.id.au/martyrs/01-21.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-meinrad-of-einsiedeln'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Meinrad, OSB, a German Benedictine hermit, is revered as a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Gaudentius, the first bishop of Novara, governed a church that had until then belonged to the diocese of Vercelli. According to the Catholic Encyclopedia he was consecrated by Simplicianus, Bishop of Milan, who held that see from 397 to 400, and Saints Julius and Julian helped him convert the region. He built an ancient basilica, later replaced by a church dedicated to him. A bishop named Leo, around the year 700, wrote his biography. The Roman Martyrology names him on 22 January as a bishop and confessor of Novara, and his cult is ancient.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/11134b.htm","https://roman-martyrology.brandt.id.au/martyrs/01-22.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-gaudentius-of-novara'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Gaudentius served as bishop of Novara, and he is%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'László Batthyány-Strattmann, a Hungarian nobleman, physician and father of a large family, was born on 28 October 1870 at Dunakiliti. After first studying agriculture he took his medical degree in 1900 and worked as a general practitioner, later as a surgeon and eye specialist. On 10 November 1898 he married Countess Maria Teresa Coreth, and they had thirteen children. He opened a private hospital at Kittsee in 1902 and later an eye hospital at Körmend, where he treated the poor free, often asking only an Our Father in return. He died in Vienna on 22 January 1931. Pope John Paul II beatified him on 23 March 2003.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_20030323_batthyany_en.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-laszlo-7th-prince-batthyany-strattmann'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'László, 7th Prince Batthyany-Strattmann, a Hungarian%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Laura Vicuña, a Chilean-born schoolgirl educated by Salesian sisters in Argentina, was born in Santiago in 1891. Her father died in her infancy, and she moved with her mother to Argentina. She attended a small girls'' school run by the Daughters of Mary Help of Christians at Junín de los Andes, where she prepared for First Communion and Confirmation. Convinced that love means giving one''s life for another, she offered her life to God for her mother''s conversion. Shortly before her death in 1904 she told her mother, who repented and went to confession. Pope John Paul II beatified her on 3 September 1988 at Colle Don Bosco. Her memorial is 22 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/laura-vicuna.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-laura-vicuna'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A Chilean child noted for religious devotion, Laura del%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Vincent Pallotti, a Roman priest and founder of the Society of the Catholic Apostolate, was born in Rome on 21 April 1795. He was ordained at the Lateran Basilica on 16 May 1818. He taught that every baptized person, laity included, shares in the Church''s mission, and he worked for the continuing formation of priests; from 1839 he led weekly conferences for Roman clergy at the church of the Holy Spirit of the Neapolitans on Via Giulia. He died in 1850. Pope Pius XII beatified him on 22 January 1950, and Pope John XXIII canonized him on 20 January 1963 in St Peter''s Basilica. His memorial is 22 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/vincenzo-pallotti.html","https://www.vatican.va/content/john-xxiii/it/homilies/1963/documents/hf_j-xxiii_hom_19630120_vincenzo-pallotti.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-vincent-pallotti'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'As founder, Vincent Pallotti, SAC, an Italian Catholic%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'William Joseph Chaminade, a priest of Bordeaux and founder of the Marianist family, was born at Périgueux in 1761 and ordained in 1785. During the French Revolution he refused the oath required by the Civil Constitution of the Clergy and went on ministering in secret. In 1797 he fled to Zaragoza, returning to Bordeaux in November 1800 to renew the Marian Sodality there. With Adèle de Batz de Trenquelléon he founded the Daughters of Mary Immaculate at Agen in 1816, and in 1817 he founded the Society of Mary. He died at Bordeaux on 22 January 1850. Pope John Paul II beatified him on 3 September 2000.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/dam/wss/news_services/liturgy/saints/ns_lit_doc_20000903_bl-chaminade_en.html","https://w2.vatican.va/content/john-paul-ii/en/homilies/2000/documents/hf_jp-ii_hom_20000903_beatification.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-william-joseph-chaminade'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Guillaume-Joseph Chaminade, SM, a French Catholic priest,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'William Patenson, a priest and martyr of England, was born in the north of the country and studied at the English College at Reims from 1584. Ordained in September 1587, he returned to the English mission in January 1589. In December 1591 he was arrested in Clerkenwell after saying Mass at the house of Lawrence Mompesson, and he was condemned at the Old Bailey soon after Christmas. In prison he is said to have reconciled several thieves to the Church. He was executed at Tyburn on 22 January 1592. Pope Pius XI beatified him on 15 December 1929.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/11542a.htm","https://www.encyclopedia.com/religion/encyclopedias-almanacs-transcripts-and-maps/patenson-william-bl"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-william-patenson'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'William Patenson, an English martyr and Roman Catholic%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Agathangelus, a martyr of the early Church, is named in the Roman Martyrology at Ancyra in Galatia, where on 23 January he suffered under the governor Lucius, on the same day as Bishop Clement of that city. The Catholic Encyclopedia describes Ancyra as an early Christian city with several martyrs, among whom Clement is best known, and warns that the written accounts of these martyrs have little standing as history. For that reason nothing more about the life of Agathangelus can be reliably told.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/01-23.html","https://www.newadvent.org/cathen/01513a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-agathangelus-of-rome'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Agathangelus of Rome was a martyr in the reign of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Benedetta Bianchi Porro, a lay woman of the diocese of Forlì-Bertinoro, was born on 8 August 1936 at Dovadola. Polio in childhood left her walking impaired, and later diffuse neurofibromatosis gradually took her sight, hearing, taste, smell and the use of her legs, until she was bedridden and almost unable to speak. She came to see her suffering as her vocation and an apostolate, above all for young people and the sick, and a 1962 pilgrimage to Lourdes deepened this. She died on 23 January 1964. Her heroic virtues were recognised in 1993, and she was beatified at Forlì on 14 September 2019 under Pope Francis.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/benedetta-bianchi-porro.html","https://www.vaticannews.va/it/santo-del-giorno/01/23.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-benedetta-bianchi-porro'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Benedetta Bianchi Porro, from Romagna, was an Italian Roman%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Clement, a bishop of Ancyra in Galatia, is counted among the martyrs of that early Christian city. The Roman Martyrology says he suffered torments many times and completed his martyrdom under Emperor Diocletian, and it keeps his memory on 23 January; the same entry names Agathangelus as suffering that day under the governor Lucius. The Catholic Encyclopedia notes that a medieval church at Ancyra preserves his memory, but cautions that the Acts of Clement cannot claim high rank as historical documents, so few reliable details of his life are known.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/01-23.html","https://www.newadvent.org/cathen/01513a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-clement-of-ancyra'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Clement of Ancyra was a bishop in the time of the Roman%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Emerentiana, a virgin and martyr of Rome, was still a catechumen when she died. According to the legend of Saint Agnes, she was Agnes''s foster-sister. The Catholic Encyclopedia relates that some days after Agnes was buried, Emerentiana went to pray at her grave and was suddenly attacked by pagans and killed with stones. She was buried in the great cemetery not far from the cemetery of Agnes. The Roman Martyrology names her on 23 January, and the Church keeps her feast on that day.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/05401b.htm","https://roman-martyrology.brandt.id.au/martyrs/01-23.html","https://www.vaticannews.va/it/santo-del-giorno/01/23.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-emerentiana'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Emerentiana, a Roman virgin and martyr, lived near the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Ildephonsus, a bishop and archbishop of Toledo in Spain, came from a distinguished family and was nephew of Eugenius, his predecessor in the see. Despite his father''s opposition he became a monk at Agli near Toledo, where he later served as abbot, and he founded and endowed a convent of nuns. King Reccesvinth called him to the see of Toledo in late 657, and he governed it a little over nine years until his death on 23 January 667. He wrote a defence of the perpetual virginity of Mary, treatises on baptism and a supplement on famous men. The Roman Martyrology honours him on 23 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/07649b.htm","https://roman-martyrology.brandt.id.au/martyrs/01-23.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-ildephonsus-of-toledo'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A scholar and theologian, Ildefonsus (also Ildephonsus) was%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Parmenas, a deacon of the apostolic church at Jerusalem, is named in the Acts of the Apostles among the seven men chosen by the community and set apart by the Apostles to care for the poor, together with Stephen and Philip. The Catholic Encyclopedia says nothing further is known about him. The Roman Martyrology, under 23 January, records that he won martyrdom at Philippi in Macedonia under Emperor Trajan.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/bible/act006.htm","https://www.newadvent.org/cathen/13741c.htm","https://roman-martyrology.brandt.id.au/martyrs/01-23.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-parmenas'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Parmenas was among the Seven Deacons chosen for service in%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Cadoc, a Welsh abbot associated with the monastery of Llancarvan in Glamorgan, is remembered in the ancient lives of the saint as its founder. The Catholic Encyclopedia reports two views: that Llancarvan began around the middle of the fifth century, with Dubricius as its first head and Cadoc his successor, or that Cadoc himself established it about a century later. The same source warns that these lives confuse two, or possibly three, saints of the same name, so nothing certain can be drawn from them about which Cadoc did what.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.catholic.com/encyclopedia/llancarvan"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-cadoc'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Cadoc (also written Cadog) lived in the 5th–6th%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Felician, a bishop of Foligno in Umbria, was according to the Roman Martyrology consecrated to that city''s see by Pope Victor. He was martyred at Foligno in extreme old age, in the time of Emperor Decius, and the Martyrology commemorates him on 24 January. His relics are kept in the cathedral of Foligno, which bears his name.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/01-24.html","https://www.beweb.chiesacattolica.it/cattedrali/cattedrale/709/Chiesa+di+San+Feliciano"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-felician-of-foligno'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Felicianus of Foligno (Italian: San Feliciano di Foligno),%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Marie Poussepin, a founder of the Dominican Sisters of Charity of the Presentation of the Blessed Virgin, was born on 14 October 1653 at Dourdan in France, into a comfortable family of artisans. Her mother was treasurer of the local Confraternity of Charity for sick poor people, and from childhood Marie served the poor as a member of the Dominican Third Order. She established her congregation at Sainville, and the Constitutions directed the sisters to work for the good of the parish, to teach young people and to serve the sick poor. She died on 24 January 1744. Pope John Paul II beatified her on 20 November 1994.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/marie-poussepin.html","https://www.vatican.va/content/john-paul-ii/fr/homilies/1994/documents/hf_jp-ii_hom_19941120_nuovi-beati.html","https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_list_blesseds-jp-ii_en.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-marie-poussepin'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'French Dominican Marie Poussepin was the founder of a%';

-- @idempotent-recoverable
--
-- 36 saints' biographies in the editors' own words, from the Church's own pages.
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
        'biography', 'Francesco Maria Greco, a priest of Acri in Calabria and founder of the Little Workers of the Sacred Hearts, was ordained in 1881 and from 1888 served as archpriest of the church of San Nicola there. He gave himself to catechesis, youth work and the care of the poor and sick, and set up a hospital in Acri. In 1893, with Sister Maria Teresa De Vincenti, he began that congregation of sisters and later extended his work to the Italo-Albanian communities of the Byzantine rite. He died in Acri on 13 January 1931. He was beatified on 21 May 2016 at Cosenza under Pope Francis, and his memorial is 13 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/francesco-maria-greco.html","https://www.ewtn.com/catholicism/library/good-parish-priest-5512"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-francesco-maria-greco'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Francesco Maria Greco, an Italian Roman Catholic priest,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Leontius, a bishop of Caesarea in Cappadocia in the early fourth century, consecrated Gregory the Illuminator as bishop of the Armenians in 302, according to the Catholic Encyclopedia, which follows Cardinal Hergenröther. After that the Armenian Church depended on Caesarea, and its primates travelled there to be consecrated until the Monophysite schism. The 1916 Roman Martyrology names him on 13 January as a bishop of Caesarea who opposed the pagans in the time of the Emperor Licinius and the Arians in the time of Constantine.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/07023a.htm","https://www.newadvent.org/cathen/01736b.htm","https://roman-martyrology.brandt.id.au/martyrs/01-13.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-leontius-of-caesarea'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Leontius of Caesarea held the see of Caesarea Mazaca in%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Mungo, also called Kentigern, was a bishop and the first bishop of Glasgow. According to the Catholic Encyclopedia he was born about 518, began preaching on the Clyde where Glasgow now stands, and was consecrated bishop around 540 with the support of King Roderick of Strathclyde. Hostility to the faith drove him into Wales, where he founded a monastery at Llanelwy, now St Asaph. He returned to Cumbria about 573 and later went back to Glasgow, where Saint Columba visited him. He died there on 13 January, in the year 603 by that article''s reckoning, and was buried on the site of the present cathedral. His feast is kept across Scotland on 13 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/08620a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-mungo'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Kentigern, called Mungo, worked as a missionary in the late%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Veronica of Binasco, an Augustinian nun and lay sister, lived at the monastery of Santa Marta in Milan. Born to a poor farming family at Binasco, she received no schooling and received the habit only after repeated requests. She cared for sick sisters, begged alms for the community and the poor, and was reputed to have gifts of prophecy and discernment. She died on 13 January, and crowds came to venerate her. In 1517 Pope Leo X allowed her feast to be kept at Santa Marta, and in 1672 Pope Clement X extended this to all Augustinians. The 1916 Roman Martyrology lists her at Milan on 13 January, and her remains rest in the parish church of Binasco.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://agostinjani.org/en/spirituality/augustinian-saints-and-blessed/205-augustinian-blessed/939-blessed-veronica-negroni-from-binasco-13th-january.html","https://www.midwestaugustinians.org/bl-veronica-of-binasco","https://roman-martyrology.brandt.id.au/martyrs/01-13.html","https://www.newadvent.org/cathen/15362a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-veronica-of-milan'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Veronica of Milan, an Italian nun, belonged to the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Alfonsa Clerici, a nun of the Sisters of the Most Precious Blood of Monza, was born at Lainate near Milan in 1860 and entered the congregation, beginning her novitiate on 15 August 1883. She taught, directed the congregation''s college and served on its general council during a financial crisis. For about nineteen years she directed the Diocesan Institute of Providence in Vercelli, which educated poor girls and young women. She died suddenly at Vercelli on 14 January 1930. She was beatified at Vercelli on 23 October 2010 under Pope Benedict XVI, and her liturgical memorial is 14 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/alfonsa-clerici.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-alfonsa-clerici'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Alfonsa Clerici, from Italy, was a religious sister in a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Dacius, also written Datius, a bishop of Milan in the sixth century, held that see from about 530 to 552. The Catholic Encyclopedia notes that he lived almost all that time in exile at Constantinople because of the Gothic War. The 1916 Roman Martyrology lists him on 14 January as bishop and confessor at Milan and adds that Pope Saint Gregory the Great mentioned him.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/10298a.htm","https://roman-martyrology.brandt.id.au/martyrs/01-14.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-dacius'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Dacius or Datius held the see of Milan as Bishop from c.%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Lazarus, known as Devasahayam, was a layman and martyr of Travancore in southern India. Born in 1712 to Hindu parents, he served as a treasurer in the royal palace. He was baptized on 14 May 1745 and given the name Devasahayam, which corresponds to the biblical Lazarus. His conversion was taken as treason. He ate with people of lower caste, spoke of the Gospel and condemned injustice. Arrested in 1749 on false charges, he was beaten, bound to a tree for months and finally shot at Kattadi Malai on 14 January 1752. Pope Benedict XVI declared him Blessed on 2 December 2012, and Pope Francis canonized him on 15 May 2022.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/libretti/2022/20220515-libretto-canonizzazione.pdf","https://www.vaticannews.va/en/pope/news/2022-05/pope-francis-at-canonization-mass.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-devasahayam-pillai'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Devasahayam Pillai, an Indian layman, was a martyr of the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Felix of Nola, a priest and confessor of Nola near Naples in the third century, gave away most of his inheritance to the poor after his father died and was ordained by Bishop Maximus. In the Decian persecution of 250 he was scourged, chained and imprisoned; an angel freed him, and he hid for six months in a dry well. When the people later wanted him as bishop he asked them to choose a priest senior to him, and he lived simply on rented land, giving the surplus to the poor. He died at an advanced age on 14 January. The 1916 Roman Martyrology calls him renowned for miracles, and five churches honoured him outside Nola.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/06033b.htm","https://roman-martyrology.brandt.id.au/martyrs/01-14.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-felix-of-nola'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Felix of Nola, a Christian priest, served in Nola, a town%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Fulgentius, a bishop of Écija (Astigi) in southern Spain at the start of the seventh century, belonged to a family of saints: his brothers Leander and Isidore both became archbishops of Seville, and his sister was Saint Florentina. He probably became bishop between about 590 and 600, and Isidore dedicated his work on the Church''s liturgical offices to him at his request. He took part in the second synod of Seville in 619 and died before 633. The Bollandists give his feast as 14 January. A later tradition says his relics were rediscovered in the fourteenth century at Berzocana.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/06315a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-fulgentius-of-cartagena'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Fulgentius of Cartagena, a native of that city born in the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Macrina the Elder, a confessor of the faith from Neocaesarea in Pontus, knew Saint Gregory Thaumaturgus, the first bishop of her town, in her childhood. During the persecution of Diocletian she and her husband fled and suffered many hardships, and so she is honoured as a confessor. She shaped the early religious formation of her grandchildren, among them Basil the Great. The Catholic Encyclopedia reckons that she died in the early 330s. The 1916 Roman Martyrology names her on 14 January at Neocaesarea.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/09508b.htm","https://roman-martyrology.brandt.id.au/martyrs/01-14.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-macrina-the-elder'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Macrina the Elder had a son, Basil the Elder, and her%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Odoric of Pordenone, a Franciscan friar and missionary, was born around 1286 at Villanova near Pordenone in Friuli. He entered the Friars Minor at Udine about 1300. Leaving Padua in April 1318, he travelled through Persia and India, then by way of Sumatra, Java and Borneo to Canton, Hangzhou and Peking, where he stayed three years. He came home overland through Tibet in 1330 and in May of that year dictated an account of his journeys at Padua. He died at Udine on 14 January 1331, and the Church gives him the title Blessed.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/12281a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-odoric-of-pordenone'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A Franciscan friar and missionary explorer, Odoric of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Peter Donders, a priest and missionary, was born at Tilburg in Holland, worked as a weaver, and taught catechism to children in his spare time. With help from his parish priest he entered the seminary and was ordained on 5 June 1841. He went to the Dutch colony of Suriname, where he served Paramaribo, the plantations and the river settlements. From 1856 he cared for the patients at the government leprosarium at Batavia. He later became a Redemptorist, making his vows in 1867. He died among his patients on 14 January 1887. Pope John Paul II beatified him in St Peter''s Square on 23 May 1982.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.cssr.news/2022/01/january-14-memorial-of-bl-peter-donders/","https://www.cssr.news/2015/09/blessed-peter-donders/","https://www.vatican.va/content/john-paul-ii/la/apost_letters/1982/documents/hf_jp-ii_apl_19820523_ex-quo-christus.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-peter-donders'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Petrus Norbertus Donders was a Dutch Roman Catholic priest%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Arnold Janssen, a priest of the diocese of Münster and founder of the Divine Word Missionaries, was born on 5 November 1837 at Goch in the Rhineland, the second of ten children. Ordained on 15 August 1861, he taught science and mathematics at Bocholt and directed the Apostleship of Prayer in his diocese. In 1873 he gave up teaching, and soon afterwards he founded a missionary magazine, The Little Messenger of the Sacred Heart; on 8 September 1875 he opened a mission house at Steyl in Holland, the beginning of the Divine Word Missionaries. He also founded two congregations of sisters, the Servants of the Holy Spirit and the cloistered Servants of the Holy Spirit of Perpetual Adoration. He died on 15 January 1909. He was canonized by Pope John Paul II on 5 October 2003.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_20031005_janssen_en.html","https://www.vatican.va/content/john-paul-ii/en/homilies/2003/documents/hf_jp-ii_hom_20031005_canonizations.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-arnold-janssen'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Arnold Janssen was a Catholic priest and missionary of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Ceolwulf, a king of Northumbria who ended his life as a monk, was the ruler to whom Bede dedicated his Ecclesiastical History. Early in his reign his subjects seized him and shut him in a monastery, but he escaped and regained the crown. In 738 he resigned and became a monk at Lindisfarne, giving the community treasures and lands. He died there in 764 and was buried beside Saint Cuthbert. According to the Catholic Encyclopedia, miracles were reported at his tomb, and his feast is kept on 15 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/03537a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-ceolwulf-of-northumbria'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Ceolwulf reigned as King of Northumbria from 729 to 737,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Francis Ferdinand de Capillas, a Dominican priest, missionary and martyr in China, is honoured as the first martyr of that country. When the Manchu Tartars invaded the region of Fujian and showed hostility to the Christian faith, they imprisoned and tortured him. He was beheaded on 15 January 1648 while saying the Sorrowful Mysteries of the Rosary with others. The Holy See recognises him as a Protomartyr of China. He is counted among the Martyrs of China, Augustine Zhao Rong and companions, whom Pope John Paul II canonized on 1 October 2000.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_20001001_zhao-rong-compagni_en.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-francis-ferdinand-de-capillas'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A Spanish Dominican friar, Francis Fernández de Capillas%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Maurus, a monk and abbot, was a disciple of Benedict at Subiaco. The Catholic Encyclopedia describes him as a deacon and the son of the Roman nobleman Equitius, though several Italian towns also claim him. Pope Gregory the Great presents him in his Dialogues as a model of religious obedience. According to a later Life, he travelled to Gaul in 543 and became first superior of the abbey at Glanfeuil, which afterwards took his name; scholars dispute the reliability of that Life. The 1916 Roman Martyrology lists him on 15 January as abbot and disciple of Benedict, in the diocese of Angers. The Catholic Encyclopedia gives 584 as the year of his death.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/10072a.htm","https://roman-martyrology.brandt.id.au/martyrs/01-15.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-maurus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'An Italian Catholic monk, Maurus, OSB (512–584) is%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Nikolaus Gross, a Catholic layman and martyr, a miners'' trade unionist and newspaper editor from Niederwenigern near Essen, was a husband and the father of seven children. He worked as a miner and rose to become editor-in-chief of the Westdeutsche Arbeiterzeitung, the paper of the Catholic workers'' association, which the Nazi regime banned in November 1938. He rejected Nazism on religious grounds and joined the resistance. Arrested in August 1944, he was sentenced to death by the People''s Court and hanged at Berlin-Plötzensee on 23 January 1945. Pope John Paul II beatified him as a martyr on 7 October 2001. His memorial is 15 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_20011007_beat-gross_en.html","https://www.vatican.va/content/john-paul-ii/en/homilies/2001/documents/hf_jp-ii_hom_20011007_beatification.html","https://www.causesanti.va/it/santi-e-beati/nikolaus-gross.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-nikolaus-gross'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Nikolaus Gross, a German layman of the Roman Catholic%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Romedius, a hermit of the Val di Non in the Trentino, is remembered as a nobleman from Thaur near Innsbruck who gave his goods to the Church and lived a life of penance as a hermit. The Archdiocese of Trent places his hermit''s consecration in the eleventh century, and he rests in the highest chapel of the sanctuary that bears his name. His feast is 15 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.diocesitn.it/pagine-di-storia/","https://www.diocesitn.it/wp-content/uploads/2020/02/com15gen20_SanRomedio.docx","https://gcatholic.org/saints/data/martyrology2004-1b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-romedius'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Romedius. Despite being a nobleman''s son, he%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Berard of Carbio, a Franciscan friar, missionary and martyr from Umbria, was received into the order by Francis himself. Francis sent him with four companions, Peter, Otho, Accursius and Adjutus, to preach to the Muslims of Spain and Morocco. After first working in Portugal and Spain, they reached Morocco and preached openly, so the ruler had them imprisoned and then killed by the sword on 16 January 1220. The Roman Martyrology of 1916 records their martyrdom on that day. Their remains were carried to Coimbra in Portugal. Pope Sixtus IV canonized Berard and his companions in 1481.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/02485b.htm","https://www.franciscans.ie/life-mission/spirituality/franciscan-saints/ss-berard-companions/","https://roman-martyrology.brandt.id.au/martyrs/01-16.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-berard-of-carbio'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Berard of Carbio was a Franciscan friar of the thirteenth%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Fursey, an Irish monk and abbot, was born into a noble family and educated by monks of Brendan the Traveller, entering religious life at Inisquin on Lough Corrib. He became famous for trance visions of heaven and hell, which were widely retold in the Middle Ages. He founded a monastery at Rathmat, preached through Ireland, then crossed to East Anglia, where he built a house at Burgh Castle in Suffolk. When war threatened he went to Gaul, was welcomed at Péronne, and built a monastery at Lagny near Paris. He died around 650 on 16 January. His body was taken to Péronne, where the 1916 Roman Martyrology lists him as confessor.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/06324d.htm","https://roman-martyrology.brandt.id.au/martyrs/01-16.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-fursey'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Fursey was an Irish monk. Reportedly he experienced%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Giuseppe Tovini, a lawyer and Catholic layman of Brescia in northern Italy, was born on 14 March 1841 at Cividate Camuno. Known for his legal skill and professional integrity, he was also a husband, a family man and a teacher. He held public office in Cividate Camuno and Brescia, defended Catholic schools and freedom of teaching, and supported social organizations and the opening of many Christian schools. He died in 1897. Pope John Paul II presided at his beatification at Brescia on 20 September 1998. His liturgical memorial is 16 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/giuseppe-antonio-tovini.html","https://www.vatican.va/content/john-paul-ii/la/apost_letters/1998/documents/hf_jp-ii_apl_19980920_nos-vos.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-giuseppe-tovini'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Giuseppe Antonio Tovini, an Italian banker and lawyer,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Honoratus, a monk and bishop of Arles in southern Gaul, was born around 350 into a prominent family, probably in northern Gaul, and became a Christian with his brother Venantius. A journey east ended early when his brother died in Greece. Honoratus settled on the island of Lérins, where disciples gathered round him and formed a monastery that later trained many bishops and writers. About 426, after the murder of Patroclus, he was called to govern Arles, restored order and orthodoxy, and still guided Lérins from afar. He died in 429. The 1916 Roman Martyrology lists him on 16 January as bishop and confessor at Arles.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/07451a.htm","https://roman-martyrology.brandt.id.au/martyrs/01-16.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-honoratus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Honoratus, founder of Lérins Abbey, went on to become an%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Joseph Vaz, a priest of the Oratory and missionary born in Goa, travelled to Sri Lanka, then called Ceylon, out of zeal for its people. Under religious persecution he disguised himself as a beggar and celebrated the sacraments in secret, often at night, strengthening the persecuted Catholic community. During a smallpox epidemic at Kandy the king allowed him greater freedom, and from there he reached other parts of the island, serving people of every background and caring especially for the sick. He died worn out and revered for his holiness. Pope Francis canonized him at Colombo on 14 January 2015.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/francesco/en/homilies/2015/documents/papa-francesco_20150114_srilanka-filippine-omelia-canonizzazione.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-joseph-vaz'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Joseph Vaz CO, an Oratorian priest, was a missionary in%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Juana María Condesa Lluch, a religious sister of Valencia in Spain and the founder of an institute for working women, was born there on 30 March 1862 and gave her life to the service of working women, girls and children. In 1884 she opened her first house for working women in Valencia, and the diocese approved her institute in 1892. It is now the Congregation of the Handmaids of the Immaculate Conception, Protectors of Working Women. She died on 16 January 1916. Pope John Paul II beatified her on 23 March 2003, and her liturgical memorial is 16 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/juana-condesa-lluch.html","https://www.vatican.va/content/john-paul-ii/en/homilies/2003/documents/hf_jp-ii_hom_20030323_beatif.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-juana-maria-condesa-lluch'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A Spanish religious sister, Juana María Condesa Lluch set%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Louis-Antoine Ormières, a French priest and founder of the Sisters of the Guardian Angel, was born on 14 July 1809 at Quillan in the diocese of Carcassonne and ordained on 21 December 1833. On 3 December 1839 he began that institute. He died at Gijón in Spain on 16 January 1890. He was beatified on 22 April 2017 under Pope Francis. His liturgical memorial is 16 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/luis-antonio-rosa-ormieres.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-louis-antoine-rose-ormieres-lacase'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A French Roman Catholic priest of the Diocese of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Marcellus I, a bishop of Rome and pope, was elected in 308, after a vacancy that followed the persecution under Diocletian. He divided the city''s church administration into twenty-five districts, each under a presbyter, and laid out a new cemetery on the Via Salaria. He insisted that Christians who had lapsed in the persecution complete penance before readmission, and the dispute became violent. Emperor Maxentius sent him into exile, and he died soon afterwards, in 309. The 1916 Roman Martyrology records him on 16 January on the Via Salaria as pope and martyr, and the Catholic Encyclopedia says he was venerated as a saint.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["http://newadvent.org/cathen/09640b.htm","https://roman-martyrology.brandt.id.au/martyrs/01-16.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-marcellus-i'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Pope Marcellus I was Rome''s bishop. His tenure ran from May%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Titian of Oderzo, a bishop of the ancient see of Opitergium in the Veneto, lived in the seventh century. According to tradition he was born at Eraclea and was sent as a boy to Oderzo, where Bishop Floriano trained him. He became a deacon, then a priest and archdeacon, and when Floriano resigned to preach among unbelievers, the clergy and people chose Titian to succeed him. Tradition gives him some twenty-five years in office, resisting Arianism and the schism of the Three Chapters, and places his death at Oderzo on 16 January, about 632. His body was carried to Ceneda, and he is principal patron of the diocese of Vittorio Veneto. The 1916 Roman Martyrology lists him on 16 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.diocesivittorioveneto.it/san-tiziano-2/","https://roman-martyrology.brandt.id.au/martyrs/01-16.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-titian-of-oderzo'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Titian of Oderzo (Italian: San Tiziano di Oderzo)%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Gamelbert of Michaelsbuch, a priest of Bavaria, is venerated as a blessed. According to the abbey of Metten, the origins of that monastery lie in his bequest. His heir, the blessed Utto, probably set up the house as a family monastery, and monks from the island of Reichenau later settled there, with Utto as first abbot. The abbey dates its foundation to the year 766, and in 788 Charlemagne granted it royal protection and immunity.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.kloster-metten.de/geschichte","https://www.kloster-metten.de/?page_id=12878"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-gamelbert-of-michaelsbuch'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Gamelbert, a Christian priest honored as Blessed, worked%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Jenaro Sánchez Delgadillo, a priest and martyr of Mexico, was born on 19 September 1886 at Zapopan, in the Archdiocese of Guadalajara. He served as vicar of Tamazulita, in the parish of Tecolotlán, in the Diocese of Autlán. Soldiers arrested him while he was walking in the fields with friends, and on the night of 17 January 1927 they hanged him on a hill near Tecolotlán, afterwards abusing his body. Pope John Paul II beatified him on 22 November 1992 and canonized him on 21 May 2000 in Saint Peter''s Square, together with the other Mexican martyrs of that group.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_20000521_delgadillo_it.html","https://www.causesanti.va/it/santi-e-beati/cristobal-magallanes-jara.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-jenaro-sanchez-delgadillo'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Jenaro Sánchez y Delgadillo, a Mexican Catholic priest, was%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Roseline de Villeneuve, a Carthusian nun and prioress, was born in 1263 at the château of Arcs in Provence. She overcame her father''s resistance to her vocation and entered the Carthusian nuns at Bertaud in Dauphiné, where she was consecrated in 1288. She later succeeded her aunt, Blessed Jeanne de Villeneuve, as prioress of Celle-Roubaud in the diocese of Fréjus. Visions, severe austerities and power over evil spirits are attributed to her. She obtained leave to resign her office before she died on 17 January 1329. Her brother Elzéar, bishop of Digne, oversaw the first translation of her remains in 1334. Her long-standing local cult was confirmed for the diocese of Fréjus by a decree of 1851 and for the Carthusian Order in 1857.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/13192a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-roseline-de-villeneuve'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A French Carthusian nun, Roseline of Villeneuve is a saint%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Teresio Olivelli, a lay Catholic and martyr, was born on 7 January 1916 at Bellagio in Italy, into a middle-class family with deep Christian roots. He took a law degree in 1938, took part in Catholic university and charitable groups, and later joined the resistance, where he produced the underground paper Il Ribelle. In a German camp at Hersbruck on 31 December 1944 he tried to protect a young Ukrainian prisoner from a guard''s blows and was kicked in the abdomen; he died of the injuries on 17 January 1945. He was beatified at Vigevano on 3 February 2018 under Pope Francis.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/teresio-olivelli.html","https://www.vatican.va/content/francesco/en/angelus/2018/documents/papa-francesco_angelus_20180204.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-teresio-olivelli'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Teresio Olivelli, an Italian Roman Catholic soldier in%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Deicolus, a monk and abbot, was born in Ireland, in Leinster, around 530. He crossed to Gaul in 576 and laboured with Saint Columbanus in Austrasia and Burgundy. When King Thierry expelled Columbanus in 610, Deicolus meant to follow his master but had to give up the journey, and he settled in a deserted place called Lure. There he founded the abbey of Lure, which in time took on the Rule of Columbanus. Near the end of his life he handed the government of the house to a young monk named Columbanus and spent his last days in prayer. He died at Lure on 18 January 625. The 1916 Roman Martyrology names him on that day as an abbot and disciple of Columbanus.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/04678b.htm","https://roman-martyrology.brandt.id.au/martyrs/01-18.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-deicolus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Deicolus, an elder brother of Saint Gall, is venerated as a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Faci of Cremona, a goldsmith and lay penitent, was born at Verona around 1196. For political reasons he left his city at about the age of thirty and settled in Cremona, where he practised his craft. Returning to Verona to make peace with his opponents, he was imprisoned there for some years. Back in Cremona he supported the confraternity of the Holy Spirit, which gathered alms for poor people too ashamed to beg. He gave his earnings to the poor, made altar vessels for churches, and travelled on pilgrimage to Rome and Compostela. He died at dawn on 18 January 1272, and his relics rest in the cathedral of Cremona. The Roman Martyrology calls him blessed.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.diocesidicremona.it/fratello-facio-il-santo-della-carita-lavoratore-e-pellegrino-13-01-2022.html","https://gcatholic.org/saints/data/martyrology2004-1b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-faci-de-cremona'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Italian saint Fazzio of Verona (1190–1272), a goldsmith,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Félicité Pricet, a lay peasant woman of France and a martyr, was born around 1746 at Châtillon. During the French Revolution she was shot to death at Avrillé, near Angers, on 18 January 1794, out of hatred for the Christian religion. She is counted among the ninety-nine martyrs led by the priest Guillaume Repin, whom Pope John Paul II beatified in Rome on 19 February 1984.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/roman_curia/pontifical_academies/cult-martyrum/martiri/001.html","https://www.chiesacattolica.it/santo-del-giorno/?data-liturgia=20220118"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-felicite-pricet'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Félicité Pricet numbered among the French Catholic martyrs%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Margaret of Hungary, a Dominican nun, was the daughter of King Béla IV of Hungary and Queen Maria. Her parents had promised to give her to God, and from childhood she lived among the Dominican sisters, later in the convent on the island in the Danube near Buda that now bears her name. She made her profession in 1254 and received the veil in 1261. She refused a royal marriage proposed for her, chose poverty and severe penance, did the humblest work in the house, and was devoted to the Passion of Christ and the Eucharist. She died in her convent on 18 January, and pilgrims came to her tomb. Pope Pius VI approved her veneration as blessed on 28 July 1789, and Pope Pius XII canonized her on 19 November 1943.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/margherita-d-ungheria.html","https://www.newadvent.org/cathen/09654a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-margaret-of-hungary'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A Dominican nun, Margaret of Hungary (OP) was the daughter%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Mattia Ciccarelli, an Augustinian nun and abbess known in religion as Cristina, was born in 1480 at Colle dei Lucoli near L''Aquila, the youngest of six children. In 1505 she entered the Augustinian monastery of Saint Lucy at L''Aquila, took the name Cristina, and was chosen several times to lead her community, which she kept faithful to the common life of her order. She died on 18 January 1543. Her body lay first at Saint Lucy, and when that monastery was suppressed in 1908 it was moved to the Augustinian house of Sant''Amico in L''Aquila. Her long-standing cult was confirmed in 1841 by Pope Gregory XVI, and the Roman Martyrology lists her on 18 January as blessed Cristina (Mattia) Ciccarelli, virgin.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://agostinjani.org/witness-of-sainthood/augustinian-blessed/blessed-christina-from-aquila-18th-january/","https://www.midwestaugustinians.org/bl-christine-of-laquila","https://www.chiesacattolica.it/santo-del-giorno/?data-liturgia=20220118"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-mattia-ciccarelli'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Mattia Ciccarelli, known in religion as Cristina, was an%';

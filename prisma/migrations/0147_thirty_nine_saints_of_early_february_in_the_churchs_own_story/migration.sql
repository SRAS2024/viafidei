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
        'biography', 'Marie-Eugène de l''Enfant-Jésus, a Discalced Carmelite friar and the founder of the secular institute Notre-Dame de Vie, was born Henri Grialou in 1894 and entered the Carmelite order in 1922. He became known as a preacher and spiritual director who explained the teaching of the great Carmelite masters. He established Notre-Dame de Vie in 1932, and it is now present in many countries. His cause was opened at Avignon in 1985. Pope Francis authorised his beatification, which took place on 19 November 2016 at the Parc des expositions in Avignon. His local feast is 4 February.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.archivioradiovaticana.va/storico/2016/11/19/b%C3%A9atification_du_p%C3%A8re_carme_marie-eug%C3%A8ne_de_l%E2%80%99enfant-j%C3%A9sus_/fr-1273537","https://pere-marie-eugene.org/en/beatification-2/a-life-which-irradiates/","https://www.ocds.info/FrMarieEugene.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-marie-eugene-de-l-enfant-jesus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Marie-Eugene de L''Enfant-Jésus, OCD, a French Catholic%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Rabanus Maurus, a Benedictine monk and abbot of Fulda, later archbishop of Mainz, was born at Mainz and took vows at Fulda while young. He studied under Alcuin at Tours, who gave him the name Maurus, and he led the Fulda school, which became the most renowned centre of learning in the Frankish realm. Elected abbot in 822, he built churches and enlarged the library. After resigning in 842 he lived in prayer and writing, and in 847 he became archbishop of Mainz. He died at Winkel on 4 February 856. The Catholic Encyclopedia records that he is styled Blessed, and his feast is kept on 4 February in Fulda, Mainz and Limburg.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/12617a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-rabanus-maurus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Rabanus Maurus Magnentius (also Hrabanus or Rhabanus) was a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Adelaide, abbess of Vilich, a Benedictine nun, was born at Cologne in the later tenth century, the daughter of Count Megingoz of Gelder. She entered the convent of St Ursula in Cologne, where the rule of St Jerome was followed. When her parents founded a convent at Vilich near Bonn, she became its first abbess and brought in the Benedictine Rule. She is said to have had her nuns learn Latin so they could understand the Divine Office. After her sister Bertrada, she governed St Maria im Kapitol in Cologne. She was a friend and counsellor of Archbishop Heribert, died at Cologne probably in 1015 and was buried at Vilich. Her feast is 5 February.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.encyclopedia.com/religion/encyclopedias-almanacs-transcripts-and-maps/adelaide-vilich-st"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-adelaide-abbess-of-vilich'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Adelaide, Abbess of Vilich, also called Adelheid, was%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Avitus, a bishop of Vienne in Gaul, belonged to a leading Gallo-Roman family and succeeded his father Hesychius in the see around 490. He won the trust of the Arian Burgundian king Gundobad and converted Gundobad''s son Sigismund, who made him a counsellor. He opposed Arianism, Semipelagianism and the Acacian schism, upheld the authority of the Apostolic See, and was prominent at the synod of Epaon in 517. He wrote letters, homilies and biblical poems, including a letter to Clovis on his baptism. He died around 518 to 519. The 1916 Roman Martyrology names him on 5 February as a blessed bishop and confessor at Vienne.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/02161c.htm","https://www.encyclopedia.com/religion/encyclopedias-almanacs-transcripts-and-maps/avitus-vienne-st","https://roman-martyrology.brandt.id.au/martyrs/02-05.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-avitus-of-vienne'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Alcimus Ecdicius Avitus, a Latin poet, was bishop of Vienne%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Bertulf of Renty, the abbot believed to have founded the abbey of Renty near Saint-Omer, probably died there around 705. According to tradition he was born a pagan in Germany and went to Gaul, where he was baptized. He became steward to a count and inherited the count''s estates at Renty. He entered the abbey and became its abbot. His relics were taken to Boulogne, then to Harlebeke after 935, and in 955 to Saint-Pierre in Ghent. They were lost during the religious wars of the sixteenth century. His life was written in the late eleventh century on sources no older than the tenth, so little can be verified. His feast is 5 February.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.encyclopedia.com/religion/encyclopedias-almanacs-transcripts-and-maps/bertulf-renty-st"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-bertulf-of-renty'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Bertulf, O.S.B., died in Artois in 705; his%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Elisabetta Canori Mora, a Roman wife and mother and a tertiary of the Most Holy Trinity, was born in Rome on 21 November 1774 to Tommaso and Teresa Primoli. She married the lawyer Cristoforo Mora. Her marriage brought great difficulties, yet she stayed faithful, devoted to prayer and to her family, raised her daughters in the faith and obtained her husband''s conversion. He later became a Conventual Franciscan priest. She died in Rome on 5 February 1825. Pope John Paul II beatified her in Rome on 24 April 1994, and her memorial is 5 February.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/elisabetta-canori-mora.html","https://www.vatican.va/content/john-paul-ii/it/homilies/1994/documents/hf_jp-ii_hom_19940424_beatificazioni.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-elisabetta-canori-mora'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Elisabetta Canori Mora, an Italian, belonged to the Third%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Ingenuin, a bishop of Säben (Sabiona) in the Alps, is the first documented bishop of that see, recorded around 580 as a suffragan of the patriarch of Aquileia. He lived in the sixth century. His relics rest in Brixen Cathedral: a sarcophagus in the north transept bears the inscription Corpus Sancti Ingenuini, a bust reliquary is kept in the treasury, and relics lie in the high altar. With Albuin he is a patron saint of the diocese of Bozen-Brixen and of the city of Brixen.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.catholic.com/encyclopedia/diocese-of-brixen","https://www.bz-bx.net/de/news/detail/zum-fest-der-heiligen-ingenuin-und-albuin.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-ingenuinus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Ingenuinus, also spelled Ingenuin or called Jenewein, was%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Philip of Jesus, a Franciscan friar and martyr, was born in Mexico. He joined the Discalced Franciscans of the Province of St Didacus, left the order in 1589 and was readmitted at Manila in 1590 after a period of trade in the Philippines. Sailing in July 1596, his ship was driven by a storm onto the Japanese coast, and the party was imprisoned. He was crucified near Nagasaki and pierced with lances in early February 1597. Pope Urban VIII beatified him in 1627, and Pope Pius IX canonized him with his companions on 8 June 1862. The 1916 Roman Martyrology names the twenty-six martyrs of Japan on 5 February.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/12006b.htm","https://roman-martyrology.brandt.id.au/martyrs/02-05.html","https://www.causesanti.va/it/santi-e-beati/paolo-miki-pietro-battista-blasquez-e-compagni.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-philip-of-jesus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A Spanish Franciscan missionary, Philip of Jesus, OFM, was%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Alfonso Maria Fusco, a diocesan priest of Angri in Campania, was born there on 23 March 1839 and ordained on 29 May 1863. He ran a school for local children, opened a workshop-charity for boys and girls, and in 1897 was made a canon of the cathedral and spiritual director of the Confraternity of Santa Margherita in Angri. He opened an orphanage in 1876 and the Little House of Providence in 1878. On 16 July 1880 the young women of the community received the habit, the beginning of the Sisters of St. John the Baptist. He died on 6 February 1910. Pope John Paul II beatified him on 7 October 2001, and Pope Francis canonized him on 16 October 2016.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.postulazionecausesanti.it/en/san-alfonso-maria-fusco/","https://www.vatican.va/content/john-paul-ii/en/homilies/2001/documents/hf_jp-ii_hom_20011007_beatification.html","https://press.vatican.va/content/salastampa/en/bollettino/pubblico/2016/10/16/161016a.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-alfonso-maria-fusco'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A Roman Catholic priest, Alfonso Maria Fusco was the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Amandus, a monk, missionary and bishop of Maastricht, was born near Nantes at the end of the sixth century into a noble family. He became a monk near Tours, then lived as a hermit at Bourges under Bishop Austregisilus. After a pilgrimage to Rome he was consecrated a missionary bishop, preached at Ghent and across Flanders, and founded monasteries at Ghent and Mount Blandin. Around 649 he became bishop of Maastricht, and later obtained release from that see to return to mission work, including among the Basques. He died at about ninety in his monastery of Elnon. The 1916 Roman Martyrology names him with Vedastus under 6 February.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/01380b.htm","https://roman-martyrology.brandt.id.au/martyrs/02-06.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-amandus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Amandus, usually called Saint Amand, served as bishop of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Angelo da Furci, an Augustinian friar and priest, was born at Furci in the Abruzzo in 1246. He joined the Augustinians at Vasto in 1266 and was ordained priest. He studied at Paris, taught theology, and was known as a theologian and preacher. In 1287 he became superior of the Augustinian province of Naples, and he declined appointment as bishop of Acerra and of Melfi. He died on 6 February 1327 at the convent of St Augustine at the Zecca in Naples. His remains were taken to Furci in 1808. Pope Leo XIII beatified him on 20 December 1888 by confirming a cult existing from time immemorial.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://agostinjani.org/witness-of-sainthood/augustinian-blessed/blessed-angelo-from-furci-4th-february/","https://www.midwestaugustinians.org/bl-angelo-of-furci"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-angelo-da-furci'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Angelo da Furci, an Italian Catholic priest, took vows in%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Antony Deynan, a Japanese layman and martyr of Nagasaki, was one of the twenty-six Christians crucified at Nagasaki on 5 February 1597 because of their faith. He is named in Catholic accounts as Anthony of Nagasaki and is reported to have been thirteen years old. From his cross he spoke words of hope to his family in the crowd. The group of three Japanese Jesuits, six Franciscan friars and seventeen Japanese laymen was beatified by Pope Urban VIII on 14 September 1627 and canonized by Pope Pius IX on 8 June 1862. They are remembered together on 6 February.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.catholicculture.org/culture/library/view.cfm?recnum=7872","https://www.newadvent.org/cathen/11755b.htm","https://www.loyolapress.com/catholic-resources/saints/saints-stories-for-all-ages/saint-paul-miki-and-companions/","https://www.causesanti.va/it/santi-e-beati/paolo-miki-pietro-battista-blasquez-e-compagni.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-antoine-deynan'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A group of Catholics, the 26 Martyrs of Japan, were%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Brynolf, a bishop of Skara in Sweden, studied for eighteen years at Paris and then became dean of Linköping. In 1278 he was made bishop of Skara, and the Catholic Encyclopedia counts him the best-known bishop of that see. He is credited with hymns and other writings, among them a life of St. Helen of Skövde. He died on 6 February 1317. In 1499 Pope Alexander VI allowed his relics to be translated, but the same source states that he was never formally canonized.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/16074b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-brynolfus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Brynolf Algotsson, a Swedish Catholic prelate and%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Francesco Spinelli, a diocesan priest, was born in Milan on 14 April 1853 and ordained in 1875. He began a community of young women devoted to Eucharistic adoration and founded the Institute of the Sisters Adorers of the Blessed Sacrament, serving as its superior. He died peacefully on 6 February 1913. Pope John Paul II declared him Blessed in 1992, and Pope Francis canonized him on 14 October 2018 in Saint Peter''s Square, on the same day as Paul VI, Óscar Romero and four others.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://press.vatican.va/content/salastampa/en/bollettino/pubblico/2018/10/14/181014b.html","https://www.vaticannews.va/en/pope/news/2018-10/pope-francis-canonization-mass-paul-vi-romero.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-francesco-spinelli'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Francesco Spinelli, an Italian Roman Catholic priest, was%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Francisco Blanco, a Franciscan priest, missionary and martyr in Japan, was one of the twenty-six Christians crucified at Nagasaki on 5 February 1597. After the wreck of the Spanish ship San Felipe, Hideyoshi, then ruler of Japan, ordered the missionaries imprisoned in December 1596, and Blanco was held with Peter Baptist and the other friars. The twenty-six were six Franciscan friars, three Japanese Jesuits and seventeen Japanese Franciscan tertiaries. Pope Urban VIII beatified them on 14 September 1627, and Pope Pius IX canonized them on 8 June 1862. They are remembered together on 6 February.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/11755b.htm","https://www.roman-catholic-saints.com/martyrs-of-japan.html","https://www.loyolapress.com/catholic-resources/saints/saints-stories-for-all-ages/saint-paul-miki-and-companions/","https://www.causesanti.va/it/santi-e-beati/paolo-miki-pietro-battista-blasquez-e-compagni.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-francisco-blanco'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Francisco Blanco, OFM, a Spanish Franciscan missionary and%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Gonsalo Garcia, a Franciscan lay brother and missionary, was born at Bassein, a Portuguese settlement north of Bombay. Raised by the Jesuits there, he went to Japan and worked as a catechist for about eight years. He later left the Jesuits, became a merchant, then joined the Franciscans as a lay brother and returned to Japan in 1593. He was crucified at Nagasaki on 5 February 1597 and was the first of the twenty-six led to his cross, which he knelt and kissed. Pope Urban VIII beatified the group on 14 September 1627, and Pope Pius IX canonized them on 8 June 1862. He is venerated as patron of Mumbai.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/02343a.htm","https://www.catholicculture.org/culture/library/view.cfm?recnum=7872","https://www.newadvent.org/cathen/11755b.htm","https://www.causesanti.va/it/santi-e-beati/paolo-miki-pietro-battista-blasquez-e-compagni.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-gonsalo-garcia'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Gonsalo Garcia, O.F.M., was a Franciscan lay brother who%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Hildegund of Meer, a countess who as a widow became a Premonstratensian nun and the first prioress of the convent of Meer near Neuss, was married to Lothair, count of Are and Meer. After his death in 1165 she joined the Premonstratensians and the convent of Meer was founded under her. Her son Herman became abbot of Cappenberg. She built a church of St. Lawrence at Meer to atone for her son Theodoric''s sacrilege during the sack of Rome. She died at Meer on 6 February 1183. The Acta Sanctorum calls her Blessed, but the New Catholic Encyclopedia states that her cult was never approved.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://encyclopedia.com/religion/encyclopedias-almanacs-transcripts-and-maps/hildegunde-meer-bl","https://actasanctorum.org/february/day-06/hildegunde.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-hildegund'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Hildegund was a Praemonstratensian abbess of noble birth,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'James Kisai, a Japanese Jesuit lay brother, catechist and martyr, served the Jesuits at Osaka as a temporal coadjutor. He was admitted to the Society of Jesus while in prison, shortly before his death, together with John Goto. He was crucified at Nagasaki on 5 February 1597 with Paul Miki and their twenty-four other companions. Pope Urban VIII beatified the group on 14 September 1627, and Pope Pius IX canonized them on 8 June 1862.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.roman-catholic-saints.com/martyrs-of-japan.html","https://www.ewtn.com/catholicism/saints/paul-miki--companions-725","https://www.newadvent.org/cathen/11755b.htm","https://www.causesanti.va/it/santi-e-beati/paolo-miki-pietro-battista-blasquez-e-compagni.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-james-kisai'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'James Kisai, SJ, a Japanese lay brother of the Jesuits and%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Mel, a bishop of Ardagh in Ireland and abbot of the monastery beside his church, is held by tradition to have been a nephew of St. Patrick, the son of Patrick''s sister Darerca. Following Colgan, the Catholic Encyclopedia says Patrick consecrated him bishop, and dates the church of Ardagh to 454. Tradition also says that St. Brigid professed her vows before him and that he gave her abbatial authority. The diocese gives his death as 488 and notes that no historical or archaeological evidence confirms the tradition. He is patron of the diocese of Ardagh and Clonmacnois.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/01699c.htm","https://ardaghdiocese.org/2977-2/","https://www.newadvent.org/cathen/02784b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-mel-of-ardagh'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A saint in 5th-century Ireland, Mél of Ardagh (written also%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'The Twenty-six Martyrs of Japan were religious and lay Christians put to death for the Catholic faith at Nagasaki on 5 February 1597. Among them was the Jesuit Paul Miki, a Japanese preacher of the Gospel, who forgave his executioners as he died; the Jesuits Giovanni Soan de Goto and Giacomo Kisai were crucified the same day. The 1916 Roman Martyrology records that the twenty-six were crucified, pierced with lances, and died praising God. Pope Pius IX canonized them in 1862. Their feast is kept on 6 February.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/roman_curia/pontifical_academies/cult-martyrum/martiri/002.html","https://roman-martyrology.brandt.id.au/martyrs/02-05.html","https://www.vatican.va/content/francesco/en/speeches/2019/november/documents/papa-francesco_20191124_omaggio-santimartiri-nagasaki.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-twenty-six-martyrs-of-japan'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A group of Catholics, the 26 Martyrs of Japan, were%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Vedast, a bishop of Arras, was a priest ordained by Saint Remigius of Reims, who sent him to instruct King Clovis before his baptism. According to the Catholic Encyclopedia, Remigius consecrated him the first bishop of Arras in 499 and about ten years later placed the diocese of Cambrai in his care. He built a small chapel in honour of Saint Peter, on the site where a Benedictine abbey bearing his name was begun in 667. He died at Arras in 540 and was buried in his cathedral. The 1916 Roman Martyrology names him on 6 February with Saint Amand, both bishops famed for miracles in life and after death.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/15248a.htm","https://roman-martyrology.brandt.id.au/martyrs/02-06.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-vedast'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Vedast, also called Vedastus, Saint Vaast or Saint Waast,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Alfredo Cremonesi, a priest, missionary and martyr of the Pontifical Institute for Foreign Missions (PIME), was born in 1902 at Ripalta Guerina in the diocese of Crema. He was ordained a priest on 12 October 1924 and left for Burma in October 1925. He served at Yedashé and then at Donoku, a village of the Karen people. On 7 February 1953 government soldiers, believing the villagers were helping rebels, killed him at Donoku. The Church recognised that he died out of hatred for the faith; Pope Francis approved his martyrdom on 19 March 2019, and he was beatified at Crema on 19 October 2019 under Pope Francis.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/alfredo-cremonesi.html","https://vaticannews.va/en/church/news/2019-10/cremonese-missionary-myanmar-martyr-beatification-pime.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-alfredo-cremonesi'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Alfredo Cremonesi, an Italian Roman Catholic priest,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Anna Maria Adorni, a wife, mother and later religious sister of Parma and the founder of the Ancelle dell''Immacolata, was born at Fivizzano in Tuscany on 19 June 1805. She married and had six children, most of whom died young; her husband died in 1844. As a widow she began teaching the faith to women imprisoned in Parma and helped released prisoners return to society, in a house later called the Istituto del Buon Pastore. She also cared for orphaned and neglected girls and founded her congregation. She died on 7 February 1893. She was beatified at Parma on 3 October 2010 under Pope Benedict XVI.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/anna-maria-adorni.html","https://www.avvenire.it/chiesa/pagine/anna-maria-adorni-langelo-degli-ultimi_201010020715165000000","https://www.vatican.va/content/benedict-xvi/en/angelus/2010/documents/hf_ben-xvi_ang_20101003_palermo.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-anna-maria-adorni'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Anna Maria Adorni Botti, born Anna Maria Adorni, was an%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Antonio da Stroncone, a Franciscan friar, was born about 1381 at Stroncone in Umbria into the Vici family; his parents belonged to the Third Order. At twelve he received the habit of the Friars Minor and later worked to spread Franciscan life in Tuscany and Corsica. After the age of thirty he went to Assisi and lived a solitary life at the Carceri hermitage. In old age he was moved to the convent of San Damiano, where he died on 7 or 8 February 1461. Pope Innocent XI beatified him on 28 June 1687, and his memorial is kept on 7 February.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://assisiofm.it/messale_serafico/beato-antonio-da-stroncone/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-antonio-da-stroncone'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Antonio da Stroncone, an Italian, was a friar who belonged%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Egidio Maria of Saint Joseph, a Franciscan friar of the Alcantarine reform, was born Francesco Antonio Pontillo at Taranto on 16 November 1729. A rope-maker and felt-maker, he supported his family after his father''s death, then entered the Alcantarines in February 1754. From 1759 he lived at San Pasquale a Chiaia in Naples, serving as cook, doorkeeper and alms collector, and became known as the Consoler of Naples for his help to the poor and sick. He died at Naples on 7 February 1812. Leo XIII beatified him on 5 February 1888, and Pope John Paul II canonized him on 2 June 1996.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_19960602_egidio-maria_it.html","https://www.causesanti.va/it/santi-e-beati/egidio-maria-di-san-giuseppe.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-egidio-maria-of-saint-joseph'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Born Francesco Pontillo, Egidio Maria of Saint Joseph was a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Eugénie Smet, in religion Marie de la Providence, founded the Auxiliatrices des âmes du Purgatoire, a congregation devoted to praying and working for the souls in purgatory. From a family of strong Christian tradition, she helped the poor at Loos, supported the Holy Childhood mission, and helped convicts at Toulon and sick soldiers at Lille. On 1 and 2 November 1853 she began to plan a prayer association and a religious congregation, and in 1856 the community settled at La Barouillère and later took the Rules of Saint Ignatius. The Curé of Ars approved the work. Her congregation sent sisters to China. Pope Pius XII beatified her in 1957.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/pius-xii/fr/speeches/1957/documents/hf_p-xii_spe_19570527_beatificazione-smet.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-eugenia-smet'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Founded in Paris, France, in 1856, the Society of Helpers%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Klara Ludwika Szczęsna, a nun and co-founder of the Servants of the Sacred Heart of Jesus, was born on 18 July 1863 at Cieszki in the diocese of Płock, Poland. After refusing an advantageous marriage and attending retreats given by Honorat Koźmiński, she joined the Servants of Jesus, a congregation then working in secret under foreign rule, when new religious institutes were forbidden, and moved to Warsaw in 1885. With Józef Sebastian Pelczar she helped found the Sacred Heart congregation. She died at Kraków on 7 February 1916. She was beatified at Kraków on 27 September 2015 under Pope Francis, and her memorial is 7 February.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/clara-szczesna.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-klara-ludwika-szczesna'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Klara Szczęsna, S.S.C.J., a Polish Catholic religious%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Petro Verhun, a Greek Catholic priest and martyr of Ukraine, was born on 18 November 1890 at Horodok in the Lviv region. Metropolitan Andrey Sheptytsky ordained him on 30 October 1927 at Saint George''s Cathedral in Lviv. He became pastor of the Greek Catholics in Berlin and later Apostolic Visitor for Ukrainian Catholics in Germany. Arrested in June 1945 and deported to Siberia, he died for the faith on 7 February 1957 in the village of Angarskiy in the Krasnoyarsk territory. He was beatified on 27 June 2001 during Pope John Paul II''s pastoral visit to Ukraine, with Mykola Čarneckyj and companions.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/dam/wss/news_services/liturgy/saints/ns_lit_doc_20010627_carneckyj_en.html","https://www.vatican.va/news_services/liturgy/saints/20010626_beatif_ucraina_en.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-petro-verhun'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Petro Verhun was a priest and martyr of the Ukrainian Greek%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Richard, an English pilgrim whom tradition calls a king of the West Saxons, set out for Rome with two of his sons and died at Lucca in Tuscany. He was buried in the church of Saint Frediano there, and his tomb drew many pilgrims in the Middle Ages. The Catholic Encyclopedia names him as father of the brothers Willibald, bishop of Eichstätt, and Winnibald; Walburga was their sister, and some of his relics were taken to Eichstätt. The 1916 Roman Martyrology marks his death at Lucca on 7 February.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/15644c.htm","https://roman-martyrology.brandt.id.au/martyrs/02-07.html","https://www.franciscanmedia.org/?p=7641"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-richard-the-pilgrim'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Richard the Pilgrim, an English nobleman, is a Christian%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Rosalie Rendu, a Daughter of Charity of St Vincent de Paul, was born on 9 September 1786 at Confort, near Gex in France. She entered the community in Paris on 25 May 1802 and was sent to the Mouffetard district, among the poorest in the city. From 1815 she was superior of the House of Charity on the Rue des Francs Bourgeois, where she opened a clinic, a pharmacy, a school and an orphanage. Her charity moved Frédéric Ozanam to serve the poor. She died on 7 February 1856. Pope John Paul II beatified her on 9 November 2003.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://ewtn.com/catholicism/library/biographies-of-new-blesseds-5252","https://www.vatican.va/content/john-paul-ii/en/homilies/2003/documents/hf_jp-ii_hom_20031109_beatifications.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-rosalie-rendu'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Rosalie Rendu, DC, was a French Catholic and a member of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Cointha, a martyr of Alexandria, suffered in the reign of the emperor Decius. The 1916 Roman Martyrology records that pagan persecutors seized her and brought her before their idols, demanding that she worship them. She refused with horror. They then bound her feet with chains and hauled her through the streets of the city, tearing her body savagely. The martyrology commemorates her on 8 February.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/02-08.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-cointha'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Cointha, who is also called Quinta or "Cynthia", was%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Elisabetta Martinez, called Elisa, was a nun and the founder of the Daughters of Saint Mary of Leuca. She was born at Galatina, near Lecce, on 25 March 1905. In 1928 she entered the Sisters of Our Lady of Charity of the Good Shepherd at Angers, but poor health obliged her to leave in 1932. On 20 March 1938 she began a pious union at Miggiano that became the Daughters of Saint Mary of Leuca, serving through catechesis, early education and care of unmarried mothers. She died in Rome on 8 February 1991. She was beatified on 25 June 2023 under Pope Francis.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/elisa-martinez.html","https://press.vatican.va/content/salastampa/en/bollettino/pubblico/2023/02/23/230223e.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-elisabetta-martinez'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Elisabetta "Elisa" Martinez DML, an Italian Catholic nun,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Jacoba of Settesoli, a Roman noblewoman and widow, was a lay friend and benefactor of Francis of Assisi. Born near Rome around 1190, she had two sons and administered her late husband''s estates. She welcomed Francis and his brothers and supported the friars'' first residence in Rome. She is known as "Brother Jacoba" from one of Thomas of Celano''s accounts. When he was dying she came to Assisi with a burial shroud and almond cookies and cared for him until his death. According to tradition she belonged to the Brothers and Sisters of Penance. She was buried near his tomb, and Franciscans honour her memory on 8 February.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.franciscantradition.org/blog/blessed-lady-jacoba-one-spirit-with-francis/","https://www.franciscanmedia.org/st-anthony-messenger/lady-jacoba-and-the-spirituality-of-presence/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-jacoba-of-settesoli'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Blessed Jacoba of Settesoli (Italian: Giacoma de Settesoli;%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Juventius was a bishop of Pavia in northern Italy, whom the 1916 Roman Martyrology praises for his zeal in preaching the Gospel. The Diocese of Pavia''s own list of its bishops, which begins with Saint Syrus as first bishop, includes him under the name Invenzio or Iuvenzio, marks him as a saint, and gives 397 as the end of his episcopate. The list shows him in office in 381; when his episcopate began is not known.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/02-08.html","https://www.diocesi.pavia.it/serie-dei-vescovi-di-pavia/","https://www.newadvent.org/cathen/11592b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-juventius-of-pavia'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Juventius, whose name is also spelled Eventius,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Ælfflæd, also called Elfleda, an abbess of Whitby in Northumbria, was born in 653 and died on 8 February 714. Her father, King Oswy, vowed to dedicate her to virginity if he defeated Penda of Mercia, and she was raised at Whitby, the double monastery of Saint Hilda. After Hilda''s death in 680 she ruled the house with her mother, Eanfled. She was a friend of Cuthbert, Wilfrid and John of Beverley. In 684, at her brother King Ecgfrith''s request, she met Cuthbert on Coquet Island to persuade him to accept the bishopric of Hexham. She was buried at Whitby.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.encyclopedia.com/religion/encyclopedias-almanacs-transcripts-and-maps/elfleda-st"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-lffl-d-of-whitby'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Ælfflæd (654–714) had King Oswiu of Northumbria and%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Mother Hope of Jesus (Madre Speranza di Gesù), a Spanish nun born María Josefa Alhama Valera, was the founder of the Handmaids and the Sons of Merciful Love. She was born at Santomera on 29 September 1893. The Handmaids began in Madrid on Christmas night 1930, and the Sons were founded in Rome on 15 August 1951. From 1951 she lived at Collevalenza, in Umbria, where the Sanctuary of Merciful Love was consecrated in 1965. She died there on 8 February 1983. She was declared Venerable on 23 April 2002 and beatified at Collevalenza on 31 May 2014 under Pope Francis.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/madre-speranza-di-gesu.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-mother-hope-of-jesus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Maria Josefa Alhama y Valera, whose religious name was%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Paulus, a bishop of Verdun in France, was earlier abbot of the Benedictine monastery of Tholey in the diocese of Trier. The Catholic Encyclopedia lists him as bishop of Verdun from 630 to 648. In 634 the deacon Adalgisus, the founder of Tholey, gave that abbey to the church of Verdun out of regard for Bishop Paul. The 1916 Roman Martyrology records him on 8 February as a bishop renowned for miracles at Verdun.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/15350c.htm","https://roman-martyrology.brandt.id.au/martyrs/02-08.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-paulus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Paulus of Verdun (576-648) served as bishop of Verdun, in%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Peter Igneus, a monk of Vallombrosa and later cardinal-bishop of Albano, is also called Peter Aldobrandini. In 1068 the Vallombrosan monks accused Peter Mezzobarbo, bishop of Florence, who was known as Peter of Pavia, of buying his see, and Abbot John Gualbert chose Peter to undergo a trial by fire. He passed through unharmed, which earned him the name Igneus, and the bishop then confessed. Peter became an abbot and in 1074 was made cardinal-bishop of Albano. Under Gregory VII he went in 1079 as papal legate to Germany and in 1084 was sent with another envoy to France. He died in 1089.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/11768c.htm","https://roman-martyrology.brandt.id.au/martyrs/02-08.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-peter-igneus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Pietro Igneo was an Italian Roman Catholic Benedictine monk%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Alto, an eighth-century hermit and missionary in Bavaria, is honoured at Altomünster in the diocese of Freising, the monastery that grew up at his grave and that tradition says he founded. His origin is uncertain: the Catholic Encyclopedia holds his name to be Irish, while the eleventh-century Life by Otloh calls him Scottish. He lived as a hermit near Dachau in the middle of the eighth century, cleared forest land, and received land from King Pepin for the monastery. He died around 760, and his grave is at Altomünster. A tenth-century Freising missal records his feast, which is 9 February.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/01367b.htm","https://www2.erzbistum-muenchen.de/glaube/heilige-selige/heiliger-alto/69290"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-alto-of-altomunster'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Alto, O.S.B., a Benedictine abbot, was active in the Duchy%';

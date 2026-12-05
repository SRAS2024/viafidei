-- @idempotent-recoverable
--
-- 41 saints' biographies in the editors' own words, from the Church's own pages.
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
        'biography', 'Dominic of Silos, a Spanish monk and abbot, was born in Navarre, where as a boy he tended his father''s sheep. He entered the monastery of San Millán de la Cogolla and became its prior. After a quarrel with the king of Navarre over the monastery''s property he was driven out, and he went with some brothers to Castile. There the king of Castile made him abbot of Saint Sebastian''s at Silos, which he found in a poor state. He restored it in spirit and in buildings, and Silos became a centre of worship and learning that kept the Mozarabic liturgy alive. He died on 20 December 1073. The 1916 Roman Martyrology keeps his memory on that day.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.ewtn.com/catholicism/saints/dominic-of-silos-542","https://roman-martyrology.brandt.id.au/martyrs/12-20.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-dominic-of-silos'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A Spanish monk, Dominic of Silos served as abbot of the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Philogonius, a bishop of Antioch, had practised as a lawyer before the church there chose him as its shepherd. According to Theodoret he succeeded Vitalis, completed the rebuilding of the Church of Antioch after the persecutions, and had already shown zeal for religion under the emperor Licinius. Alexander of Alexandria wrote to him about the teaching of Arius, and Arius himself named him as an opponent. He was dead by the time of the Council of Nicaea, when Eustathius followed him. The 1916 Roman Martyrology keeps his memory on 20 December, and John Chrysostom preached a panegyric in his honour.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/12-20.html","https://www.newadvent.org/fathers/27021.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-philogonius-of-antioch'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Philogonius, a lawyer, became an early Bishop of Antioch%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Vincenzo Romano, a parish priest of Torre del Greco near Naples, was born there on 3 June 1751. He was ordained a priest on 10 June 1775 and in December 1799 took charge of the parish of Santa Croce, which he served for more than thirty years. He rebuilt its life and church after the eruption of Vesuvius in 1794, and he formed young people, guiding several toward the priesthood. He died of pneumonia on 20 December 1831. Pope Paul VI beatified him on 17 November 1963, and Pope Francis canonized him in Saint Peter''s Square on 14 October 2018.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/vincenzo-romano.html","https://www.vatican.va/content/francesco/en/homilies/2018/documents/papa-francesco_20181014_omelia-canonizzazione.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-vicenc-romano'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Vincenzo Romano, born Vincenzo Domenico Romano in Torre del%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Peter Canisius, a Doctor of the Church, was a Jesuit priest and teacher of the faith. He was born at Nijmegen on 8 May 1521 and entered the Society of Jesus at Mainz in 1543 after making the Spiritual Exercises under Peter Faber. He was ordained in 1546, opened the first German Jesuit house at Cologne, and became the first provincial of the Jesuits in Upper Germany. He worked to strengthen Catholics against Protestant influence, above all in Bavaria and Austria, and attended the Council of Trent as a papal theologian. His three catechisms were printed in hundreds of editions. He died at Fribourg on 21 November 1597.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/11756c.htm","https://gcatholic.org/saints/data/martyrology2004-12c.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-peter-canisius'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Peter Canisius, a Dutch Jesuit priest, was noted for his%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Peter Friedhofen, a religious brother and founder, came from the Rhineland and was orphaned young. He worked as a chimney sweep before giving himself to God and to the care of the sick. In 1850 he founded the Congregation of the Brothers of Mercy of Mary Help of Christians, to serve God through the poor, the sick and the elderly. The Roman Martyrology remembers him at Koblenz and says he bore mockery and harassment with gentleness. Pope John Paul II beatified him on 23 June 1985 in Saint Peter''s Basilica; his memorial is 21 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/john-paul-ii/it/homilies/1985/documents/hf_jp-ii_hom_19850623_menni-friedhofen.html","https://gcatholic.org/saints/data/martyrology2004-12c.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-peter-friedhofen'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Peter Friedhofen, a German Roman Catholic professed%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Chrysogonus, an early Christian martyr, was held in chains for a long time because he steadfastly confessed Christ. By order of the emperor Diocletian he was then sent to Aquileia, where he was beheaded and his body thrown into the sea.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/11-24.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-chrysogonus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Chrysogonus died as an early Christian martyr. Holy%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'William Pike, a layman and martyr, was a joiner or carpenter from Dorset who lived at West Parley. He was questioned about the pope''s authority and declared his support for the Roman See. He was condemned to a traitor''s death at Dorchester in December 1591, and when he was urged to give way for the sake of his life and his family he refused. The Catholic Encyclopedia lists his name in the Menology under 22 December. Pope John Paul II beatified him in Rome on 22 November 1987, among eighty-five martyrs of England, Scotland and Wales, with one from Ireland.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/12083a.htm","https://www.vatican.va/roman_curia/pontifical_academies/cult-martyrum/martiri/001.html","https://www.vatican.va/content/john-paul-ii/en/homilies/1987/documents/hf_jp-ii_hom_19871122_martiri-inglesi.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-william-pike'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'William Pike, an English Roman Catholic martyr beatified in%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Dagobert II, a king of the Franks in Austrasia, spent his exile in Ireland, where he was educated at Slane in Meath. He was brought back and made king in Austrasia, and he was restored after the death of Childeric II. He was a friend of Arbogast, bishop of Strasbourg. In 679, according to the Catholic Encyclopedia, his servant Grimoald killed him; the diocese of Saint-Dié honours him in a special way, as a martyr.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/13344b.htm","https://www.newadvent.org/cathen/01686a.htm","https://www.newadvent.org/cathen/01752b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-dagobert-ii'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Dagobert II, a Merovingian king of the Franks, ruled%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Hartmann, a bishop of Brixen in South Tyrol, first lived as a canon regular and then led that church with wisdom and faithfulness. In 1142 he founded the abbey of Neustift near Brixen for Augustinian canons, with land given by a local couple and the parish of Natz given by himself, and in 1160 the abbey also acquired the parish of Kiens. He also advised the emperor Frederick I and served as his confessor. The Roman Martyrology lists him as Blessed on 23 December, and the canons of Neustift still call him the Blessed Bishop Hartmann.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.kloster-neustift.it/en/abbey-order/history/","https://gcatholic.org/saints/data/martyrology2004-12c.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-hartmann-von-brixen'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Blessed Hartmann of Brixen, a German prelate in the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Ivo of Chartres, a bishop and canon lawyer, was born about 1040 into a noble family near Beauvais. He studied in Paris and at the abbey of Bec, where he heard Lanfranc beside Anselm of Canterbury. Around 1080 he became prior of the canons of Saint-Quentin at Beauvais, and in 1090 he was named bishop of Chartres after his predecessor was deposed for simony. He refused to accept King Philip I''s plan to put away his wife and marry Bertrade of Anjou, and was imprisoned for it. His collections of canon law, the Decretum and the Panormia, were widely used. He died in 1116; the Roman Martyrology keeps his memory on 23 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/08257a.htm","https://gcatholic.org/saints/data/martyrology2004-12c.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-ivo-of-chartres'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A French canon regular and abbot, Ivo of Chartres,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'John Cantius, a priest and professor of Sacred Scripture, was born at Kenty, near Oświęcim, in the Diocese of Kraków. After his studies at the Academy of Kraków he was ordained, taught theology, and briefly served as parish priest at Olkusz before returning to the Academy as professor of Scripture until his death. He gave his money and clothing to the poor and lived very austerely. He made one pilgrimage to Jerusalem and four to Rome on foot. He died at Kraków in 1473 and was buried beneath the church of Saint Anne. Pope Clement XIII canonized him in 1767.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/08451b.htm","https://roman-martyrology.brandt.id.au/martyrs/12-24.html","https://www.causesanti.va/it/santi-e-beati/giovanni-da-kety.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-john-cantius'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'John Cantius (Latin: Joannes Cantius; Polish: Jan z Kęt or%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Nicolás Factor, a Franciscan priest, was born in Valencia in 1520 and took the Franciscan habit in 1537. Ordained in 1544, he served as guardian of several convents, founded the one at Bocairent, was several times novice master, and was a provincial definitor. He preached, cared especially for the sick, plague victims and lepers, and also painted and wrote. Saint Luis Bertrán was among his friends. He died on 23 December 1583 at the convent of Santa María de Jesús in Valencia. Pope Pius VI beatified him on 18 August 1786.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.archivalencia.org/franciscanos-festividad-beato-valenciano-nicolas-factor/","https://www.newadvent.org/cathen/15251b.htm","https://www.newadvent.org/cathen/06281a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-nicolas-factor'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Nicolás Factor was a Spanish Roman Catholic priest, a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Thorlak Thorhallsson, a bishop of Skálholt in Iceland and earlier an abbot, was born in 1133 at Fljótshlíð. Ordained deacon at fifteen and priest at eighteen, he studied in England and France, became a canon regular of Saint Augustine, and returned to Iceland in 1161. When a farmer gave him land he established a monastery of canons regular and ruled it as abbot. Made bishop of Skálholt in 1178, he worked to reform clerical life against strong opposition. He died on 23 December 1193. The Assembly of Iceland recognised him as a saint five years after his death, and Pope John Paul II named him patron saint of Iceland.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://ewtn.com/catholicism/library/st-thorlak-5905","https://www.vatican.va/content/benedict-xvi/en/speeches/2008/december/documents/hf_ben-xvi_spe_20081218_iceland.html","https://www.vatican.va/content/john-paul-ii/en/homilies/1989/documents/hf_jp-ii_hom_19890604_reykjavik.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-thorlak'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Iceland''s patron saint is Thorlak Thorhallsson, who served%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Adela, also called Adula, an abbess of Pfalzel near Trier, was a widow and the grandmother of Saint Gregory of Utrecht, whose father Alberic was her son. The Diocese of Trier names her among its saints and counts her as a daughter of Irmina of Oeren and as the founder of the women''s convent at Pfalzel, which she endowed with family property. The Catholic Encyclopedia warns that the similarity of names and a forged will have often led people to confuse her with Adela, daughter of King Dagobert II; that identification is mistaken.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/07021a.htm","https://www.bistum-trier.de/kultur-musik/geschichte/Bistums-Heilige-und-Persoenlichkeiten/...-sortiert-nach-kalender/index.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-adela'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Adela of Pfalzel, at times named Adula or Adolana, was a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Bartolomeo Maria Dal Monte, a diocesan priest of Bologna and missionary preacher, devoted his life to popular missions and retreats in the Italian towns and villages of the eighteenth century, where faith had weakened. He preached in more than sixty dioceses, encouraged by Saint Leonard of Port Maurice. He founded the Pious Society for the Missions to train diocesan priests for this work in union with their bishops, and wrote spiritual texts for his helpers. Mass, Eucharistic adoration, confession and devotion to Mary as Mother of Mercy shaped his life. Pope John Paul II beatified him at Bologna on 27 September 1997.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/john-paul-ii/en/homilies/1997/documents/hf_jp-ii_hom_19970927_bologna.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-bartolomeo-maria-dal-monte'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Bartolomeo Maria Dal Monte was an Italian Roman Catholic%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Gregory, a priest and martyr of Spoleto, suffered under the emperors Diocletian and Maximian, according to the 1916 Roman Martyrology. He was first beaten with heavy cudgels, then stretched on a gridiron and imprisoned. Afterwards his knees were struck with iron combs used for carding wool and his sides were burned with torches, and finally he was beheaded. The Martyrology commemorates him on 24 December, and the Catholic Encyclopedia lists Gregory the priest among the martyrs recorded at Spoleto.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/12-24.html","https://www.newadvent.org/cathen/14232b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-gregory-of-spoleto'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Gregory of Spoleto, a priest of the Italian city of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Eugenia, a virgin and martyr of Rome, is commemorated in the 1916 Roman Martyrology on 25 December, at the cemetery of Apronian. The Catholic Encyclopedia places that cemetery on the Via Latina together with a church of Saint Eugenia, which pilgrim itineraries record. According to the Martyrology she lived in the time of the emperor Gallienus, worked many miracles, and brought troops of consecrated virgins to Christ. After long struggles before Nicetius, prefect of the city, she was put to the sword.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/12-25.html","https://www.newadvent.org/cathen/03510a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-eugenia-of-rome'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Eugenia is remembered as a martyr of the early Church in%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Dionysius, a pope and bishop of Rome, was a presbyter of the Roman Church under Pope Stephen and was raised to the see on 22 July 259, after persecution had left it vacant for almost a year. Soon afterwards Emperor Gallienus issued an edict of toleration, and Dionysius restored the Church''s administration and recovered its property. Around 260 he called a Roman synod over the teaching of Bishop Dionysius of Alexandria, and it rejected the error of Sabellius. He sent consolation and a large sum to Cappadocia to ransom Christians seized by the Goths. His pontificate ended on 26 December 268, and he was buried in the catacomb of Callistus.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/05009b.htm","https://www.vatican.va/content/vatican/en/holy-father/dionisio.html","https://roman-martyrology.brandt.id.au/martyrs/12-26.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-dionysius'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Pope Dionysius was Rome''s bishop from 22 July 259 until 26%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Secondo Pollo, a priest of the Archdiocese of Vercelli, taught as a lecturer and spiritual director in the diocesan seminaries, studied and preached Scripture, was known for generously offering God''s forgiveness in confession, and served as chaplain to young people of Catholic Action. When war came he followed those young men into the conflict as chaplain with the Alpini. He died in the course of his charitable service on Saint Stephen''s Day, 26 December. Pope John Paul II beatified him at Vercelli on 23 May 1998 and held him up as a model for military chaplains and a call to peace.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/john-paul-ii/en/homilies/1998/documents/hf_jp-ii_hom_19980523_vercelli.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-secondo-pollo'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Secondo Pollo, an Italian Roman Catholic priest, served as%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Vicenta María López y Vicuña, a religious sister and foundress born in Navarre, Spain, on 24 March 1847, grew up in a devout family. Feeling a call to the religious life, she chose it over a comfortable life in the world. On Trinity Sunday in 1876 she received the habit with two companions, beginning the Religious of Mary Immaculate. The congregation seeks the holiness of its members and offers welcome, care and formation to young women who work away from their own homes. She died in Madrid in 1890. Pope Pius XII beatified her on 19 February 1950, and Pope Paul VI canonized her in St. Peter''s Square on 25 May 1975.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/vicenta-maria-lopez-y-vicuna.html","https://www.vatican.va/content/paul-vi/es/homilies/1975/documents/hf_p-vi_hom_19750525.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-vincentia-maria-lopez-y-vicuna'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A Spanish professed religious, Vicenta María López y Vicuña%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Zosimus, a pope and bishop of Rome, led the Church from 417 to 418. The Catholic Encyclopedia reports that the Liber Pontificalis calls him a Greek, and that he was consecrated on 18 March 417 after the death of Innocent I. He gave Patroclus, bishop of Arles, wide authority over the churches of Gaul. In the Pelagian controversy he first accepted statements of faith from Pelagius and Coelestius, but after pressure from the African bishops and action by Emperor Honorius he condemned the teaching in his circular letter, the Tractoria. He also quarrelled with the Africans over appeals to Rome. He died on 27 December 418 and was buried at San Lorenzo in Agro Verano. The 1916 Roman Martyrology names him as pope and confessor on 26 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/15764c.htm","https://roman-martyrology.brandt.id.au/martyrs/12-26.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-zosimus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Pope Zosimus, bishop of Rome, held office from 18 March 417%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Fabiola, a Roman noblewoman of the patrician Fabian family and a generous benefactor of the poor and sick, died in 399 or 400. Her first husband''s dissolute life led her to divorce him, and she remarried while he lived, against the Church''s rule. After her second husband died she did public penance at the Lateran basilica on the day before Easter, and the pope restored her to communion. She then founded a hospital in Rome, nursing the sick herself. She later went to Bethlehem, where she studied Scripture under Saint Jerome, and after returning to Rome she set up a hospice for pilgrims at Porto with Pammachius. Jerome wrote a eulogy of her. The Catholic Encyclopedia gives 27 December as the day of her death.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/05743a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-fabiola'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Fabiola, a physician, was a Roman matron of rank belonging%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Francesco Spoto, a priest, superior general and martyr of the Missionary Servants of the Poor, was born on 8 July 1924 in Raffadali, Sicily. He entered the congregation''s seminary in Palermo in 1936, made his first profession on 1 November 1940, and was ordained priest on 22 July 1951. Elected superior general in 1959, he resigned in September 1964 so that he could stay with his brothers in the Congo. During the civil conflict there he was attacked and died on 27 December 1964, after receiving the anointing of the sick. He was buried near the hut where he had hidden. He was beatified at Palermo on 21 April 2007 under Pope Benedict XVI.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/francisco-spoto.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-francesco-spoto'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Francesco Spoto, an Italian Catholic priest, worked in the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'John, the apostle and evangelist, was the son of Zebedee and brother of James. Jesus called the two brothers as they mended their nets in a boat with their father, and they left their nets and their father to follow him (Matthew 4:21-22). Jesus named them Boanerges (Mark 3:17). John stood with Peter and James at the Transfiguration and in Gethsemane, and in Jerusalem Paul counted him among the pillars of the Church. Tradition identifies him as the disciple whom Jesus loved. The 1916 Roman Martyrology keeps his feast on 27 December at Ephesus, credits him with the fourth Gospel and the Apocalypse, and says he lived until the time of Trajan and died in old age.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/benedict-xvi/en/audiences/2006/documents/hf_ben-xvi_aud_20060705.html","https://www.drbo.org/chapter/47004.htm","https://www.drbo.org/chapter/48003.htm","https://roman-martyrology.brandt.id.au/martyrs/12-27.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-john-the-apostle'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'According to the New Testament, John the Apostle was among%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Caterina Volpicelli, a religious and founder of the Servants of the Sacred Heart, was born in Naples on 21 January 1839 and educated at the Royal College of San Marcelino. In 1854 she met Saint Ludovico of Casoria, who led her to the Franciscan Secular Order and to devotion to the Sacred Heart. She became a leader in the Apostolate of Prayer and began her institute on 1 July 1874. She opened an orphanage, her sisters nursed cholera victims at Ponticelli in 1884, and she took a leading part in the 1891 Eucharistic Congress at Naples. She died in Naples on 28 December 1894. She was beatified by Pope John Paul II on 29 April 2001 and canonized by Pope Benedict XVI on 26 April 2009.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/dam/wss/news_services/liturgy/saints/2009/ns_lit_doc_20090426_volpicelli_sp.html","https://www.vatican.va/content/benedict-xvi/en/homilies/2009/documents/hf_ben-xvi_hom_20090426_canonizzazioni.html","https://www.causesanti.va/it/santi-e-beati/ludovico-da-casoria.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-caterina-volpicelli'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'An Italian religious sister, Caterina Volpicelli, ASCV, is%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Hryhoriy Khomyshyn, a bishop and martyr of the Ukrainian Greek Catholic Church, was born on 25 March 1867 at Hadynkivtsi in the Ternopil region. Ordained priest on 18 November 1893, he studied in Vienna and in 1902 became rector of the seminary in Lviv. He was consecrated bishop of Stanislaviv, now Ivano-Frankivsk, in Lviv on 6 May 1904. Soviet authorities arrested him in 1939 and again in April 1945, and took him to Kyiv. He died on 28 December 1945 in Lukianivska prison, after harsh treatment during interrogations. Pope John Paul II beatified him on 27 June 2001, during his pastoral visit to Ukraine, in the group of martyrs headed by Mykola Charnetsky.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/saints/20010626_beatif_ucraina_en.html","https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_20010627_carneckyj_pl.html","https://synod.ugcc.ua/data/vladyka-grygoriy-homyshyn-19207/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-hryhoriy-khomyshyn'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Hryhoriy Khomyshyn was a bishop of the Ukrainian Greek%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Aileran, an Irish scholar and teacher known as the Wise, was one of the most distinguished professors at the monastic school of Clonard in the seventh century. Drawn there by the fame of Saint Finnian and his disciples, he became its rector about the year 650. He was almost without rival in his day as a master of Latin and Greek, and knew the writings of Origen, Philo, Jerome and Augustine. Works ascribed to him include a litany in Latin and Irish and a Life of Saint Patrick. His best-known work is a commentary on the genealogy of Christ in the Gospel of Matthew. He died of the Yellow Plague, and the Annals of Ulster record his death on 29 December 664, his feast day.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/01234c.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-aileran'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'An Irish scholar and saint, Ailerán (also called Ailerán%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Gerardo Cagnoli, a Franciscan lay brother and hermit, was born in Valenza, near Alessandria, probably in 1267. After his mother''s death he lived as a penitent, made pilgrimages to Rome and Naples, and settled in Sicily. In 1307 he joined the Friars Minor at Randazzo, and was later moved to the Franciscan convent of San Francesco in Palermo, where he served as porter for about thirty-five years in poverty and penance. He was known for miracles and prophecy. He died in that convent on 29 December 1342. In 1908 Pope Pius X confirmed his title of blessed, and his feast was set for 29 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://turismo.chiesadipalermo.it/itinerario-religioso-la-famiglia-francescana-in-arcidiocesi-di-palermo-approfondimenti-storici/","https://www.treccani.it/enciclopedia/cagnoli-gerardo-beato_(Dizionario-Biografico)/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-gerardo-cagnoli'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Gerardo Cagnoli was an Italian Roman Catholic and a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Trophimus, the first bishop of Arles in Gaul, is commemorated on 29 December. The 1916 Roman Martyrology identifies him with the Trophimus whom Paul mentions in a letter to Timothy, and says Paul consecrated him bishop and sent him to preach at Arles. It adds that Pope Zosimus called him the source from which all of Gaul received the faith. The Catholic Encyclopedia notes that Gregory of Tours dates his episcopate to about 250, a date it considers much too late. In 450 the bishops of the province of Arles wrote to Pope Leo that Peter had sent him. His cathedral was placed under his patronage in 1152, and his relics were later moved from the Alyscamps to the cathedral.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/12-29.html","https://www.newadvent.org/cathen/01237e.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-trophimus-of-arles'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Catholic Tradition holds that Trophimus of Arles served as%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'William Howard, Viscount Stafford, an English nobleman and martyr, was born on 30 November 1614, a fifth son of Thomas Howard, Earl of Arundel, and grandson of Saint Philip Howard. In 1637 he married Mary, sister of the last Baron Stafford. During the panic of the Popish Plot, stirred up by Titus Oates, he was named first among the Catholic peers accused. He was committed to the Tower on 25 October 1678, tried before the House of Lords and found guilty by 55 votes to 31. He was beheaded on Tower Hill on 29 December 1680, and the Church honours him as a martyr.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/07504a.htm","https://www.newadvent.org/cathen/11173c.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-william-howard-1st-viscount-stafford'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'The youngest son of Alethea Talbot and her husband Thomas%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Egwin, a bishop of Worcester and abbot, came from the royal line of Mercia and had withdrawn to a life of religious seclusion before the clergy and people pressed the bishopric on him around 692. He was strict in discipline and eager to evangelize pagans, which stirred complaints against him, and he travelled to Rome to answer them. A tradition says a shepherd named Eoves saw a vision of the Virgin Mary; Egwin received land from the king and built Evesham Abbey in her honour. He went to Rome again, most probably in 709, and the abbey received papal privileges. His death is placed in 717 or 720.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/05329a.htm","https://www.newadvent.org/cathen/05648a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-egwin-of-evesham'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Egwin of Evesham, a Benedictine monk, afterwards became%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Felix I, a pope and bishop of Rome, took up the leadership of the Roman Church early in 269, after Pope Dionysius. He governed until 274. Later tradition, including the Liber Pontificalis, calls him a martyr, but the Catholic Encyclopedia judges that claim unsupported by early evidence and probably the result of confusion with another person of the same name. A fourth-century Roman calendar places his burial in the catacomb of Saint Callistus, which the encyclopedia treats as more reliable than the later account naming the Via Aurelia.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/06029b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-felix-i'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Felix I, bishop of Rome as pope from 5 January 269 until he%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Giovanni Maria Boccardo, a priest of the Turin region and founder of the Poor Daughters of Saint Cajetan, became parish priest of Pancalieri in 1882 and was known as a tireless servant of his parishioners and of the poorest. He began that congregation of women to care for the elderly and the suffering and to educate the young, and he gave it the spirit of Saint Cajetan of Thiene. He lived from 1848 to 1913. Pope John Paul II beatified him in Turin on 24 May 1998, during his pastoral visit to Vercelli and Turin.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/john-paul-ii/en/homilies/1998/documents/hf_jp-ii_hom_19980524.html","http://www.causesanti.va/it/celebrazioni/beatificazioni/1998/05/24.html","https://www.causesanti.va/it/venerabili/gaetana-del-santissimo-sacramento-al-secolo-maria-carlotta-fonta.html","https://www.causesanti.va/it/santi-e-beati/giovanni-maria-boccardo.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-giovanni-maria-boccardo'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'As founder, Giovanni Maria Boccardo, an Italian Roman%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Liberius was a bishop of Ravenna. The 1916 Roman Martyrology records him simply as a bishop at Ravenna, on 30 December. He should not be confused with Pope Liberius of Rome.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/12-30.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-liberius-of-ravenna'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Liberius I served as Bishop of Ravenna. He is considered%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Margherita Colonna, a Poor Clare nun, was born in Rome and lost her parents while still a girl; two brothers raised her, and the younger became a cardinal in 1278. She refused a proposal of marriage from a leading Roman magistrate and withdrew to a retreat near Palestrina to pray and do penance, giving generously to the poor. Through her brother, a community of Urbanist Poor Clares was canonically established at Palestrina, and she most probably became its superior. She bore a painful ulcer patiently for her last seven years and died on 30 December 1280. The present Roman Martyrology commemorates her as Blessed on that day, near Palestrina.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/09652c.htm","https://www.encyclopedia.com/religion/encyclopedias-almanacs-transcripts-and-maps/margaret-colonna-bl","https://gcatholic.org/saints/data/martyrology2004-12c.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-margherita-colonna'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Margherita Colonna belonged to the Colonna family, which%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Roger, a bishop of Canne in Apulia, died on 30 December 1129 and was buried in the small cathedral of Canne. About 150 years later, in 1276, the people of Canne, who had moved to nearby Barletta, brought his relics with them. He is honoured as a principal patron of Barletta and of the Archdiocese of Trani-Barletta-Bisceglie, which describes him as a good and tireless shepherd.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.arcidiocesitrani.it/larcivescovo-mons-leonardo-dascenzo-indice-lanno-rogeriano-in-occasione-del-ix-centenario-della-morte-di-san-ruggero-2028-30-dicembre/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-roger-of-cannae'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Roger of Cannae was an Italian bishop who lived from%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Alain de Solminihac, a bishop of Cahors and former abbot, came from an old family of the Périgord. At twenty he entered the abbey of Chancelade, of the Canons Regular of Saint Augustine, and in 1623 received the abbatial blessing and began restoring the abbey in body and spirit. Pope Urban VIII named him bishop of Cahors in 1636. Over about twenty-two years he held a diocesan synod, visited his eight hundred parishes, opened a seminary entrusted to the Vincentians, and promoted parish missions and charity for the old, orphans and the sick. He lived from 1593 to 1659. Pope John Paul II beatified him on 4 October 1981.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/john-paul-ii/es/homilies/1981/documents/hf_jp-ii_hom_19811004_nuovi-beati.html","https://www.causesanti.va/it/santi-e-beati/alain-de-solminihac.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-alain-de-solminihac'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A French Roman Catholic religious reformer, Alain de%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Columba, a virgin and martyr of Sens, is said to have died toward the end of the third century, probably under the emperor Aurelian. The 1916 Roman Martyrology records that she survived fire and was then beheaded in the persecution, and tradition places her death beside a fountain near Sens. Her body lay unburied until Aubertus, a man whose sight had been restored after he prayed to her, laid it in the earth. A chapel was later built over her relics, and an abbey grew beside it and became a place of pilgrimage in her honour. Her feast is on 31 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/04135b.htm","https://roman-martyrology.brandt.id.au/martyrs/12-31.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-columba-of-sens'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Columba of Sens was a nun and virgin, born to a noble pagan%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Melania the Younger, a Roman noblewoman who became a nun, was born in Rome about 383 into the Valerian family and was granddaughter of Melania the Elder. She married her kinsman Pinianus while very young; after their two children died she turned to an ascetic life and gave away much of her wealth. They left Rome in 408, lived in Sicily and Africa, where she knew Augustine, and reached Palestine in 417. In Jerusalem she took up religious life among consecrated women, while her husband joined the monks, and she built monastic houses on the Mount of Olives. She died in Jerusalem on 31 December 439. Pope Pius X granted her an office in 1908.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/10154a.htm","https://roman-martyrology.brandt.id.au/martyrs/12-31.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-melania-the-younger'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A saint of the Christian faith, Melania the Younger was a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Savinian and Potentian, bishops and martyrs, are honoured as the first bishops of the church of Sens in Gaul. The 1916 Roman Martyrology says the Roman pontiff sent them to preach there, and that their confession of faith and martyrdom honour the metropolitan church of Sens. Wandelbert of Prüm named them in 848 as the first patrons of Sens, and Usuard''s martyrology, around 875, calls them martyrs. Later legends add companions and an apostolate at Orléans, Chartres and Troyes, but the Catholic Encyclopedia notes that Gregory of Tours is silent about them. Their feast is on 31 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/13716a.htm","https://roman-martyrology.brandt.id.au/martyrs/12-31.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-savinian-and-potentian'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saints Savinian and Potentian are martyrs honored as%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Sylvester I, a pope and bishop of Rome, led the Roman Church for about twenty-one years, from 314 to his death on 31 December 335, in the reign of the emperor Constantine. He sent legates to the Council of Nicaea in 325 and took part in the dealings over Arianism. He supported the building of Constantine''s Roman churches, among them the Lateran basilica and Saint Peter''s. The 1916 Roman Martyrology says he baptized Constantine, but the Catholic Encyclopedia regards the stories of his dealings with the emperor as legend. He was buried in a church he built over a cemetery on the Via Salaria. His feast is on 31 December.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/14370a.htm","https://roman-martyrology.brandt.id.au/martyrs/12-31.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-sylvester-i'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Pope Sylvester I was bishop of Rome. His tenure began on 31%';

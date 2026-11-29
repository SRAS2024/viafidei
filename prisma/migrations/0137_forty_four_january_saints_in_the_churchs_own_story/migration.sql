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
        'biography', 'Maximus, a bishop of Pavia in northern Italy, is remembered by the Church as a confessor of the faith. The Catholic Encyclopedia names him among the early bishops of that city, placing him in the closing years of the fifth century, after Saint Crispinus and Saint Epiphanius and before Ennodius. The Roman Martyrology lists him on 8 January as bishop and confessor, and his cult is ancient. The surviving sources give no further details of his life.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/11592b.htm","https://roman-martyrology.brandt.id.au/martyrs/01-08.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-maximus-of-pavia'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Maximus served as Bishop of Pavia. He took part in the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Patiens, a bishop of Metz in the Roman province of Belgic Gaul, is honoured as a saint. The Roman Martyrology names him on 8 January as bishop. His cult is ancient. The sources consulted give no dates, family background or deeds for him.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/01-08.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-patiens'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Patiens, the fourth Bishop of Metz, was afterwards named%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Severinus, a monk and missionary, is remembered as the apostle of Noricum, the Danube region of present-day Austria. The Roman Martyrology says he came there after the death of Attila, defended unarmed peoples, calmed fierce men, converted unbelievers, founded monasteries and taught the uneducated the faith. The Catholic Encyclopedia says he settled near Vienna, built a monastery for himself and his companions, and died in 482. Six years later the Romans left the region and took his body to Italy, where it was laid to rest near Naples. His memory is kept on 8 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/02121b.htm","https://roman-martyrology.brandt.id.au/martyrs/01-08.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-severinus-of-noricum'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Severinus of Noricum is known as the "Apostle to%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Titus Zeman, a Salesian priest of Slovakia, was born on 4 January 1915 at Vajnory, near Bratislava, and was ordained in 1940. Under the communist regime he helped seminarians and priests cross the border to Turin so they could pursue their vocations. He was arrested in April 1951 after a failed crossing, tortured and tried in February 1952. The death sentence sought against him was changed to twenty-five years of hard labour, including work with uranium ore. He died on 8 January 1969, soon after an amnesty. He was beatified in Bratislava on 30 September 2017 under Pope Francis.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/titus-zeman.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-titus-zeman'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Titus Zeman was a Slovak Roman Catholic priest who%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Adrian, an abbot of Saint Peter''s monastery in Canterbury, was born in Africa. While still young he became abbot of Nerida, a monastery near Naples. Pope Vitalian wished to make him archbishop of Canterbury, but Adrian declined and proposed Theodore instead, then travelled with Theodore to England. There he served as abbot of Saint Peter''s, now Saint Augustine''s, and helped direct the school at Canterbury, teaching many disciples. He died in 710, after about thirty-nine years in England, and was buried at Canterbury. His feast is 9 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/01160a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-adrian-of-canterbury'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Adrian, whose name is also spelled Hadrian, worked as a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Anastasius is a saint and martyr of Antioch, named in the Roman Martyrology on 9 January. According to that text, Julian of Antioch had raised him from the dead. He later suffered martyrdom with Julian, during the persecution under the emperors Diocletian and Maximian, in the same group as the priest Anthony, the boy Celsus, his mother Marcionilla and seven brothers. The Church has honoured these martyrs from ancient times, and the Martyrology remembers them together. The sources consulted give no further details about his own life or the manner of his death.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/01-09.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-anastasius-of-antioch'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Anastasius of Antioch was a Christian convert and a martyr.%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Anthony, a priest of Antioch, is named in the Roman Martyrology on 9 January among the martyrs who suffered with Saint Julian under the president Marcian, in the reign of the emperors Diocletian and Maximian. The same group included Anastasius, the boy Celsus, his mother Marcionilla and seven brothers. The Martyrology records that a number of priests and ministers of the Church died in a fire in Julian''s house during this persecution. The sources consulted give no more detail about Anthony himself, and his cult is ancient.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/01-09.html","https://www.newadvent.org/cathen/08556b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-anthony-of-antioch'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Anthony was a priest of the early Church who was martyred,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Julian and Basilissa, a husband and wife, are honoured together as saints, Julian as a martyr. The Roman Martyrology commemorates them on 9 January. According to the Catholic Encyclopedia, their families pressed them into marriage, but they agreed to live as virgins. Basilissa led a community of women and Julian guided monks. Basilissa died peacefully, while Julian was arrested, tortured and put to death in the persecution under Diocletian. Latin tradition places this at Antioch, Greek tradition at Antinoe in Egypt. The Martyrology names Julian''s martyrdom there under the president Marcian. The Encyclopedia warns that their Acts are legendary, but their veneration dates from before the eighth century.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/08556b.htm","https://roman-martyrology.brandt.id.au/martyrs/01-09.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-julian-and-basilissa'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Julian and Basilissa, a married couple, are venerated as%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Marciana, a virgin and martyr of Mauretania Caesariensis in North Africa, is named in the Roman Martyrology on 9 January. The Martyrology records that she was condemned to the beasts and so won the crown of martyrdom. Her cult in the Church is ancient. The sources consulted say nothing more about her family or the date of her death.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/01-09.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-marciana-of-mauretania'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Marciana of Toledo is venerated as a martyr and a saint.%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Pauline Jaricot, a lay woman of Lyon in France and founder of the Pontifical Mission Society for the Propagation of the Faith, began that work while still a teenager. Her care for the poor families of Lyon''s silk workers made her a well-loved figure in her diocese, and the society she started continues to support the Church''s missions through prayer, outreach and giving. She died in Lyon on 9 January 1862. She was beatified at Lyon on 22 May 2022 under Pope Francis.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vaticannews.va/en/africa/news/2022-05/the-beatification-of-pauline-jaricot-brings-pilgrims-from-all-ov.print.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-pauline-jaricot'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Pauline Marie Jaricot, a Frenchwoman, belonged to the Third%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Waningus, a count of the Caux district in Normandy and founder of a convent at Fécamp, was born at Rouen. He served at the court of Queen Bathildis and was tutor to King Clotaire III. He later left court life, gave lands to support monasteries, and helped Wandrille found the abbey of Fontenelle, where he sent his son Desideratus to be trained as a monk. After a grave illness he founded the convent at Fécamp, which grew to hold hundreds of nuns under an abbess named Childemarcha. He also sheltered the mutilated bishop Leodegar there. He died at Fécamp about 688, and a small part of his relics is kept at Ham.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.encyclopedia.com/religion/encyclopedias-almanacs-transcripts-and-maps/waningus-st"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-waningus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Waningus held the rank of Merovingian count and served as a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Adèle de Batz de Trenquelléon, a lay noblewoman and founder of the Daughters of Mary Immaculate, was born on 10 June 1789 at the château of Trenquelléon in Feugarolles, in the Agen region of France. After her confirmation in 1803 she began a small mission-minded circle of friends. In 1816, guided by Father Guillaume-Joseph Chaminade, she established the Institute of the Daughters of Mary, known as the Marianist sisters, whose members ran free schools and boarding schools and taught catechism, even in the local dialect, to country women. She was beatified at Agen on 10 June 2018 under Pope Francis.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vaticannews.va/fr/eglise/news/2018-06/agen-beatification-de-mere-adele-de-batz-de-trenquelleon.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-adele-de-batz-de-trenquelleon'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Adèle de Batz de Trenquelléon, FMI, took the religious name%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Agatho, a pope and bishop of Rome, was born in Sicily and is generally believed to have been a monk of the monastery of St Hermes at Palermo. He was elected in 678 and succeeded Pope Donus. When Wilfrid, Archbishop of York, came to Rome after being removed from his see, Agatho held a synod at the Lateran that restored him. He also sent legates to the Sixth Ecumenical Council, held at Constantinople in 680, which in effect ended the Monothelite heresy. He died before its decrees reached Rome and was buried in St Peter''s on 10 January 681. He was remembered for kindness and generosity, and both the Latin and Greek Churches commemorate him.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/01204c.htm","https://roman-martyrology.brandt.id.au/martyrs/01-10.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-agatho'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Pope Agatho, bishop of Rome, held office between 27 June%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Ana de los Ángeles Monteagudo, a Dominican nun of Arequipa in Peru, was born there around 1600 to a Spanish father and a Peruvian mother. Educated by the Dominican sisters of Santa Catalina de Siena, she won her parents'' consent to enter religious life and joined the novitiate in 1618, taking the added name de los Ángeles. She served as novice mistress and in 1647 was elected prioress, reforming a community of nearly three hundred sisters. Known as a mystic, she gave her life to prayer and apostolic work. She died at Arequipa on 10 January 1686 and was beatified there by Pope John Paul II on 2 February 1985.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.encyclopedia.com/religion/encyclopedias-almanacs-transcripts-and-maps/monteagudo-ana-de-los-angeles-bl"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-ana-de-los-angeles-monteagudo'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Ana Monteagudo Ponce de Leon, OP, a Peruvian Catholic nun%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Diarmaid the Just, an Irish abbot and monastic founder of princely family from Connacht, established the monastery of Inis Clothrann on Lough Ree, in the diocese of Ardagh, about the year 530. Seeking solitude, he chose the lonely island once linked with Queen Meave, now called Quaker Island, and set up an oratory there. He was a good teacher, a writer and a poet, and his disciples included Ciarán of Clonmacnoise. Tradition holds that seven churches were built on the island, and the small oratory known as Diarmaid''s church survives. He died in 542. His monastic school kept its reputation for roughly six centuries, and the island was a place of pilgrimage until the Reformation.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.catholic.com/encyclopedia/diarmaid-saint"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-diarmaid-the-just'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Diarmaid the Just was a Catholic abbot of Inis%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Gonçalo de Amarante, a Dominican friar and hermit, was born around 1187 in the area of Braga in Portugal and first served as a parish priest. He then spent about fourteen years on pilgrimage to the Holy Land and the holy places of Rome and became a hermit. He later joined the Dominican Order and, with permission, returned with a companion to Amarante, where he had lived in solitude before. There he gave himself to prayer, penance and teaching the faith to the local people. He died at Amarante in 1259. The Church sanctioned his public cult in the sixteenth century, and he is honoured as Blessed.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://dominicanfriars.org/blessed-gonsalvo-amarante/","https://arquidiocesedemanaus.org.br/santo-do-dia/frei-goncalo-de-amarante-10-de-janeiro/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-goncalo-de-amarante'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A Portuguese Catholic priest of the Order of Preachers,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Gregory X, a pope and bishop of Rome, was born Teobaldo Visconti about 1210 at Piacenza and was archdeacon of Liège. He was in the Holy Land on pilgrimage, not yet a priest, when six delegates of the divided cardinals elected him on 1 September 1271 after a very long vacancy. He was consecrated on 27 March 1272. He summoned the Second Council of Lyons in 1274, which set aside a tithe to fund a crusade and received the Byzantine emperor''s declaration of return to Rome''s authority. He died at Arezzo on 10 January 1276, on the journey home. He was beatified in 1713.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/06798a.htm","https://www.vaticannews.va/en/saints/01/10.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-gregory-x'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'From 1 September 1271 until his death, Pope Gregory X%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'John the Good, a bishop of Milan, was born at Camogli in Italy at the end of the sixth century, of a noble family. He governed the see of Milan from 649 and is remembered for opposing the Monothelite heresy and taking part in the Lateran Council of 649. He died on 2 or 3 January 660. His relics were found and moved in the eleventh century under Bishop Aribert, and in 1582 Charles Borromeo brought them to Milan''s cathedral. The Roman Martyrology calls him bishop and confessor.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.encyclopedia.com/religion/encyclopedias-almanacs-transcripts-and-maps/john-bonus-milan-st","https://roman-martyrology.brandt.id.au/martyrs/01-10.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-john-the-good'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'John the Good (also called John Camillus) was Archbishop of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Léonie Aviat, a nun and superior general of the Oblate Sisters of St Francis de Sales, was born on 16 September 1844 at Sézanne in Champagne, France. Educated by the Visitation nuns at Troyes, she was guided by Mother Marie de Sales Chappuis and Father Louis Brisson, and in 1866 she joined Brisson''s work for young textile workers. She took the habit in 1868 as Sister Françoise de Sales, was elected superior general in 1872, and again in 1893 until her death. She extended the congregation to Europe, South Africa and Ecuador, and moved its mother house to Perugia in 1903. She died there on 10 January 1914. Pope John Paul II canonised her on 25 November 2001.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_20011125_de-sales-aviat_en.html","https://www.vatican.va/content/john-paul-ii/en/homilies/2001/documents/hf_jp-ii_hom_20011125_canonization.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-leonie-aviat'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A Roman Catholic professed religious, Léonie Aviat took the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Dolores Rodríguez Sopeña, a lay woman and founder of the Sopeña Family, was born on 30 December 1848 at Vélez Rubio in Almería, Spain. She worked among the poor in Almería, Puerto Rico and Santiago de Cuba, and from 1877 in Madrid, where she opened a social work centre in 1885. In 1892 she founded the Association of Apostolic Laymen, in 1901 the Catechetical Institute, and a civil association now called OSCUS. Pope Pius X approved the Institute in 1907. She died at Madrid on 10 January 1918. Pope John Paul II declared her virtues heroic on 11 July 1992, and she was beatified on 23 March 2003.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_20030323_rodriguez_en.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-maria-dolores-rodriguez-sopena'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'María Dolores Rodríguez Sopeña, ICDS, was a Spanish%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Pietro Orseolo, a monk of Cuxa and former doge of Venice, was born at Venice in 928. After a revolt in 976 in which Doge Peter Candiano IV was killed, he was elected doge. He promoted peace, founded hospitals, helped widows, orphans and pilgrims, and paid for rebuilding St Mark''s and the ducal palace. Moved by a Gospel reading on carrying one''s cross, he left Venice and, on 1 September 978, was received into the abbey of Cuxa by Abbot Guarin. There he took on humble tasks and severe penances, leaving Venice in the care of his son Otto. He died at Cuxa on 10 January 987. His body was translated in 1027, and his cult was approved in 1731.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.encyclopedia.com/religion/encyclopedias-almanacs-transcripts-and-maps/peter-orseolo-st"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-pietro-i-orseolo'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Pietro I Orseolo OSBCam, who is also called Peter Urseulus%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'William of Donjeon, an archbishop of Bourges in France, had earlier been a monk at Pontigny, the Cistercian abbey that the Catholic Encyclopedia calls a daughter house of Cîteaux. The same work lists him among the prelates who held the see of Bourges from 1200 until his death in 1209. The Roman Martyrology names him archbishop and confessor of Bourges, renowned for his miracles and virtues. After his death his cult grew, and Pope Honorius III canonized him on 17 May 1218.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/02720b.htm","https://www.newadvent.org/cathen/13716a.htm","https://www.newadvent.org/cathen/07457a.htm","https://roman-martyrology.brandt.id.au/martyrs/01-10.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-william-of-donjeon'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Guillaume de Donjeon, a French prelate of the Roman%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Anastasius of Suppentonia, a monk and abbot, served the Church of Rome as a notary before he gave up that office to serve God alone. Pope Gregory the Great tells in his Dialogues that Anastasius lived virtuously for many years at the abbey of Suppentonia and governed it with great care. One night a voice from the rock above the abbey called him and then several of his monks by name, and they died one after another in the order they were called. Anastasius was the first to go. The Roman Martyrology records him and his companions at Suppentonia, near Mount Soractes, as called by a voice from heaven to the kingdom of God.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.ccel.org/ccel/pearse/morefathers/files/gregory_01_dialogues_book1.htm","https://roman-martyrology.brandt.id.au/martyrs/01-11.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-anastasius-of-suppentonia'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Anastasius, a saint, held the office of abbot at%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Franciszek Rogaczewski, a Polish priest and martyr, was killed during the German occupation of Poland in the Second World War, shot near Gdańsk for his faith, according to the Holy See''s list of modern martyrs. He is one of 108 Polish martyrs of that war whom Pope John Paul II beatified in Warsaw on 13 June 1999. In that group were priests, religious and lay people of many ages and walks of life, tortured or killed because of their faith, their ministry or their service to others. His memorial is kept on 11 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/108-martiri-polacchi-della-ii-guerra-mondiale.html","https://www.vatican.va/roman_curia/pontifical_academies/cult-martyrum/martiri/009.html","https://www.vatican.va/content/john-paul-ii/en/homilies/1999/documents/hf_jp-ii_hom_19990613_beatification.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-franciszek-rogaczewski'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'The Nazis arrested Franciszek Rogaczewski, a Polish%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Hyginus, a bishop of Rome and pope in the second century, was Greek by birth, according to the Liber Pontificalis as reported by the Catholic Encyclopedia. He succeeded Pope Telesphorus and, by the reckoning given there, governed the Church for about four years, around the years 138 to 142. During his time the Gnostic teachers Valentinus and Cerdo were active in Rome. He was buried on the Vatican Hill near the tomb of Saint Peter. The Roman Martyrology names him a pope who suffered a glorious martyrdom under Antoninus, though the Catholic Encyclopedia notes that the ancient sources do not say he died a martyr. His cult is ancient.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/07593a.htm","https://roman-martyrology.brandt.id.au/martyrs/01-11.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-hyginus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Pope Hyginus held the office of bishop of Rome from c. 138%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Leucius of Brindisi, a bishop of the southern Italian city of Brindisi, is honoured as a confessor of the faith. The Roman Martyrology lists him as bishop and confessor of that city. The Martyrology gives no further details of his life.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/01-11.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-leucius-of-brindisi'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Leucius began as a missionary from Alexandria, Egypt,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Paulinus II, a bishop and patriarch of Aquileia, was born near Cividale in Italy, probably between 730 and 740, and was educated in the patriarchal schools there. Charlemagne invited him to the Frankish court as a master of grammar in 776 and in 787 appointed him patriarch of Aquileia. He took part in the councils of Regensburg, Frankfurt and Cividale, where Adoptionism was condemned, and wrote against that teaching. He also composed poems and hymns. He died in 802. He was honoured as a saint soon after his death, and his relics rest in the crypt of the basilica of Cividale.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/11586a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-paulinus-ii-of-aquileia'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Paulinus II of Aquileia, a priest, theologian and poet,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Thomas of Cori, a priest of the Order of Friars Minor, was a faithful follower of Saint Francis of Assisi. In the homily at his canonization, Pope John Paul II described him as obedient to Christ and as one who took to heart the Gospel call to poverty and to giving oneself to God and neighbour. He guided the brothers entrusted to him in the friary with a spirit of charity and made himself available for every need, including the humblest tasks. The Pope called him a living image of the Good Shepherd. John Paul II canonized him on 21 November 1999 together with Cirilo Bertrán and his companions, Inocencio de la Inmaculada and Benedict Menni.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/john-paul-ii/en/homilies/1999/documents/hf_jp-ii_hom_21111999_beatifications.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-thomas-of-cori'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'An Italian Roman Catholic priest, Tommaso da Cori (born%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Aelred of Rievaulx, a monk and abbot, was born at Hexham, the son of a married priest, and grew up in the company of the court of King David of Scotland. When David wished to make him a bishop, Aelred chose instead to become a Cistercian monk at Rievaulx in Yorkshire, where he was soon made master of novices. In 1146 he was elected abbot of Rievaulx, leading a large community, and he travelled widely to visit the order''s houses. He wrote sermons, spiritual treatises such as the Mirror of Charity and On Spiritual Friendship, and histories, including a life of Edward the Confessor. He died in January 1166, or perhaps 1167.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/01172b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-aelred-of-rievaulx'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Aelred of Rievaulx, an English Cistercian monk and writer,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Antonio Maria Pucci, a priest of the Servants of Mary, was born Eustachio Pucci into a poor peasant family at Poggiole di Vernio near Florence. As a Servite he took the name Antonio Maria and became pastor of the church of Sant''Andrea in Viareggio, where he served for some four and a half decades. He formed associations for young people, men and women, founded a congregation of sisters who cared for sick children, and nursed the sick during the cholera epidemic of 1854. He died in 1892. Pope Pius XII beatified him on 12 June 1952, and Pope John XXIII canonized him on 9 December 1962.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/antonio-maria-pucci.html","https://www.vatican.va/content/john-xxiii/it/homilies/1962/documents/hf_j-xxiii_hom_19621209_canonizzazione-santi.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-antonio-maria-pucci'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Antonio Maria Pucci, whose given name at birth was%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Arcadius, a martyr of the early Church, is named in the Roman Martyrology on 12 January as a martyr illustrious for his noble birth and for his miracles. The Martyrology gives no place or date in this entry. His cult is ancient.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/01-12.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-arcadius-of-mauretania'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint and martyr Arcadius of Mauretania is venerated.%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Benedict Biscop, an English monk and founder of the monasteries of Wearmouth and Jarrow, was born of a noble Anglo-Saxon family around 628 and spent his youth at the court of King Oswy of Northumbria. He made several pilgrimages to Rome, and on one of them took the religious habit at Lérins. Pope Vitalian sent him to Canterbury to assist the new archbishop, Theodore. He founded Wearmouth in 674 and Jarrow in 682, and brought back relics, books and paintings from Rome. He also brought in a Roman cantor to teach chant, and introduced stone churches and glass windows to England. He died on 12 January 690.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/02441b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-benedict-biscop'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Also called Biscop Baducing, Benedict Biscop was an abbot%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Bernard of Corleone, a Capuchin friar, was born Filippo Latino at Corleone in Sicily on 6 February 1605 to a cobbler''s family known for charity. As a young man he was a skilled swordsman; after wounding an opponent in a duel in 1624 he was deeply shaken and sought forgiveness. He was clothed as a Capuchin at Caltanissetta on 13 December 1631 and took the name Bernard. He worked mainly as a cook, cared for the sick, prayed before the Blessed Sacrament and received communion daily. He spent his last fifteen years in Palermo and died on 12 January 1667. Pope Clement XIII beatified him on 15 May 1768, and Pope John Paul II canonized him on 10 June 2001.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_20010610_ber-da-corleone_en.html","https://www.causesanti.va/it/santi-e-beati/bernardo-da-corleone.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-bernard-of-corleone'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Born Filippo Latini on 6 February 1605, Bernardo da%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Caesaria of Arles, an abbess of the sixth century in Provence, was the sister of Saint Caesarius of Arles. As a young woman she entered a monastery at Marseille, where she lived enclosed, giving herself to prayer, penance, work and contemplation. According to the Roman Martyrology, about the year 529 her brother composed a Rule for consecrated virgins, written for her and the sisters in her care at Arles. The French bishops'' conference places her death in 540, though other writers date it earlier. Her feast is kept on 12 January as a local celebration.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://nominis.cef.fr/contenus/saint/416/Sainte-Cesarie.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-caesaria-of-arles'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Caesaria II, also called Caesaria the Elder, was an abbess%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Ferjus, also called Ferréol, a bishop of Grenoble in the seventh century, came from a leading Gallo-Roman family and governed the see from about 654 to 659. According to the account given by the French bishops'' conference, on 12 January 659 he was preaching to his people on the slope now called Mont Rachais when hired assailants, acting on the orders of Ebroïn, struck him dead. The faithful honoured him at once as a martyr and a saint. The Roman Martyrology keeps his feast on 12 January and describes him as a bishop and martyr pierced by assassins while he preached.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://nominis.cef.fr/contenus/saint/10640/Saint-Ferjus.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-ferjus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'In the 7th century Saint Ferjus of Grenoble was bishop of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Marguerite Bourgeoys, a missionary and teacher who founded the Congregation of Notre-Dame, was born at Troyes in France on 17 April 1620. A procession in honour of Our Lady of the Rosary in 1640 led her to give her life to God, and in 1653 she sailed to Ville-Marie, now Montreal. There she restored the cross on Mount Royal, built the chapel of Notre-Dame de Bon-Secours, and in 1658 opened the town''s first school. Her community of teachers lived without enclosure, which was unusual then. She died in Montreal on 12 January 1700. Pope Pius XII beatified her on 12 November 1950, and Pope John Paul II canonized her on 31 October 1982, making her Canada''s first woman saint.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/news_services/liturgy/saints/ns_lit_doc_19821031_bourgeoys_en.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-marguerite-bourgeoys'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A French religious sister, Marguerite Bourgeoys, CND, was%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Martin of León, a priest and canon regular of Saint Augustine, was born in León in Spain before the year 1150. He was educated at the monastery of Saint Marcellus there and travelled to Rome and Constantinople. Back in Spain he took the habit at Saint Marcellus, and when the bishops turned that house into a secular chapter he joined the collegiate church of Saint Isidore in the same city. He died there on 12 January 1203, a date kept in the church''s necrology. He left commentaries on several New Testament letters and on the Apocalypse, and many sermons. The canons of Saint Isidore built him a chapel and kept his feast each year.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/09732a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-martin-of-leon'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Martin of León, a priest, was also a canon regular of the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Nicholas Bunkerd Kitbamrung, a diocesan priest and martyr of Thailand, was ordained on 24 January 1926 at the Assumption Cathedral in Bangkok. John Paul II described him as a man of prayer who taught the faith, sought out those who had drifted away, cared for the poor, and travelled through the mountains into Burma to make Christ known. Arrested in 1941 on suspicion of spying for France, he forgave his false accusers, and in prison he encouraged fellow prisoners, taught the catechism and gave the sacraments, baptizing many. He died of tuberculosis on 12 January 1944. Pope John Paul II beatified him on 5 March 2000 among forty-four servants of God.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/john-paul-ii/en/homilies/2000/documents/hf_jp-ii_hom_20000305_beatifications.html","https://www.encyclopedia.com/religion/encyclopedias-almanacs-transcripts-and-maps/kitbamrung-nicholas-bunkerd-bl"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-nicholas-bunkerd-kitbamrung'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Nicholas Bunkerd Kitbamrung was a Thai Catholic priest. He%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Pierre-François Jamet, a priest of the diocese of Bayeux, was born in 1762 at Fresne and ordained in 1787. During the Revolution he refused the oath to the Civil Constitution of the Clergy and lived in hiding. Afterwards he restored and expanded the Sisters of the Good Saviour at Caen, who cared for poor sick people and for women and girls then called insane. He opened a school for the deaf within that community, developing a sign language and later teaching speech by lip-reading, and he served as rector of the University of Caen from 1822 to 1830. He died at Caen in 1845. Pope John Paul II beatified him in Rome on 10 May 1987. His feast is 12 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://nominis.cef.fr/contenus/saint/10001/Bienheureux-Pierre-Francois-Jamet.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-pierre-francois-jamet'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Pierre-François Jamet, a French Roman Catholic priest,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Tatiana of Rome, a martyr who suffered in Rome under the Emperor Alexander, is named in the Roman Martyrology on 12 January. The Martyrology records that she was tortured in several ways: she was torn with iron hooks and combs, given to wild beasts, and thrown into a fire. Having survived these torments, she was finally put to death by the sword. Her cult is ancient.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/01-12.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-tatiana-of-rome'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Tatiana of Rome lived as a Christian Virgin and martyr in%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Tigrius and Eutropius, a priest and a lector of the church of Constantinople, were two martyrs who suffered under the Emperor Arcadius. The Roman Martyrology names them together, spelling the first name Tygrius, and remembers them on 12 January. Their cult is ancient.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/01-12.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-tigrius-and-eutropius'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saints Tygrius and Eutropius were early Roman martyrs who%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Victorian of Asan, a monk and abbot, was born in Italy, and the French bishops'' conference gives Narni as his birthplace. His missionary work took him through Languedoc and Provence, and he then founded the monastery of Asan, also called San Victorián, in Aragon in Spain. According to Montalembert, as cited there, the house was founded about 506 near Huesca and he governed it for some sixty years. He died about 560. His relics have been venerated at the monastery of Montaragon since 1089. His feast is on 12 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://nominis.cef.fr/contenus/saint/10660/Saint-Victorien-d-Asane.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-victorian-of-asan'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Victorian of Asan, a Spanish saint, came originally%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Berno of Cluny, a monk and abbot, was born in Burgundy about 850. He entered the Benedictines at Saint Martin of Autun and was later sent to reform the abbey of Baume-les-Messieurs. About 890 he founded Gigny and remained its superior. In 909 William the Pious, duke of Aquitaine, gave him the land of Cluny, where he established a monastery of Saints Peter and Paul, placed directly under the Holy See. Several other houses, including Déols and Souvigny, also came under his care. Before he died on 13 January 927, he arranged for Odo of Cluny to succeed him.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.encyclopedia.com/religion/encyclopedias-almanacs-transcripts-and-maps/berno-bl"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-berno-of-cluny'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Berno of Cluny, or Berno of Baume, served as the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Enogat, a bishop of Aleth in Brittany, began as a monk and became abbot of Saint-Méen. In 628 he became the fourth bishop of Aleth, succeeding Saint Malo; Aleth is now Saint-Servan, near Saint-Malo. He died in 631. His feast is kept on 13 January, and the church of Saint-Énogat de la Rance at Dinard bears his name, as does a district of that town.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://nominis.cef.fr/contenus/saint/10651/Saint-%C3%89nogat.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-enogat'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Enogat, a Breton saint, held the see of Saint-Malo as%';

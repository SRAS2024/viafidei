-- @idempotent-recoverable
--
-- 38 saints' biographies in the editors' own words, from the Church's own pages.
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
        'biography', 'Sebastian Valfrè, a priest of the Oratory of Saint Philip Neri in Turin, was born on 9 March 1629 at Verduno, in the Diocese of Alba, into a poor family. He entered the Oratory of Turin on 26 May 1651, was ordained in February 1652, and received a doctorate in theology in 1656. He declined an offer to become Archbishop of Turin. His catechesis, confessional ministry and spiritual direction, together with his help for the poor, the sick, widows, orphans and prisoners, won him the title Apostle of Turin. He died in Turin on 30 January. Pope Gregory XVI beatified him on 31 August 1834, and his body rests in a silver shrine in the Oratory church in Turin.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://birmingham-oratory.org.uk/valfre.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-sebastian-valfre'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Sebastian Valfrè was a Catholic priest belonging to the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Francesco Saverio Maria Bianchi, a religious of the Clerics Regular of Saint Paul, was born at Arpino to respected parents. His parents and practical difficulties opposed his wish to leave worldly life, but he persevered and entered the Clerics Regular of Saint Paul. Pope Pius XII described him as marked by obedience, mortification, voluntary penances and long prayer before the tabernacle. People of every rank sought his counsel and entrusted their consciences to him, and he was honored as a man of counsel. Pope Pius XII canonized him in Saint Peter''s Basilica on 21 October 1951, together with Antonio Maria Gianelli and Ignatius of Laconi. His feast is 31 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/pius-xii/la/homilies/documents/hf_p-xii_hom_19511021_beati-giannelli-bianchi-laconi.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-francis-bianchi'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Francis Xavier Mary Bianchi was an Italian Barnabite priest%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Geminianus, a bishop who governed the church of Modena, was renowned for the miracles attributed to him. The 1916 Roman Martyrology commemorates him on 31 January, naming him a bishop of Modena made illustrious by his miracles. The Catholic Encyclopedia names more than one Saint Geminianus among the bishops of Modena: an early bishop and protector of the city who sheltered Athanasius and died in 349, and a later Geminianus II (third by Cappelletti''s count), who is said to have persuaded Attila to spare Modena in 452.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/01-31.html","http://newadvent.org/cathen/10413a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-geminianus'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Geminianus began as a deacon in the fourth century%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Julius, a priest of Greek origin, brought the Gospel to the area of the island of San Giulio together with his brother Julian, a deacon, according to the Benedictine community that lives on the island. The community credits him with the original foundation of the island''s basilica. The 1916 Roman Martyrology lists on 31 January a priest and confessor named Julius in the province of Milan during the reign of the emperor Theodosius. A marble slab from his cenotaph on the island dates to about the late sixth or early seventh century.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://benedettineisolasangiulio.org/en/?p=3427","https://roman-martyrology.brandt.id.au/martyrs/01-31.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-julius-of-novara'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Julius of Novara (Italian: Giulio di Orta), also called%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Ludovica Albertoni, a Roman widow and Franciscan tertiary, was born in Rome to Stefano Albertoni and Lucrezia Tebaldi, both of noble families. In 1494 she married Giacomo Della Cetera, and they had three daughters. After his death in 1506 she faced difficulties over inheritance. Around 1507 she became a tertiary, devoted to the church and convent of San Francesco a Ripa in Trastevere, and was known for her charity to the poor of Rome, including during the sack of the city in 1527. She died of fever on 31 January 1533 and was buried in a chapel at San Francesco a Ripa. The process for her beatification concluded favorably on 28 January 1671 under Pope Clement X. The 1916 Roman Martyrology lists her as blessed on 31 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.treccani.it/enciclopedia/ludovica-albertoni_(Dizionario-Biografico)/","https://roman-martyrology.brandt.id.au/martyrs/01-31.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-ludovica-albertoni'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Ludovica Albertoni was a Renaissance-era Italian Roman%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Máedóc, the first bishop of Ferns in County Wexford and a founder of monasteries, was the son of Sedna, a Connaught chieftain, and Eithne. The Catholic Encyclopedia says he was born about 558 on an island in Brackley Lough, County Cavan, and became famous for holiness while young. To escape the crowds who wished to become his disciples, he went to Wales, where he studied under Saint David. Returning to Ireland with followers, he settled at Brentrocht in Leinster and founded several monasteries, chief among them Ferns, on land given by Brandubh, King of Leinster. About 598 a synod at Ferns elected and consecrated him bishop. He died on 31 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/09520a.htm","https://www.newadvent.org/cathen/06045a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-maedoc-of-ferns'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Máedóc of Ferns, who is also called Saint Aidan,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Marcella, a Roman widow and ascetic of noble family, lost her husband after less than seven months of marriage. She refused the proposal of the wealthy and elderly consul Cerealis, saying that she wanted lasting chastity rather than an inheritance. Saint Jerome writes that she gave her wealth to the poor, lived plainly, and was among the first noblewomen of Rome to embrace monastic life. She studied Scripture constantly and questioned Jerome closely, and she opposed Origenist teaching in Rome. When soldiers sacked the city, they beat her in search of gold. She died a few days later in the arms of her companion Principia. The 1916 Roman Martyrology commemorates her on 31 January.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/fathers/3001127.htm","https://roman-martyrology.brandt.id.au/martyrs/01-31.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-marcella'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Marcella (325–410), an ascetic who lived as a Christian in%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Maria Cristina of Savoy, queen consort of the Two Sicilies, was born in Cagliari on 14 November 1812 to Victor Emmanuel I of Savoy and Maria Theresa of Austria. She married Ferdinand II of Naples at Genoa on 21 November 1832. She was known for prayer and charity: she provided dowries for 240 young brides, redeemed many pledged items from the pawnshop of the Monte di Pietà, and reportedly interceded for condemned prisoners. After three childless years she gave birth to an heir on 16 January 1836 and died of postpartum septicemia on 31 January 1836. She was buried in the Basilica of Santa Chiara in Naples. Pope Pius XI recognised her heroic virtues on 6 May 1937, and she was beatified in Naples on 25 January 2014 under Pope Francis.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/maria-cristina-di-savoia.html","https://www.vatican.va/content/francesco/it/angelus/2014/documents/papa-francesco_angelus_20140126.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-maria-cristina-of-savoy-queen-of-the-two-sicilies'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Maria Cristina of Savoy was Queen of the Two Sicilies,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Luigi (Aloisius) Variara, a Salesian priest from the diocese of Asti in Italy and the founder of the Daughters of the Sacred Hearts of Jesus and Mary, went to Colombia and devoted his energy and gifts to people with leprosy. He is described as the first Salesian priest ordained in Colombia. He gathered a group of consecrated women, among them lepers and daughters of lepers, whom other religious communities had not welcomed. That group grew into his congregation, which now has houses in several countries. He was beatified on 14 April 2002 under Pope John Paul II, in a ceremony for six Servants of God.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vatican.va/content/john-paul-ii/en/homilies/2002/documents/hf_jp-ii_hom_20020414_beatification.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-aloisius-variara'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Luigi Variara, an Italian Roman Catholic priest, was a%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Andrea da Segni, a Franciscan lay brother and hermit, belonged to the noble Conti di Segni family, which counted three popes among its members. He gave up ambition, comfort and honours to join the Friars Minor as a simple brother rather than a priest, and lived as a hermit at Piglio on the slopes of Mount Scalambra in the Ernici mountains, although his relatives disapproved. His uncle Pope Alexander IV offered him the cardinal''s hat, and Boniface VIII later made the same offer; he refused both. He wrote a book on the Madonna that has not survived. He died in 1302, known for holiness and miracles.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.bibbiafrancescana.org/santorale/andrea-di-segni-religioso-francescano-1240-1302-beato/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-andrea-da-segni'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Andrea dei Conti, an Italian Franciscan, was born into the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Benedict Daswa, a Catholic layman, husband, father and school principal in Limpopo, South Africa, died a martyr in 1990. When lightning burned huts in a village in January of that year, he refused to contribute to a levy for hiring a witchfinder, saying his Catholic faith did not allow him to take part in anything connected with witchcraft. On 2 February 1990 a mob ambushed his car; he was caught and killed while kneeling in prayer. He was beatified on 13 September 2015 under Pope Francis, whose apostolic letter was read at the ceremony. His feast is 1 February.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.vaticannews.va/en/africa/news/2020-09/benedict-daswa-died-with-a-prayer-on-his-lips.html","https://www.causesanti.va/it/santi-e-beati/tshimangadzo-samuel-benedict-daswa.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-benedict-daswa'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Benedict Daswa was a South African teacher and school%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Reginald of Orléans, a Dominican friar and preacher, taught canon law at Paris and was dean of the canons of Saint-Aignan at Orléans before entering the Order of Preachers. Saint Dominic received him into the order in 1218 after a grave illness in which, according to tradition, Our Lady showed him the Dominican habit. He was sent to Bologna, where a priory was set up at the Church of St. Nicholas of the Vines, and in the summer of 1219 to Paris. Dominic named him his vicar in Italy. He died in Paris on 1 February 1220, and Pope Pius IX beatified him in 1875.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.encyclopedia.com/religion/encyclopedias-almanacs-transcripts-and-maps/reginald-orleans-bl","https://www.newadvent.org/cathen/05106a.htm","https://www.dominicannuns.org/dominican-saints/bl-reginald-of-orleans"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-reginald-of-orleans'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A Catholic priest and Dominican friar of Italian origin,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Severus, traditionally a bishop of Avranches, was according to his Life born near Coutances to free parents of modest means and as a youth tended the mares of a pagan lord named Corbecenus. He became a priest, was chosen by the people of Avranches as their bishop, accepted reluctantly, and later resigned to return to his solitary community. The Life says he converted Corbecenus and his household, built a church dedicated to Mary and gathered disciples. He was buried in that church, and his body was later moved to Rouen, where he is venerated. The Catholic Encyclopedia says he lived in the sixth century and perhaps was bishop of Avranches.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://actasanctorum.org/february/day-01/severus-of-avranches.html","https://www.newadvent.org/cathen/13208b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-severus-of-avranches'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Severus of Avranches, born in France to a poor peasant%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Severus, a bishop of Ravenna, is counted as the twelfth bishop in the traditional list, and a Severus appears among the signatories of the Council of Sardica in 343. According to his early Life as reported in the Acta Sanctorum, he supported himself and his wife Vincentia by working wool, and when Ravenna needed a bishop a dove settled on his head, so the clergy and people chose him and Pope Julius ordained him. The Roman Martyrology of 1916 records this sign of the dove and keeps him on 1 February. He was buried at Classe, near Ravenna, where a basilica was later built over his tomb.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://roman-martyrology.brandt.id.au/martyrs/02-01.html","http://newadvent.org/cathen/12662b.htm","https://actasanctorum.org/february/day-01/severus.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-severus-of-ravenna'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Severus of Ravenna, Bishop of Ravenna in the 4th%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Sigebert III, a king of Austrasia, was placed on the throne at Metz in 634 as the young son of King Dagobert, with Archbishop Cunibert of Cologne and Duke Adalgisil helping to govern. He kept peace, cared for ordinary people, and founded the abbey of Saint Martin outside Metz; later martyrologies quoted in the Acta Sanctorum credit him with twenty monasteries, though only Saint Martin, Stavelot and Malmedy are named. He died on 1 February 656 and was buried at Saint Martin, already venerated as a saint. His cult is old, supported by reports of miracles at his tomb, and about 1552 his body was moved to Nancy, where it was kept in the primatial church.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.catholique-nancy.fr/saint-du-jour/01/02/saint-sigisbert-iii-roi-daustrasie/","https://actasanctorum.org/february/day-01/sigebert.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-sigebert-iii'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Sigebert III ruled Austrasia as a Merovingian king from 633%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Cinnia, a consecrated virgin of Ireland from a noble family, was the daughter of a king whom Colgan places in Oriel. According to Jocelin''s Life of Saint Patrick, Patrick preached to her and urged her to dedicate her virginity; she refused marriage, and her father agreed once Patrick promised him the kingdom of heaven. Patrick veiled and consecrated her, and she was entrusted to the virgin Cethuberis at the monastery of Druimduchan, where she is said to have worked miracles in life and after death.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://actasanctorum.org/february/day-01/cinnia.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-st-cinnia'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Cinnia, also spelled Cynnia, lived in the 5th century and%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Ursus, a priest of the church of Aosta, is described in the Bollandist commentary as a disciple of Bishop Gratus, living in the late fifth century or somewhat later under Bishop Jocundus. He is remembered as a worker of miracles: processions carrying his relics are said to have obtained rain in drought and fair weather after too much rain. His body is said to be kept in a chest used in processions, though another account says he was buried in his monastery''s church. Some later writers call him a prior or a bishop; the commentator suspects they mean a later Ursus. He is venerated at Aosta, where the church named for him ranks after the cathedral.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://actasanctorum.org/february/day-01/ursus.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-ursus-of-aosta'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Ursus of Aosta was a 6th-century Italian evangelist, now%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Verdiana, also called Viridiana, a virgin and recluse of Castelfiorentino in Tuscany, was born there to poor Catholic parents and managed the household of a wealthy kinsman of the Attavanti family. She made a pilgrimage to Saint James in Galicia, then entered a cell beside the church of Saint Anthony on the Elsa, where she lived walled in with a small window for decades; the sanctuary dedicated to her dates her entry to 1208. She died on 1 February 1242. The Roman Martyrology of 1916 names her a blessed virgin of the Vallombrosan Order, though the Bollandists find no proof she was professed. Pope Clement VII in 1533 allowed a Mass and Office for her.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://actasanctorum.org/february/day-01/verdiana.html","http://www.santaverdiana.org/arte-e-cultura/santa-verdiana-la-storia/","https://roman-martyrology.brandt.id.au/martyrs/02-01.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-viridiana'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'The Italian saint Veridiana (Virginia Margaret del%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Catherine de'' Ricci, a Dominican nun of the convent of San Vincenzio in Prato, was born in Florence on 23 April 1522 and baptised Alessandra Lucrezia Romola. Resolved from childhood to enter a strictly observant order, she received the habit at Prato in 1535 under the name Catherine and made her vows in 1536. She was given one important office after another and remained prioress or sub-prioress until her death on 2 February 1590. She is best known for a weekly ecstasy of the Passion, which began in February 1542 and was renewed every week for about twelve years. Pope Clement XII beatified her in 1732, and Pope Benedict XIV canonized her in 1746.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/03444a.htm","https://www.causesanti.va/it/santi-e-beati/caterina-de-ricci.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-catherine-of-ricci'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Catherine de'' Ricci, OP, belonged to the Third Order of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Maria Domenica Mantovani, a religious sister and co-founder of the Little Sisters of the Holy Family, was born at Castelletto di Brenzone, near Verona, on 12 November 1862. With Giuseppe Nascimbeni she began the congregation on 6 November 1892 and served as its first Superior General, always attentive to the needs of the poor people around her. She died on 2 February 1934. Pope John Paul II beatified her on 27 April 2003 in Saint Peter''s Square, and Pope Francis canonized her on 15 May 2022 at the Vatican. Her feast is 2 February.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/maria-domenica-mantovani.html","https://press.vatican.va/content/salastampa/en/bollettino/pubblico/2022/05/15/220515a.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-maria-domenica-mantovani'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Maria Domenica Mantovani, an Italian Roman Catholic%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Maria Katharina Kasper, a religious sister and founder of the Institute of the Poor Handmaids of Jesus Christ, was born on 26 May 1820 in Dernbach, Germany, into a large farming family. She opened the first house of the institute in 1848, and the Holy See gave it final approval on 20 May 1870. She was elected superior general five times in a row and died on 2 February 1898. Pope Paul VI beatified her on 16 April 1978, and Pope Francis canonized her on 14 October 2018 in Saint Peter''s Square. Her feast is 2 February.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/maria-caterina-kasper.html","https://press.vatican.va/content/salastampa/en/bollettino/pubblico/2018/10/14/181014b.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-maria-katharina-kasper'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'The Poor Handmaids of Jesus Christ had as their foundress%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Nicola Saggio of Longobardi, a professed oblate of the Order of Minims, was born on 6 January 1650 in Longobardi in Calabria, to a farming family, and baptised Giovanni Battista Clemente. He made his vows on 29 September 1671 and took the name Nicola. In the community he served as sacristan, gardener, cook, questor and porter, carrying out the porter''s office with humility and holiness. He died in Rome in the early hours of 3 February 1709, saying "Paradiso! Paradiso!" Pope Pius VI beatified him on 17 September 1786, and Pope Francis canonized him on 23 November 2014. His feast is 2 February.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/nicola-da-longobardi.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-nicola-saggio'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Nicola Saggio, beatified on 17 September 1786, was an%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Stefano Bellesini, an Augustinian friar and priest, was born in Trent on 25 November 1774. He entered the Augustinian Order and became a priest in Trent in 1797. After Napoleonic suppression of religious houses he opened a free school for poor children, known as the School for Nothing, and became inspector of elementary schools for the Trent district. In 1817 he left for Rome to take up religious life again, and he later served as parish priest at Genazzano. During the plague of 1839 he cared for the sick in body and spirit. He died on 2 February 1840 and was beatified in 1904 under Pope Pius X.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://augnet.osa.org.au/en/order-of-st-augustine/augustinian-saints/3315-stephen-bellisini/","https://www.newadvent.org/cathen/07281a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-stephen-bellesini'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A Roman Catholic friar, Stephen Bellesini belonged to the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Alois Andritzki, a priest and martyr from Radibor in Saxony, was born on 2 July 1914 and ordained on 30 July 1939 in Saint Peter''s Cathedral, Bautzen. He led youth ministry, served as chaplain of the Hofkirche in Dresden and directed the Pueri Cantores. He was arrested on 21 January 1941 on charges of insidious attacks on the State and Party and was sent to the Dachau concentration camp in October 1941. There he contracted typhus and, asking for Holy Communion, was refused; he was killed by lethal injection on 3 February 1943. His martyrdom was recognised on 10 December 2010, and he was beatified in Dresden on 13 June 2011 under Pope Benedict XVI. His feast is 3 February.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/alois-andritzki.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-alois-andritzki'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'In 1943 Alojs Andritzki, a Sorbian Roman Catholic priest,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Marie Rivier, a religious sister and founder of the Congregation of the Sisters of the Presentation of Mary, was born at Montpezat-sous-Bauzon in the Ardèche on 19 December 1768. In 1786 she opened a school in Montpezat and devoted herself to educating children and the poor. On 21 November 1796 she and four companions promised to dedicate themselves to the Queen of Heaven, which began the congregation; its Rule was approved in 1820 and it became of pontifical right in 1890. She died on 3 February 1838 and is buried at Bourg-Saint-Andéol. Pope John Paul II beatified her on 23 May 1982, and Pope Francis canonized her on 15 May 2022. Her feast is 3 February.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/marie-rivier.html","https://press.vatican.va/content/salastampa/en/bollettino/pubblico/2022/05/15/220515a.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-anne-marie-rivier'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'A French Catholic religious sister, Anne-Marie Rivier was%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Ansgar, a Benedictine monk of Corbie, missionary to the North and later archbishop of Hamburg-Bremen, was born in Picardy on 8 September 801. He went to Denmark with the newly baptised King Harold, founded a school at Schleswig and built churches there and in Jutland. He also preached in Sweden, where the royal counsellor Herigar built the first church. He was made bishop of the new see of Hamburg and became its first archbishop when it was united with Bremen, and Pope Gregory IV named him legate of the northern nations. He died at Bremen on 3 February 865. The 1916 Roman Martyrology keeps his memory on 3 February as the bishop who brought the Swedes and Danes to Christ.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/01544c.htm","https://roman-martyrology.brandt.id.au/martyrs/02-03.html","https://erzbistum-hamburg.de/Heiliger-Ansgar-Patron-des-Erzbistums-Hamburg-2001"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-ansgar'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Ansgar (also Anskar, Saint Ansgar, Saint Anschar or Oscar)%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Claudine Thévenet, a religious sister and founder of the Congregation of the Religious of Jesus and Mary, was born in Lyon on 30 March 1774 and took the name Marie of Saint Ignatius in religion. Her brothers, executed in 1794, asked her to forgive as they forgave, and her aim became to do everything to please God. On 6 October 1818 she began the congregation at Pierres-Plantées on the Croix-Rousse hill, to gather and educate poor girls; the dioceses of Le Puy and Lyon approved it in 1823 and 1825. She died on 3 February 1837. Pope John Paul II beatified her on 4 October 1981 and canonized her on 21 March 1993. Her feast is 3 February.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/claudine-thevenet.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-claudine-thevenet'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Marie of Saint Ignatius was the name in religion of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Maria Helena Stollenwerk, a religious sister and co-founder of the Missionary Servants of the Holy Spirit, was born on 28 November 1852 at Rollesbroich in the Archdiocese of Cologne, Germany. Together with Arnold Janssen she founded the congregation. Before her death she saw the first missionary sisters leave for Argentina and Togo. After leaving her post as superior she devoted herself to perpetual adoration. She died on 3 February 1900. Pope John Paul II beatified her on 7 May 1995 in Saint Peter''s Square. Her liturgical memorial is 3 February.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/maria-helena-stollenwerk.html","https://www.vatican.va/content/john-paul-ii/la/apost_letters/1995/documents/hf_jp-ii_apl_19950507_si-quis-sitit.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-helena-stollenwerk'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Helena Stollenwerk, SSpS, a German Catholic religious%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Justo Takayama, a Japanese layman and samurai whom the Church honours as a martyr, came from a noble military family, became a Christian through the Jesuit missionaries and gave strong support to the spread of the faith. He started seminaries to train native catechists, some of whom, such as Paul Miki, later died as martyrs. When missionaries were ordered out of Japan he accepted exile rather than give up his faith. After the edict of 1614 he refused to deny Christ, was sent to Nagasaki and then banished to the Philippines with other Christians. He reached Manila and died there in 1615 from illnesses contracted during the journey. Pope Francis had him beatified as a martyr in Osaka on 7 February 2017.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/justus-takayama-ukon.html","https://www.vatican.va/content/francesco/en/audiences/2017/documents/papa-francesco_20170208_udienza-generale.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-justo-takayama'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Justo Takayama Ukon (ジュスト高山右近), originally named Takayama%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Laurence, a missionary and the second archbishop of Canterbury, was one of the companions who travelled with Augustine from Rome and landed in England in 597. Augustine sent him back to Rome to report the conversion of King Ethelbert and bring questions to the pope. Shortly before Augustine died, probably in 604, he consecrated Laurence bishop to succeed him. The only genuine writing of his that survives is part of a letter urging the Celtic bishops to peace and unity with Rome. He died in 619 and was buried near Augustine at the abbey church later called St Augustine''s. His feast is kept in England on 3 February.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/09090a.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-laurence-of-canterbury'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Laurence, the second Archbishop of Canterbury, held the%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Lupicinus, a bishop of Lyon, is listed among the saintly bishops of that see for the years 491 to 494, with Rusticus following him in the office. The 1916 Roman Martyrology names him at Lyon on 3 February, among the bishops commemorated there.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/09472a.htm","https://roman-martyrology.brandt.id.au/martyrs/02-03.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-lupicinus-of-lyon'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Lupicinus of Lyon held the see of Lyon as its first%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Werburgh, an Anglo-Saxon abbess, was the daughter of Wulfhere, king of Mercia, and of Ermenilda, a daughter of the king of Kent. Her uncle King Ethelred asked her to oversee the nunneries of Mercia. She reformed existing houses and established Trentham, Hanbury and Weedon, and is also linked with Minster in Sheppey and Ely. She died at Trentham on 3 February in 699 or 700. Her body was moved to a more prominent place in 708, and in 875 her relics were taken to Chester for safety from the Danes. Many cures were reported at her tomb, and she became patroness of Chester.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/15588b.htm"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-werburgh'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Werburgh, an Anglo-Saxon princess, is the patron saint of%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Eduardo Francisco Pironio, an Argentine priest, bishop and cardinal, was born in Nueve de Julio on 3 December 1920 and ordained a priest on 5 December 1943. He served as rector of a seminary in Buenos Aires, became auxiliary bishop of La Plata in 1964, secretary general and later president of CELAM, and bishop of Mar del Plata in 1972. Pope Paul VI made him a cardinal in 1976. He headed the Congregation for Religious and then the Pontifical Council for the Laity, and worked with Pope John Paul II for lay people and World Youth Days. He died in 1998, and his body rests in the basilica at Luján, where he was beatified on 16 December 2023 under Pope Francis.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.causesanti.va/it/santi-e-beati/eduardo-francisco-pironio.html","https://www.vatican.va/content/francesco/en/angelus/2023/documents/20231217-angelus.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-eduardo-francisco-pironio'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Eduardo Francisco Pironio, an Argentine Catholic prelate,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Gilbert, a priest of Sempringham in Lincolnshire and founder of the Gilbertine Order, was born there between 1083 and 1089. Bishop Alexander of Lincoln ordained him deacon and priest, though he had not wished it. He built a dwelling and cloister for nuns beside the church of St Andrew, and in 1131 the Gilbertine Order began at Sempringham with Gilbert as its first master. He died at Sempringham in 1189. Pope Innocent III canonized him, at the request of Hubert Walter, archbishop of Canterbury, about twelve years after his death. The 1916 Roman Martyrology commemorates him on 4 February.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/06557b.htm","https://roman-martyrology.brandt.id.au/martyrs/02-04.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-gilbert-of-sempringham'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'The Gilbertine Order was founded by Gilbert of Sempringham,%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Himerius of Bosto, a pilgrim venerated near Varese in Lombardy, is remembered together with Gemolo. According to local tradition from the eleventh century, they were travelling as companions of a bishop from beyond the Alps on pilgrimage to Rome. Robbers from Uboldo attacked them with daggers in the Valganna in 1047. Gemolo died on the spot and was buried at Ganna. Himerius fled wounded towards Varese and was buried in the church of San Michele at Bosto, which later took his name. A sarcophagus found there in 1928 serves as the altar and is believed to be his.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://santantonioabatevarese.it/parrocchia4/"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-himerius-of-bosto'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Saint Himerius of Bosto receives veneration as a pilgrim%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Isidore of Pelusium, a monk and priest of Egypt, was born at Alexandria in the later fourth century. He left his family and goods, withdrew to a mountain near Pelusium and entered the monastery of Lychnos, where he was known for strict observance and austerity. He is remembered above all for his letters, 2,182 of which survive in five books, dealing with doctrine, Scripture, church and monastic discipline and daily morals; one defends the veneration of relics. He died no later than 449 or 450. The 1916 Roman Martyrology commemorates him at Pelusium on 4 February as a monk renowned for merit and learning.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/08185c.htm","https://roman-martyrology.brandt.id.au/martyrs/02-04.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-isidore-of-pelusium'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Egyptian-born Isidore of Pelusium came from a prominent%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'John de Brito, a Portuguese Jesuit priest, missionary and martyr, was born in Lisbon on 1 March 1647 and raised at the royal court. He entered the novitiate in Lisbon on 17 December 1662, was ordained in February 1673 and sailed for Goa. He worked in the Madurai mission in southern India, living as an ascetic so as to reach people of every caste, and was twice imprisoned. He was beheaded at Oriyur on 4 February 1693, dying as a martyr. He was canonized in 1947 under Pope Pius XII.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.jesuits.global/saint-blessed/saint-john-de-brito/","https://www.newadvent.org/cathen/08461a.htm","https://www.vatican.va/content/john-paul-ii/en/homilies/1986/documents/hf_jp-ii_hom_19860205_s-giovanni-de-britto.html","https://www.vatican.va/roman_curia/congregations/csaints/documents/rc_con_csaints_doc_20110110_prolusione-amato_it.html","https://www.vatican.va/content/pius-xii/it/speeches/1947/documents/hf_p-xii_spe_19470623_canonizzazione-beati.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-john-de-brito'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'John de Britto, SJ, a Portuguese Jesuit missionary and%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'biography', 'Joseph of Leonessa, a Capuchin priest and missionary, was born Eufranio Desiderio at Leonessa in Umbria in 1556. After recovering from a fever he entered the Capuchin reform of the Franciscans. In 1587 his superior general sent him to Constantinople to serve Christians held captive there. He was imprisoned and condemned to death, hung for three days, and then released. Back in Italy he gave missions in his home province, and during the Jubilee of 1600 he helped pilgrims and the poor. He died on 4 February 1612. Pope Benedict XIV canonized him, and his feast is kept on 4 February in the Franciscan Order.'::text,
        'provenance', '{"biography": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'),
          '[]'::jsonb
        ) || '["https://www.newadvent.org/cathen/08521b.htm","https://www.ewtn.com/catholicism/saints/joseph-of-leonessa-657","https://roman-martyrology.brandt.id.au/martyrs/02-04.html"]'::jsonb
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'SAINT'::"ChecklistContentType"
  AND content."slug" = 'saint-joseph-of-leonessa'
  AND COALESCE(content."payload"->'provenance'->>'biography', 'wikipedia') IN ('wikipedia', 'rewritten')
  AND content."payload"->>'biography' LIKE 'Joseph of Leonessa, OFM Cap., was an Italian Capuchin%';

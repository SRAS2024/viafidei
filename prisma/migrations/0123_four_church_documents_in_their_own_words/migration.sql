-- @idempotent-recoverable
--
-- Four Church documents told in the editors' own words, from the documents themselves.
--
-- WHY: Maximum illud, Vehementer Nos, Munificentissimus Deus and Divinum illud munus were
-- live with summaries quoted word for word from Wikipedia (each page ended "Text from
-- Wikipedia (...), CC BY-SA 4.0", and list cards showed the same words with no credit), and
-- their "Read the full document" buttons opened http://w2.vatican.va copies in Italian or
-- Portuguese. Each summary is now new text written from the English text on vatican.va,
-- saying only what the document says of itself (date, addressees, teaching, decrees);
-- claims found only in the Wikipedia text are gone (for Munificentissimus Deus, that it was
-- the only ex cathedra definition since the First Vatican Council). The full-text button
-- opens the English https page the summary was written from.
--
-- src/lib/content-shared/original-texts/church-documents.ts is the record of each text and
-- its source; tests/db/original-document-summaries-migration.test.ts keeps the two equal.
-- provenance.summary "original" ends the Wikipedia credit line; the Wikipedia article
-- leaves the citations; the Wikidata entity stays (the import matches on it).
-- The version goes up by one, so the app API's change feed and ETags see the change.
--
-- Deploy safety: four targeted updates, no schema change. Safe to run again: each row
-- changes only while it still holds the Wikipedia summary (provenance "wikipedia", or none as
-- the import wrote them, and the article's opening words); afterwards the guard no longer matches.
SET LOCAL lock_timeout = '5s';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'summary', 'Benedict XV''s apostolic letter of 30 November 1919 on spreading the faith throughout the world. Recalling Christ''s command to preach the Gospel to all creation, the Pope speaks first to the bishops and other heads of the missions, then to the missionaries themselves. Every mission, he insists, must form a thoroughly educated clergy drawn from its own people, because the Church is a stranger to no nation. Missionaries are never to serve the ambitions of the country they came from in place of the Gospel, and must learn to speak the language of the people they serve. He commends to all Catholics the Society for the Propagation of the Faith and the Association of the Holy Childhood.'::text,
        'canonicalUrl', 'https://www.vatican.va/content/benedict-xv/en/apost_letters/documents/hf_ben-xv_apl_19191130_maximum-illud.html'::text,
        'provenance', '{"summary": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'
             AND (cited #>> '{}') <> 'https://www.vatican.va/content/benedict-xv/en/apost_letters/documents/hf_ben-xv_apl_19191130_maximum-illud.html'),
          '[]'::jsonb
        ) || jsonb_build_array('https://www.vatican.va/content/benedict-xv/en/apost_letters/documents/hf_ben-xv_apl_19191130_maximum-illud.html'::text)
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'CHURCH_DOCUMENT'::"ChecklistContentType"
  AND content."slug" = 'maximum-illud'
  AND COALESCE(content."payload"->'provenance'->>'summary', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'summary' LIKE 'Maximum illud is an apostolic letter issued by Pope Benedict XV%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'summary', 'Pius X''s encyclical of 11 February 1906 to the bishops, clergy and people of France, written just after the French law separating Church and State. The Pope rejects as false the thesis that Church and State ought to be kept apart, since society, and not only each person in private, owes God public and social worship. He protests that France ended its Concordat with the Holy See by its own act and without notice; that the law gives the oversight of worship to associations of lay people instead of to the bishops; and that it takes from the Church property given for worship, for the dead, for schools and for works of charity. By his apostolic authority he reproves and condemns the law.'::text,
        'canonicalUrl', 'https://www.vatican.va/content/pius-x/en/encyclicals/documents/hf_p-x_enc_11021906_vehementer-nos.html'::text,
        'provenance', '{"summary": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'
             AND (cited #>> '{}') <> 'https://www.vatican.va/content/pius-x/en/encyclicals/documents/hf_p-x_enc_11021906_vehementer-nos.html'),
          '[]'::jsonb
        ) || jsonb_build_array('https://www.vatican.va/content/pius-x/en/encyclicals/documents/hf_p-x_enc_11021906_vehementer-nos.html'::text)
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'CHURCH_DOCUMENT'::"ChecklistContentType"
  AND content."slug" = 'vehementer-nos'
  AND COALESCE(content."payload"->'provenance'->>'summary', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'summary' LIKE 'Vehementer Nos was a papal encyclical promulgated by Pope Pius X%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'summary', 'Pius XII''s apostolic constitution of 1 November 1950, All Saints'' Day of the Holy Year. The Pope traces the Church''s belief in Mary''s bodily Assumption through the centuries and recalls the many petitions for its definition from the faithful and from bishops throughout the world. He shows how closely this privilege is bound to her Immaculate Conception, defined by Pius IX. Then, by the authority of Christ, of the Apostles Peter and Paul, and by his own authority, he defines as a dogma revealed by God that the Immaculate Mother of God, the ever Virgin Mary, having completed the course of her earthly life, was assumed body and soul into heavenly glory.'::text,
        'canonicalUrl', 'https://www.vatican.va/content/pius-xii/en/apost_constitutions/documents/hf_p-xii_apc_19501101_munificentissimus-deus.html'::text,
        'provenance', '{"summary": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'
             AND (cited #>> '{}') <> 'https://www.vatican.va/content/pius-xii/en/apost_constitutions/documents/hf_p-xii_apc_19501101_munificentissimus-deus.html'),
          '[]'::jsonb
        ) || jsonb_build_array('https://www.vatican.va/content/pius-xii/en/apost_constitutions/documents/hf_p-xii_apc_19501101_munificentissimus-deus.html'::text)
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'CHURCH_DOCUMENT'::"ChecklistContentType"
  AND content."slug" = 'munificentissimus-deus'
  AND COALESCE(content."payload"->'provenance'->>'summary', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'summary' LIKE 'Munificentissimus Deus is an apostolic constitution published in 1950%';

UPDATE "PublishedContent" AS content
SET "payload" = (content."payload" - 'provenance')
      || jsonb_build_object(
        'summary', 'Leo XIII''s encyclical of 9 May 1897 on the Holy Spirit. Late in his life the Pope dedicates all the work of his pontificate to the Holy Spirit and sets out the Church''s teaching on Him: sent by the Father and the Son, He completes the work Christ began, gives life to the whole Church, and by grace dwells in the souls of the just as in a temple. Leo asks the faithful to pray to the Holy Spirit and call on His help, and he decrees that every year a novena be made before Pentecost in all parish churches, with indulgences for those who take part.'::text,
        'canonicalUrl', 'https://www.vatican.va/content/leo-xiii/en/encyclicals/documents/hf_l-xiii_enc_09051897_divinum-illud-munus.html'::text,
        'provenance', '{"summary": "original"}'::jsonb,
        'citations', COALESCE(
          (SELECT jsonb_agg(cited) FROM jsonb_array_elements(content."payload"->'citations') AS cited
           WHERE (cited #>> '{}') !~ 'wikipedia\.org/'
             AND (cited #>> '{}') <> 'https://www.vatican.va/content/leo-xiii/en/encyclicals/documents/hf_l-xiii_enc_09051897_divinum-illud-munus.html'),
          '[]'::jsonb
        ) || jsonb_build_array('https://www.vatican.va/content/leo-xiii/en/encyclicals/documents/hf_l-xiii_enc_09051897_divinum-illud-munus.html'::text)
      ),
    "version" = content."version" + 1,
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'CHURCH_DOCUMENT'::"ChecklistContentType"
  AND content."slug" = 'divinum-illud-munus'
  AND COALESCE(content."payload"->'provenance'->>'summary', 'wikipedia') = 'wikipedia'
  AND content."payload"->>'summary' LIKE 'Divinum illud munus is an encyclical issued by Pope Leo XIII%';

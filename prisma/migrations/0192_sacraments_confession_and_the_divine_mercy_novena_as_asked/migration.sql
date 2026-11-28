-- @idempotent-recoverable
--
-- The sacraments' preparation said for each sacrament, the Confession guide's closing words
-- offered as a choice, and the Divine Mercy Novena's days linked to their authorized text.
--
-- WHY:
--   * Every sacrament page said the same thing under "Preparation": "See the parish RCIA / OCIA office or your pastor for catechetical preparation." That sends
--     the sick, men discerning Holy Orders and engaged couples to the wrong office. Each
--     sacrament now says whom to ask: a parish priest for the Anointing (in danger of death,
--     any priest at once: CIC 1003), the pastor and the diocesan vocation director for Holy
--     Orders, the parish's marriage preparation staff well in advance for Matrimony, the parish
--     for infant Baptism, Confirmation, First Communion and first Confession, and the local
--     parish's OCIA for adults; the Eastern Churches' practice (chrismation and Communion with
--     Baptism, CCEO 695, 697; the priest's blessing of a marriage, CCEO 828, CIC 1108 §3) is
--     said where it differs. Sources are noted beside each text in
--     src/lib/checklist/knowledge/sacraments.ts.
--   * The Confession guide's step 5 ended: "When you are finished, say: 'For these and all the sins of my past life, I am sorry.'" The penitent now lets the priest
--     know and may close with "For these sins and all the sins of my life, I am truly sorry";
--     it is offered, not required, and every essential step stays.
--   * Each day of the Divine Mercy Novena links to that day's text on the Marian Fathers' own
--     site (thedivinemercy.org; each page opened on 2026-11-28 and shows its day), and the page
--     sets each day's intention apart from the prayers it prays (dayTitlesAreIntentions). The
--     Diary text is still not reproduced.
--
-- Each row now holds what the curated knowledge says, so the worker's curated sync finds
-- nothing to change; the new sentences' translations are stored by migration 0193, and the
-- old sentences' translations are keyed by the old English and no longer asked for.
--
-- The freshness marker of a changed row is cleared (the next update through the application
-- stamps it again), and the search vector follows by its trigger.
--
-- Deploy safety: short targeted updates, no schema change. Safe to run again: a row changes
-- only while it still holds exactly the old text, or (the novena) no day link yet.
SET LOCAL lock_timeout = '5s';

WITH prepared("slug", "preparation") AS (VALUES
  ('baptism', 'For an infant, the parents contact their parish, before the birth or soon after it: the parish prepares the parents and godparents and sets the date, and the Church asks that a baby be baptized within the first weeks of life. An adult, or a child old enough to be taught, who wishes to be baptized should contact the local parish about the Order of Christian Initiation of Adults (OCIA). In the Eastern Catholic Churches, infants as well are given Chrismation together with Baptism, and Holy Communion with them or as soon as each Church''s own law provides.'),
  ('confirmation', 'Catholics baptized as infants are prepared for Confirmation by their parish, at the age their diocese sets: ask at your parish. A baptized adult who was never confirmed also asks at the parish, which prepares adults for it. An adult who is not yet baptized is baptized and confirmed at the end of the Order of Christian Initiation of Adults (OCIA): contact your local parish. In the Eastern Catholic Churches, Chrismation (Confirmation) is given together with Baptism, so there is no separate preparation.'),
  ('eucharist', 'Children who have reached the age of reason are prepared by their parish for First Holy Communion, and make their first Confession before it: parents ask at the parish. An adult who is not yet Catholic receives First Communion at the end of the Order of Christian Initiation of Adults (OCIA): contact your local parish. In the Eastern Catholic Churches, Holy Communion is given with Baptism and Chrismation, as each Church''s own law provides.'),
  ('reconciliation', 'No appointment or course is needed. Examine your conscience and go to confession at the times your parish lists, or ask a priest to hear your confession; you are free to confess to any priest who has the faculty to hear confessions, even one of another rite. Children make their first Confession before First Holy Communion, prepared by their parish.'),
  ('anointing-of-the-sick', 'Ask a parish priest: call your parish, or in a hospital or care home ask for the Catholic chaplain. Ask in good time: when a serious illness begins, before a serious operation, or when the frailty of old age grows; the sacrament may be received again if the illness worsens. In danger of death, call any Catholic priest at once: every priest can anoint.'),
  ('holy-orders', 'A man who thinks he may be called to the priesthood or the permanent diaconate speaks with his pastor and contacts the diocesan vocation director (for the permanent diaconate, the diocese''s diaconate office). A man drawn to a religious order or institute speaks with that community''s vocation director. Discernment and formation take several years and are guided by the bishop or the religious superior.'),
  ('matrimony', 'Contact the parish''s marriage preparation staff, or the priest or deacon who prepares couples, well in advance and before you set a date: many dioceses ask for at least six months. The parish explains the preparation and the documents the diocese requires, such as a recent baptismal certificate. A Catholic marries before a priest or deacon, though for a marriage with a non-Catholic the bishop can dispense from this for a serious reason; in the Eastern Catholic Churches, and whenever one party is Eastern, a priest must assist and bless the marriage.')
)
UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object('preparation', prepared."preparation"),
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
FROM prepared
WHERE content."contentType" = 'SACRAMENT'::"ChecklistContentType"
  AND content."slug" = prepared."slug"
  AND content."payload"->>'preparation' = 'See the parish RCIA / OCIA office or your pastor for catechetical preparation.';

UPDATE "PublishedContent" AS content
SET "payload" = jsonb_set(content."payload", '{steps,4,body}', to_jsonb('Simply and plainly name your sins: ''I lied to my employer twice. I missed Sunday Mass three times without a serious reason. I looked at pornography, about once a week.'' Confess every mortal sin you are aware of after your examination, by kind and, as far as you can, by number; do not hide one out of shame, since a deliberately concealed mortal sin is not forgiven and the confession would need to be made again. You may also confess venial sins, which the Church strongly recommends. There is no need to excuse or explain at length. When you are finished, let the priest know; you may close with: ''For these sins and all the sins of my life, I am truly sorry.'''::text)),
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'GUIDE'::"ChecklistContentType"
  AND content."slug" = 'how-to-go-to-confession'
  AND content."payload"#>>'{steps,4,body}' = 'Simply and plainly name your sins: ''I lied to my employer twice. I missed Sunday Mass three times without a serious reason. I looked at pornography, about once a week.'' Confess every mortal sin you are aware of after your examination, by kind and, as far as you can, by number; do not hide one out of shame, since a deliberately concealed mortal sin is not forgiven and the confession would need to be made again. You may also confess venial sins, which the Church strongly recommends. There is no need to excuse or explain at length. When you are finished, say: ''For these and all the sins of my past life, I am sorry.''';

UPDATE "PublishedContent" AS content
SET "payload" = content."payload" || jsonb_build_object(
      'dayTitlesAreIntentions', true,
      'days', (
        SELECT jsonb_agg(
          day.value || jsonb_build_object('authorizedTextUrl', (ARRAY['https://thedivinemercy.org/message/devotions/novena/firstday',
    'https://thedivinemercy.org/message/devotions/novena/secondday',
    'https://thedivinemercy.org/message/devotions/novena/thirdday',
    'https://thedivinemercy.org/message/devotions/novena/fourthday',
    'https://thedivinemercy.org/message/devotions/novena/fifthday',
    'https://thedivinemercy.org/message/devotions/novena/sixthday',
    'https://thedivinemercy.org/message/devotions/novena/seventhday',
    'https://thedivinemercy.org/message/devotions/novena/eighthday',
    'https://thedivinemercy.org/message/devotions/novena/ninthday'])[day.ordinality])
          ORDER BY day.ordinality
        )
        FROM jsonb_array_elements(content."payload"->'days') WITH ORDINALITY AS day
      )
    ),
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE content."contentType" = 'NOVENA'::"ChecklistContentType"
  AND content."slug" = 'divine-mercy-novena'
  AND jsonb_array_length(content."payload"->'days') = 9
  AND content."payload"#>>'{days,0,authorizedTextUrl}' IS NULL
  AND content."payload"#>>'{days,0,title}' = 'All mankind, especially sinners'
  AND content."payload"#>>'{days,1,title}' = 'The souls of priests and religious'
  AND content."payload"#>>'{days,2,title}' = 'All devout and faithful souls'
  AND content."payload"#>>'{days,3,title}' = 'Those who do not believe in God and those who do not yet know Christ'
  AND content."payload"#>>'{days,4,title}' = 'Those who have separated themselves from the Church'
  AND content."payload"#>>'{days,5,title}' = 'The meek and humble souls and the souls of little children'
  AND content."payload"#>>'{days,6,title}' = 'Those who especially venerate and glorify God''s mercy'
  AND content."payload"#>>'{days,7,title}' = 'The souls detained in purgatory'
  AND content."payload"#>>'{days,8,title}' = 'Souls who have become lukewarm';

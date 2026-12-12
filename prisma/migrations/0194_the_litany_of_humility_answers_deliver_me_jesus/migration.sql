-- @idempotent-recoverable
--
-- The Litany of Humility's response, as the owner asked: "deliver me, Jesus."
--
-- WHY: all sixteen invocations answered "deliver me, O Jesus." The prayer already opens with
-- "O Jesus, meek and humble of heart, hear me." and its second half answers "Jesus, grant me the
-- grace to desire it.", so the response now reads "deliver me, Jesus." Nothing else in the
-- prayer changes. The curated knowledge (src/lib/checklist/knowledge/prayers/batch-1.ts) carries
-- the same words, so the worker's curated sync finds nothing to change; the page must read right
-- on the day this deploys whether or not a worker is running. The Spanish for the sixteen new
-- sentences is stored by migration 0195; the other languages show the English, as before.
--
-- The freshness marker of a changed row is cleared (the next update through the application
-- stamps it again), and the search vector follows by its trigger.
--
-- Deploy safety: one short targeted update, no schema change. The row changes only while its
-- body is exactly the old text, so it is a no-op once corrected and on any row someone has
-- edited since. Safe to run again.
SET LOCAL lock_timeout = '5s';

UPDATE "PublishedContent"
SET "payload" = jsonb_set("payload", '{body}', to_jsonb('O Jesus, meek and humble of heart, hear me.

From the desire of being esteemed, deliver me, Jesus.
From the desire of being loved, deliver me, Jesus.
From the desire of being extolled, deliver me, Jesus.
From the desire of being honored, deliver me, Jesus.
From the desire of being praised, deliver me, Jesus.
From the desire of being preferred to others, deliver me, Jesus.
From the desire of being consulted, deliver me, Jesus.
From the desire of being approved, deliver me, Jesus.
From the fear of being humiliated, deliver me, Jesus.
From the fear of being despised, deliver me, Jesus.
From the fear of suffering rebukes, deliver me, Jesus.
From the fear of being calumniated, deliver me, Jesus.
From the fear of being forgotten, deliver me, Jesus.
From the fear of being ridiculed, deliver me, Jesus.
From the fear of being wronged, deliver me, Jesus.
From the fear of being suspected, deliver me, Jesus.

That others may be loved more than I, Jesus, grant me the grace to desire it.
That others may be esteemed more than I, Jesus, grant me the grace to desire it.
That, in the opinion of the world, others may increase and I may decrease, Jesus, grant me the grace to desire it.
That others may be chosen and I set aside, Jesus, grant me the grace to desire it.
That others may be praised and I go unnoticed, Jesus, grant me the grace to desire it.
That others may be preferred to me in everything, Jesus, grant me the grace to desire it.
That others may become holier than I, provided that I may become as holy as I should, Jesus, grant me the grace to desire it.'::text)),
    "contentChecksum" = NULL,
    "updatedAt" = CURRENT_TIMESTAMP
WHERE "contentType" = 'PRAYER'::"ChecklistContentType"
  AND "slug" = 'litany-of-humility'
  AND "payload"->>'body' = 'O Jesus, meek and humble of heart, hear me.

From the desire of being esteemed, deliver me, O Jesus.
From the desire of being loved, deliver me, O Jesus.
From the desire of being extolled, deliver me, O Jesus.
From the desire of being honored, deliver me, O Jesus.
From the desire of being praised, deliver me, O Jesus.
From the desire of being preferred to others, deliver me, O Jesus.
From the desire of being consulted, deliver me, O Jesus.
From the desire of being approved, deliver me, O Jesus.
From the fear of being humiliated, deliver me, O Jesus.
From the fear of being despised, deliver me, O Jesus.
From the fear of suffering rebukes, deliver me, O Jesus.
From the fear of being calumniated, deliver me, O Jesus.
From the fear of being forgotten, deliver me, O Jesus.
From the fear of being ridiculed, deliver me, O Jesus.
From the fear of being wronged, deliver me, O Jesus.
From the fear of being suspected, deliver me, O Jesus.

That others may be loved more than I, Jesus, grant me the grace to desire it.
That others may be esteemed more than I, Jesus, grant me the grace to desire it.
That, in the opinion of the world, others may increase and I may decrease, Jesus, grant me the grace to desire it.
That others may be chosen and I set aside, Jesus, grant me the grace to desire it.
That others may be praised and I go unnoticed, Jesus, grant me the grace to desire it.
That others may be preferred to me in everything, Jesus, grant me the grace to desire it.
That others may become holier than I, provided that I may become as holy as I should, Jesus, grant me the grace to desire it.';

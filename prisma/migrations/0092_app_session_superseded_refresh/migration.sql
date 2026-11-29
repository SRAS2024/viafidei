-- @idempotent-recoverable
--
-- App sign-ins: remember the pair a refresh retry replaced.
--
-- WHY: the refresh token an app just traded keeps working once for 60 seconds, so an
-- app whose answer was lost on a bad connection can ask again. That retry replaces the
-- pair the first refresh issued. Remembering it here means that if that pair is ever
-- presented, the session is known to have two holders (a copied token) and ends,
-- instead of the real device being told only "invalid" while the copy carries on.
--
-- "regrantedAt" records when that retry happened, so each refresh allows one retry and a
-- second use of the replaced token also ends the session.
--
-- Deploy safety: two nullable columns and one unique index on "AppSession" (new in 0089,
-- empty until the apps ship), each added only if missing. lock_timeout bounds the lock.
SET LOCAL lock_timeout = '5s';

ALTER TABLE "AppSession" ADD COLUMN IF NOT EXISTS "supersededRefreshHash" TEXT;
ALTER TABLE "AppSession" ADD COLUMN IF NOT EXISTS "regrantedAt" TIMESTAMP(3);
CREATE UNIQUE INDEX IF NOT EXISTS "AppSession_supersededRefreshHash_key" ON "AppSession"("supersededRefreshHash");

-- @idempotent-recoverable
--
-- Support requests on their way to Averentium's support desk.
--
-- WHY: the Support page and the apps hand each request to Via Fidei, which signs it and
-- sends it to the desk (Help's POST /api/support/viafidei). When the desk cannot be
-- reached the request waits here and is sent again every few minutes, so nothing a
-- person sends is lost. A row is deleted the moment the desk accepts it; the body is
-- encrypted at rest. Account deletion also queues its "erase my support conversations"
-- call here when the desk is unreachable.
--
-- Deploy safety: a new, empty table and two indexes on it, each created only if missing,
-- so a retried deploy cannot fail. No existing table is touched.
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS "SupportOutbox" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "payload" TEXT NOT NULL,
    "userId" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "nextAttemptAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockedUntil" TIMESTAMP(3),
    "lastOutcome" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "SupportOutbox_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "SupportOutbox_nextAttemptAt_idx" ON "SupportOutbox"("nextAttemptAt");
CREATE INDEX IF NOT EXISTS "SupportOutbox_userId_idx" ON "SupportOutbox"("userId");

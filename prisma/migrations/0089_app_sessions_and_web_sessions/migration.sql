-- @idempotent-recoverable
--
-- Sign-ins that the server can end.
--
-- WHY: a website sign-in was a sealed cookie and nothing else, so signing out only
-- deleted the browser's copy; a copied cookie kept working for up to 14 days. From
-- now on every website sign-in is a "Session" row (the cookie carries the raw id, the
-- row only its SHA-256), and signing out deletes the row. The iOS and Android apps
-- sign in with opaque bearer tokens held the same way in "AppSession" (one row per
-- device, revocable from the account's device list, rotated on every refresh).
-- Cookies issued before this change keep working until they expire (see
-- src/lib/auth/web-session.ts), so nobody is signed out by the deploy.
--
-- Deploy safety: "Session" has no rows in production (nothing created them before);
-- two nullable columns and one index are added only if missing. "AppSession" is a new
-- empty table. lock_timeout bounds the brief locks; a retried deploy cannot fail.
SET LOCAL lock_timeout = '5s';

ALTER TABLE "Session" ADD COLUMN IF NOT EXISTS "lastSeenAt" TIMESTAMP(3);
ALTER TABLE "Session" ADD COLUMN IF NOT EXISTS "deviceLabel" TEXT;
CREATE INDEX IF NOT EXISTS "Session_expiresAt_idx" ON "Session"("expiresAt");

CREATE TABLE IF NOT EXISTS "AppSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "accessTokenHash" TEXT NOT NULL,
    "accessExpiresAt" TIMESTAMP(3) NOT NULL,
    "refreshTokenHash" TEXT NOT NULL,
    "refreshExpiresAt" TIMESTAMP(3) NOT NULL,
    "previousRefreshHash" TEXT,
    "rotatedAt" TIMESTAMP(3),
    "deviceName" TEXT NOT NULL,
    "platform" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AppSession_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "AppSession_accessTokenHash_key" ON "AppSession"("accessTokenHash");
CREATE UNIQUE INDEX IF NOT EXISTS "AppSession_refreshTokenHash_key" ON "AppSession"("refreshTokenHash");
CREATE UNIQUE INDEX IF NOT EXISTS "AppSession_previousRefreshHash_key" ON "AppSession"("previousRefreshHash");
CREATE INDEX IF NOT EXISTS "AppSession_userId_idx" ON "AppSession"("userId");
CREATE INDEX IF NOT EXISTS "AppSession_refreshExpiresAt_idx" ON "AppSession"("refreshExpiresAt");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'AppSession_userId_fkey') THEN
    ALTER TABLE "AppSession" ADD CONSTRAINT "AppSession_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

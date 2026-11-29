-- @idempotent-recoverable
--
-- Devices an account has signed in from.
--
-- WHY: sign-in attempts at one account are limited across every connection together,
-- so a guessing run shared out over many addresses stops. Counted before the password,
-- that limit also let anyone keep a member out of their own account by sending wrong
-- passwords. Now only wrong passwords count, and when an account has had too many,
-- the browsers and app installs that have signed in to it before may still sign in.
-- Each is held here as an HMAC of its device cookie or install id, never the value.
--
-- Deploy safety: a new empty table, created only if missing, with its indexes and
-- foreign key (rows go with the account). lock_timeout bounds the brief lock on "User".
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS "KnownSignInDevice" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "deviceHash" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSignInAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "KnownSignInDevice_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "KnownSignInDevice_userId_deviceHash_key" ON "KnownSignInDevice"("userId", "deviceHash");
CREATE INDEX IF NOT EXISTS "KnownSignInDevice_lastSignInAt_idx" ON "KnownSignInDevice"("lastSignInAt");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'KnownSignInDevice_userId_fkey') THEN
    ALTER TABLE "KnownSignInDevice" ADD CONSTRAINT "KnownSignInDevice_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- @idempotent-recoverable
--
-- The member's Church and country for the liturgical calendar (calendars lane).
--
-- WHY: the Church a visitor chose lived only in a browser cookie, cleared at sign-out,
-- so it never followed a member to another device or to the apps. A member's explicit
-- choice is now kept in its own table (the api lane owns Profile). Only explicit
-- choices are stored; a NULL country means automatic (time zone or location).
--
-- Deploy safety: a new, empty table and its unique index, created only if missing.
-- Nothing existing is read or changed. Re-running is a no-op.
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS "CalendarPreference" (
  "id" TEXT NOT NULL,
  "userId" TEXT NOT NULL,
  "church" TEXT NOT NULL,
  "country" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CalendarPreference_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "CalendarPreference_userId_key" ON "CalendarPreference"("userId");

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'CalendarPreference_userId_fkey'
  ) THEN
    ALTER TABLE "CalendarPreference"
      ADD CONSTRAINT "CalendarPreference_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

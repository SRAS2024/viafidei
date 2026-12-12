-- @idempotent-recoverable
--
-- Journals with a date, and saved readings, for the apps (Via Fidei 1.3).
--
-- WHY: the apps' Journals page lists entries by a date the member chooses ("Date",
-- today by default), so "JournalEntry" gains an optional date; an entry made on the
-- website has none and is shown and sorted by the date it was created. Saved Readings
-- keeps, per member, which day's readings (date, Church, Mass, variant) they saved and
-- the title they were saved under, never the text itself.
--
-- Deploy safety: additive only. One nullable DATE column with no default (no table
-- rewrite) and its index, and a new empty table, all created only if missing. Rows of
-- the new table go with the account (ON DELETE CASCADE). lock_timeout bounds the brief
-- lock taken on "JournalEntry" and "User".
SET LOCAL lock_timeout = '5s';

ALTER TABLE "JournalEntry" ADD COLUMN IF NOT EXISTS "entryDate" DATE;
CREATE INDEX IF NOT EXISTS "JournalEntry_userId_entryDate_idx" ON "JournalEntry"("userId", "entryDate");

CREATE TABLE IF NOT EXISTS "UserSavedReading" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "church" TEXT NOT NULL,
    "mass" TEXT NOT NULL DEFAULT '',
    "variant" TEXT NOT NULL DEFAULT '',
    "title" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UserSavedReading_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "UserSavedReading_userId_date_church_mass_variant_key" ON "UserSavedReading"("userId", "date", "church", "mass", "variant");
CREATE INDEX IF NOT EXISTS "UserSavedReading_userId_createdAt_idx" ON "UserSavedReading"("userId", "createdAt");

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'UserSavedReading_userId_fkey') THEN
    ALTER TABLE "UserSavedReading" ADD CONSTRAINT "UserSavedReading_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

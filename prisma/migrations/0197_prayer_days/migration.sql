-- @idempotent-recoverable
--
-- The days a member prayed, for the apps' prayer streak (Via Fidei 1.4).
--
-- WHY: the apps show how many days in a row a member has prayed, and the streak has to
-- follow the account (a new phone, a reinstall, an iPhone and an iPad). "UserPrayerDay"
-- keeps nothing but the dates: no time, no time zone, not which prayer, and not when the
-- row was written. The app works out the number of days from them. The daily sweep
-- deletes the days of a streak whose last day is more than 60 days ago.
--
-- Deploy safety: additive only. One new empty table, created only if missing, that no
-- code serving during the deploy reads or writes. Its rows go with the account (ON DELETE
-- CASCADE). lock_timeout bounds the brief lock the foreign key takes on "User".
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS "UserPrayerDay" (
    "userId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    CONSTRAINT "UserPrayerDay_pkey" PRIMARY KEY ("userId", "date")
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'UserPrayerDay_userId_fkey') THEN
    ALTER TABLE "UserPrayerDay" ADD CONSTRAINT "UserPrayerDay_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

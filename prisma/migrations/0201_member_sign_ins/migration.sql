-- @idempotent-recoverable
--
-- Every sign-up and sign-in of a member, and the door it came through: the website, the
-- iPhone and iPad app, or the Android app.
--
-- WHY: the admin console says of each account whether it uses the website, the app or
-- both, and lists its sign-ins; and the emails offer the apps only to a member who has
-- never signed in to one ("User"."firstAppSignInAt"). "Session" and "AppSession" cannot
-- answer either: their rows are deleted at log out. A row here holds the account's id, the
-- time, the door, a few words for the device and the app's version. No network address,
-- no user agent.
--
-- Deploy safety: additive only. One new table that no code serving during the deploy
-- reads or writes, and one nullable column without a default (no table rewrite). The rows
-- go with the account (ON DELETE CASCADE), so an account deleted by the release still
-- serving takes them with it too. lock_timeout bounds the brief locks on "User".
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS "MemberSignIn" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "kind" TEXT NOT NULL,
    "door" TEXT NOT NULL,
    "deviceLabel" TEXT,
    "appVersion" TEXT,
    CONSTRAINT "MemberSignIn_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "MemberSignIn_kind_check" CHECK ("kind" IN ('sign-up', 'sign-in')),
    CONSTRAINT "MemberSignIn_door_check" CHECK ("door" IN ('website', 'ios', 'android'))
);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'MemberSignIn_userId_fkey') THEN
    ALTER TABLE "MemberSignIn" ADD CONSTRAINT "MemberSignIn_userId_fkey"
      FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "MemberSignIn_userId_at_idx" ON "MemberSignIn"("userId", "at");
CREATE INDEX IF NOT EXISTS "MemberSignIn_at_idx" ON "MemberSignIn"("at");

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "firstAppSignInAt" TIMESTAMP(3);

-- What is known of the sign-ins before this table. Each row's id is made from the record
-- it came from, so running this again adds nothing.

-- 1. The sign-up of every member. An app writes an 'app-signup' acceptance of the
--    Agreement in the same transaction as the account, so an account without one was made
--    on the website. The device is the one signed in within five minutes of it, if that
--    sign-in is still open.
INSERT INTO "MemberSignIn" ("id", "userId", "at", "kind", "door", "deviceLabel", "appVersion")
SELECT
  'signup-' || u."id",
  u."id",
  u."createdAt",
  'sign-up',
  COALESCE(a."platform", 'website'),
  CASE
    WHEN a."platform" IS NULL THEN (
      SELECT s."deviceLabel" FROM "Session" s
      WHERE s."userId" = u."id"
        AND s."createdAt" BETWEEN u."createdAt" AND u."createdAt" + INTERVAL '5 minutes'
      ORDER BY s."createdAt" LIMIT 1
    )
    ELSE (
      SELECT p."deviceName" FROM "AppSession" p
      WHERE p."userId" = u."id" AND p."platform" = a."platform"
        AND p."createdAt" BETWEEN u."createdAt" AND u."createdAt" + INTERVAL '5 minutes'
      ORDER BY p."createdAt" LIMIT 1
    )
  END,
  a."appVersion"
FROM "User" u
LEFT JOIN LATERAL (
  SELECT x."platform", x."appVersion" FROM "AgreementAcceptance" x
  WHERE x."userId" = u."id" AND x."method" = 'app-signup' AND x."platform" IN ('ios', 'android')
  ORDER BY x."acceptedAt" LIMIT 1
) a ON TRUE
WHERE u."role" = 'USER'
  AND NOT EXISTS (
    SELECT 1 FROM "MemberSignIn" m WHERE m."userId" = u."id" AND m."kind" = 'sign-up'
  )
ON CONFLICT ("id") DO NOTHING;

-- 2. The app sign-ins still open. The one made at sign-up is already counted.
INSERT INTO "MemberSignIn" ("id", "userId", "at", "kind", "door", "deviceLabel")
SELECT 'app-' || p."id", p."userId", p."createdAt", 'sign-in', p."platform", p."deviceName"
FROM "AppSession" p
WHERE p."platform" IN ('ios', 'android')
  AND NOT EXISTS (
    SELECT 1 FROM "MemberSignIn" m
    WHERE m."userId" = p."userId" AND m."door" = p."platform"
      AND m."at" BETWEEN p."createdAt" - INTERVAL '5 minutes' AND p."createdAt" + INTERVAL '1 minute'
  )
ON CONFLICT ("id") DO NOTHING;

-- 3. The website sign-ins still open, in the same way.
INSERT INTO "MemberSignIn" ("id", "userId", "at", "kind", "door", "deviceLabel")
SELECT 'web-' || s."id", s."userId", s."createdAt", 'sign-in', 'website', s."deviceLabel"
FROM "Session" s
JOIN "User" u ON u."id" = s."userId" AND u."role" = 'USER'
WHERE NOT EXISTS (
    SELECT 1 FROM "MemberSignIn" m
    WHERE m."userId" = s."userId" AND m."door" = 'website'
      AND m."at" BETWEEN s."createdAt" - INTERVAL '5 minutes' AND s."createdAt" + INTERVAL '1 minute'
  )
ON CONFLICT ("id") DO NOTHING;

-- 4. An acceptance of the Agreement made after signing in proves a sign-in by that door.
--    It adds one only where nothing above says the member had come through that door by
--    then: the acceptance may be days after the sign-in it followed.
INSERT INTO "MemberSignIn" ("id", "userId", "at", "kind", "door", "appVersion")
SELECT 'agreed-' || f."id", f."userId", f."acceptedAt", 'sign-in', f."door", f."appVersion"
FROM (
  SELECT DISTINCT ON (a."userId", a."platform")
    a."id", a."userId", a."acceptedAt", a."appVersion",
    CASE a."platform" WHEN 'web' THEN 'website' ELSE a."platform" END AS "door"
  FROM "AgreementAcceptance" a
  JOIN "User" u ON u."id" = a."userId" AND u."role" = 'USER'
  WHERE a."platform" IN ('web', 'ios', 'android')
    AND a."method" IN ('web-signin', 'app-signin')
  ORDER BY a."userId", a."platform", a."acceptedAt"
) f
WHERE NOT EXISTS (
    SELECT 1 FROM "MemberSignIn" m
    WHERE m."userId" = f."userId" AND m."door" = f."door" AND m."at" <= f."acceptedAt"
  )
ON CONFLICT ("id") DO NOTHING;

-- 5. The first time each member signed in to an app.
UPDATE "User" u
SET "firstAppSignInAt" = f."at"
FROM (
  SELECT "userId", MIN("at") AS "at" FROM "MemberSignIn"
  WHERE "door" IN ('ios', 'android') GROUP BY "userId"
) f
WHERE f."userId" = u."id" AND u."firstAppSignInAt" IS NULL;

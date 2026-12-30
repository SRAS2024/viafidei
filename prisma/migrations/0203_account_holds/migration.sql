-- @idempotent-recoverable
--
-- Accounts on hold, and the record of what admins did to a member's account.
--
--   "User"."heldAt"   when an admin put the account on hold. While it is set, no sign-in of
--                     the account works, on the website or in the apps.
--   "MemberAction"    who held, lifted, signed out, wrote to or deleted which account, when
--                     and why. It names the account by its id alone and has no foreign key,
--                     so what was done to an account stays after the account is deleted; the
--                     note, which may name somebody, is cleared then.
--
-- A record of what was done is worth something only when it cannot be tidied up afterwards,
-- so a trigger refuses every delete and every change except clearing a note.
--
-- Deploy safety: additive only. One nullable column without a default (no table rewrite)
-- and one new, empty table, both unknown to the release still serving, which goes on
-- signing members in while no account is held. lock_timeout bounds the brief lock on "User".
SET LOCAL lock_timeout = '5s';

ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "heldAt" TIMESTAMP(3);

CREATE TABLE IF NOT EXISTS "MemberAction" (
    "id" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "userId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "reason" TEXT,
    "note" TEXT,
    "adminId" TEXT NOT NULL,
    "adminName" TEXT NOT NULL,
    CONSTRAINT "MemberAction_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "MemberAction_kind_check" CHECK ("kind" IN (
      'held', 'lifted', 'signed-out', 'session-ended', 'reset-link', 'note', 'deleted'
    ))
);

CREATE INDEX IF NOT EXISTS "MemberAction_userId_at_idx" ON "MemberAction"("userId", "at");
CREATE INDEX IF NOT EXISTS "MemberAction_at_idx" ON "MemberAction"("at");

DO $guard$
BEGIN
  EXECUTE $fn$
    CREATE OR REPLACE FUNCTION "member_action_guard"() RETURNS trigger
    LANGUAGE plpgsql AS $body$
    BEGIN
      IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'MemberAction rows are kept';
      END IF;
      IF NEW."note" IS NOT NULL
         OR NEW."id" IS DISTINCT FROM OLD."id"
         OR NEW."at" IS DISTINCT FROM OLD."at"
         OR NEW."userId" IS DISTINCT FROM OLD."userId"
         OR NEW."kind" IS DISTINCT FROM OLD."kind"
         OR NEW."reason" IS DISTINCT FROM OLD."reason"
         OR NEW."adminId" IS DISTINCT FROM OLD."adminId"
         OR NEW."adminName" IS DISTINCT FROM OLD."adminName" THEN
        RAISE EXCEPTION 'MemberAction rows cannot be changed, except to clear a note';
      END IF;
      RETURN NEW;
    END;
    $body$
  $fn$;
  EXECUTE 'DROP TRIGGER IF EXISTS "MemberAction_guard" ON "MemberAction"';
  EXECUTE 'CREATE TRIGGER "MemberAction_guard" BEFORE UPDATE OR DELETE ON "MemberAction" '
    || 'FOR EACH ROW EXECUTE FUNCTION "member_action_guard"()';
EXCEPTION
  WHEN insufficient_privilege THEN
    RAISE NOTICE 'member action guard not created (%: %); the code keeps the rows add-only',
      SQLSTATE, SQLERRM;
END $guard$;

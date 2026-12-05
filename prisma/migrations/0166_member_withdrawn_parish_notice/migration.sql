-- @idempotent-recoverable
--
-- A member's withdrawn parish is remembered until they choose another or dismiss the notice.
--
-- WHY: /api/v1/me/settings tells a member "Your parish, <name>, is no longer listed" while
-- their my parish points at a parish withdrawn on official evidence. The apps echo
-- `myParish: null` back on any later settings change, which cleared my parish and with it the
-- notice, before a build that can show it had read it (review of edb5eb19). The withdrawn
-- parish's id is kept here instead, so the notice survives until the member picks a parish
-- or dismisses it (PATCH myParishWithdrawn: null).
--
-- Deploy safety: one nullable column, added only if missing; no row is read or written.
SET LOCAL lock_timeout = '5s';

ALTER TABLE "Profile" ADD COLUMN IF NOT EXISTS "withdrawnParishId" TEXT;

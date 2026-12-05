-- @idempotent-recoverable
--
-- A six-digit code beside every email-verification link.
--
-- WHY: the email a member gets at sign-up (and on "Resend") carries a "Verify email"
-- button and, under it, a six-digit code to type on the website or in the apps, so an
-- email read on another device still verifies. The code lives exactly as long as the
-- link (24 hours) and on the same row.
--
-- "codeHash" holds only a keyed HMAC of the code (the key derives from SESSION_SECRET,
-- the row's token hash salts it), never the code: a table dump cannot be tried against
-- the million possible codes without the server's secret. "codeAttempts" counts the
-- tries at the code; after five the code stops working, the link does not.
--
-- Deploy safety: two nullable columns, no default, no rewrite, no row written; each is
-- added only if missing. Rows from before this migration keep NULL and are links only.
-- lock_timeout bounds the brief lock on "EmailVerificationToken".
SET LOCAL lock_timeout = '5s';

ALTER TABLE "EmailVerificationToken" ADD COLUMN IF NOT EXISTS "codeHash" TEXT;
ALTER TABLE "EmailVerificationToken" ADD COLUMN IF NOT EXISTS "codeAttempts" INTEGER;

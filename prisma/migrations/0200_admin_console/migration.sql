-- @idempotent-recoverable
--
-- The admin console's own people. Until now the console had one administrator, the
-- environment credential, and everything it recorded named a username.
--
--   AdminUser                 the people the Super Admin adds: Admins and Support Admins.
--                             The Super Admin is ADMIN_EMAIL / ADMIN_PASSWORD and is never
--                             a row here.
--   AdminAccessToken          an invitation or a password reset: one use, 24 hours, and
--                             only the SHA-256 of the link's secret.
--   AdminSupportAvailability  who is taking support tickets, by admin id ('super' for the
--                             Super Admin, who has no row in AdminUser).
--   AdminSession              gains whose session it is, a tag of the credential it was
--                             opened with (so a changed password ends it), and a short
--                             device name for "Where you are signed in".
--
-- Safe while the release before this one still serves: new tables, and nullable columns
-- the old release never names. A session row without "adminId" is one the old release
-- opened, and belongs to the Super Admin.
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS "AdminUser" (
    "id" TEXT NOT NULL,
    "firstName" TEXT NOT NULL,
    "lastName" TEXT NOT NULL,
    "email" TEXT,
    "formerEmail" TEXT,
    "role" TEXT NOT NULL,
    "passwordHash" TEXT,
    "passwordChangedAt" TIMESTAMP(3),
    "acceptedAt" TIMESTAMP(3),
    "disabledAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),
    "lastSignInAt" TIMESTAMP(3),
    "createdBy" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminUser_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AdminUser_role_check" CHECK ("role" IN ('ADMIN', 'SUPPORT')),
    CONSTRAINT "AdminUser_email_check" CHECK ("email" = lower("email"))
);

-- Null once an admin is deleted, which frees the address for somebody new.
CREATE UNIQUE INDEX IF NOT EXISTS "AdminUser_email_key" ON "AdminUser"("email");

CREATE TABLE IF NOT EXISTS "AdminAccessToken" (
    "id" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminAccessToken_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AdminAccessToken_kind_check" CHECK ("kind" IN ('INVITE', 'RESET')),
    CONSTRAINT "AdminAccessToken_adminId_fkey" FOREIGN KEY ("adminId")
        REFERENCES "AdminUser"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "AdminAccessToken_tokenHash_key" ON "AdminAccessToken"("tokenHash");
CREATE INDEX IF NOT EXISTS "AdminAccessToken_adminId_idx" ON "AdminAccessToken"("adminId");

CREATE TABLE IF NOT EXISTS "AdminSupportAvailability" (
    "adminId" TEXT NOT NULL,
    "available" BOOLEAN NOT NULL DEFAULT true,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminSupportAvailability_pkey" PRIMARY KEY ("adminId")
);

ALTER TABLE "AdminSession" ADD COLUMN IF NOT EXISTS "adminId" TEXT;
ALTER TABLE "AdminSession" ADD COLUMN IF NOT EXISTS "credentialTag" TEXT;
ALTER TABLE "AdminSession" ADD COLUMN IF NOT EXISTS "deviceLabel" TEXT;
-- A small table (dead rows are deleted after a week), so this takes moments.
CREATE INDEX IF NOT EXISTS "AdminSession_adminId_idx" ON "AdminSession"("adminId");

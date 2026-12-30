-- @idempotent-recoverable
--
-- Via Fidei's own support desk (docs/support.md).
--
-- WHY: requests were answered in Averentium's console, in its database. The desk is Via
-- Fidei's own now, at etviafidei.com/admin/support, and so are its tickets.
--
-- Deploy safety: new tables, indexes and two counters only, each created only if missing, so
-- a retried deploy cannot fail. The release before this one reads none of them and goes on
-- sending its requests to the old console, whose tickets are copied here afterwards
-- (scripts/support/import-console-tickets.ts). Until that copy has run, new requests wait in
-- SupportOutbox: that is what the "SupportDesk" row at the end is for.
SET LOCAL lock_timeout = '5s';

CREATE TABLE IF NOT EXISTS "SupportTicket" (
    "id" TEXT NOT NULL,
    "number" INTEGER,
    "status" TEXT NOT NULL DEFAULT 'active',
    "channel" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "requesterName" TEXT NOT NULL,
    "requesterEmail" TEXT NOT NULL,
    "locale" TEXT NOT NULL DEFAULT 'en',
    "memberId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "lastCustomerAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastReplyAt" TIMESTAMP(3),
    "escalatedAt" TIMESTAMP(3),
    "escalatedBy" TEXT,
    "closedAt" TIMESTAMP(3),
    "closedBy" TEXT,
    "assigneeId" TEXT,
    "assigneeName" TEXT,
    "assignedAt" TIMESTAMP(3),
    "assignedById" TEXT,
    "assignedByName" TEXT,
    "spamAt" TIMESTAMP(3),
    "spamBy" TEXT,
    "spamNumber" INTEGER,

    CONSTRAINT "SupportTicket_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SupportItem" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "eventKind" TEXT,
    "eventFrom" TEXT,
    "eventTo" TEXT,
    "authorId" TEXT,
    "authorName" TEXT NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "messageId" TEXT,
    "references" TEXT,
    "sentMessageId" TEXT,
    "fromAddress" TEXT,
    "toAddress" TEXT,
    "delivery" TEXT,
    "deliveryAt" TIMESTAMP(3),
    "resendId" TEXT,
    "receivedFiles" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "editedAt" TIMESTAMP(3),
    "editedByName" TEXT,
    "deletedAt" TIMESTAMP(3),
    "deletedByName" TEXT,

    CONSTRAINT "SupportItem_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SupportItemRevision" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "editedAt" TIMESTAMP(3) NOT NULL,
    "editedById" TEXT NOT NULL,
    "editedByName" TEXT NOT NULL,

    CONSTRAINT "SupportItemRevision_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SupportDraft" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupportDraft_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SupportAttachment" (
    "id" TEXT NOT NULL,
    "ticketId" TEXT NOT NULL,
    "draftId" TEXT,
    "itemId" TEXT,
    "filename" TEXT NOT NULL,
    "contentType" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "sha256" TEXT NOT NULL,
    "data" BYTEA NOT NULL,
    "uploadedById" TEXT NOT NULL,
    "uploadedByName" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupportAttachment_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SupportFreedNumber" (
    "number" INTEGER NOT NULL,
    "freedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupportFreedNumber_pkey" PRIMARY KEY ("number")
);

CREATE TABLE IF NOT EXISTS "SupportBlockedContact" (
    "ticketId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "blockedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "blockedBy" TEXT NOT NULL,

    CONSTRAINT "SupportBlockedContact_pkey" PRIMARY KEY ("ticketId","kind")
);

CREATE TABLE IF NOT EXISTS "SupportClaim" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "claimedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),
    "outcome" TEXT,

    CONSTRAINT "SupportClaim_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "SupportAvailability" (
    "adminId" TEXT NOT NULL,
    "available" BOOLEAN NOT NULL DEFAULT true,
    "lastAssignedAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SupportAvailability_pkey" PRIMARY KEY ("adminId")
);

CREATE TABLE IF NOT EXISTS "SupportDesk" (
    "id" TEXT NOT NULL DEFAULT 'desk',
    "openedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SupportDesk_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SupportTicket_number_key" ON "SupportTicket"("number");

CREATE UNIQUE INDEX IF NOT EXISTS "SupportTicket_spamNumber_key" ON "SupportTicket"("spamNumber");

CREATE INDEX IF NOT EXISTS "SupportTicket_status_lastCustomerAt_idx" ON "SupportTicket"("status", "lastCustomerAt");

CREATE INDEX IF NOT EXISTS "SupportTicket_assigneeId_status_idx" ON "SupportTicket"("assigneeId", "status");

CREATE INDEX IF NOT EXISTS "SupportTicket_memberId_idx" ON "SupportTicket"("memberId");

CREATE INDEX IF NOT EXISTS "SupportTicket_updatedAt_idx" ON "SupportTicket"("updatedAt");

CREATE INDEX IF NOT EXISTS "SupportTicket_spamAt_idx" ON "SupportTicket"("spamAt");

CREATE INDEX IF NOT EXISTS "SupportItem_ticketId_createdAt_idx" ON "SupportItem"("ticketId", "createdAt");

CREATE INDEX IF NOT EXISTS "SupportItem_messageId_idx" ON "SupportItem"("messageId");

CREATE INDEX IF NOT EXISTS "SupportItem_sentMessageId_idx" ON "SupportItem"("sentMessageId");

CREATE INDEX IF NOT EXISTS "SupportItemRevision_itemId_idx" ON "SupportItemRevision"("itemId");

CREATE UNIQUE INDEX IF NOT EXISTS "SupportDraft_ticketId_adminId_kind_key" ON "SupportDraft"("ticketId", "adminId", "kind");

CREATE INDEX IF NOT EXISTS "SupportAttachment_ticketId_idx" ON "SupportAttachment"("ticketId");

CREATE INDEX IF NOT EXISTS "SupportAttachment_draftId_idx" ON "SupportAttachment"("draftId");

CREATE INDEX IF NOT EXISTS "SupportAttachment_itemId_idx" ON "SupportAttachment"("itemId");

CREATE INDEX IF NOT EXISTS "SupportBlockedContact_kind_value_idx" ON "SupportBlockedContact"("kind", "value");

CREATE INDEX IF NOT EXISTS "SupportClaim_receivedAt_idx" ON "SupportClaim"("receivedAt");

DO $$ BEGIN
    ALTER TABLE "SupportItem" ADD CONSTRAINT "SupportItem_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "SupportTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    ALTER TABLE "SupportItemRevision" ADD CONSTRAINT "SupportItemRevision_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "SupportItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    ALTER TABLE "SupportDraft" ADD CONSTRAINT "SupportDraft_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "SupportTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    ALTER TABLE "SupportAttachment" ADD CONSTRAINT "SupportAttachment_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "SupportTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    ALTER TABLE "SupportAttachment" ADD CONSTRAINT "SupportAttachment_draftId_fkey" FOREIGN KEY ("draftId") REFERENCES "SupportDraft"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    ALTER TABLE "SupportAttachment" ADD CONSTRAINT "SupportAttachment_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "SupportItem"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    ALTER TABLE "SupportBlockedContact" ADD CONSTRAINT "SupportBlockedContact_ticketId_fkey" FOREIGN KEY ("ticketId") REFERENCES "SupportTicket"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- A ticket has its own number or, in Spam, a Spam number: never both and never neither.
DO $$ BEGIN
    ALTER TABLE "SupportTicket" ADD CONSTRAINT "SupportTicket_number_or_spam" CHECK (
        ("spamAt" IS NULL AND "spamNumber" IS NULL AND "number" IS NOT NULL)
        OR ("spamAt" IS NOT NULL AND "spamNumber" IS NOT NULL AND "number" IS NULL)
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- The two counts. The copy of the old console's tickets moves them past its last numbers.
CREATE SEQUENCE IF NOT EXISTS "SupportTicket_number_seq" AS INTEGER;
CREATE SEQUENCE IF NOT EXISTS "SupportTicket_spamNumber_seq" AS INTEGER;

-- A site with no members yet has no old tickets to wait for: its desk is open from the start.
INSERT INTO "SupportDesk" ("id")
SELECT 'desk' WHERE NOT EXISTS (SELECT 1 FROM "User")
ON CONFLICT ("id") DO NOTHING;

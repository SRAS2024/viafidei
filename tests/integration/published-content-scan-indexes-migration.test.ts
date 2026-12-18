// Integration: migration 0199 (prisma/migrations/0199_published_content_scan_indexes) builds
// its indexes and sets its autovacuum settings only when they are missing. Production had
// them before the deploy, and a CREATE INDEX IF NOT EXISTS that finds its index still takes
// a SHARE lock on the table before it looks: one write held open for the lock timeout would
// fail the deploy's migration, and a migration recorded as failed also stops the old
// container from starting again. Against a real Postgres that has run the migration, the
// file's block must finish while a write holds PublishedContent, where the bare statement
// waits for that write and times out.
//
// Runs under VITEST_INTEGRATION=1 against an isolated test database (tests/setup.integration.ts).

import { readFileSync } from "node:fs";
import { join } from "node:path";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { prisma } from "@/lib/db/client";

const PREFIX = "integration-scan-indexes-migration";
const SQL = readFileSync(
  join(
    process.cwd(),
    "prisma",
    "migrations",
    "0199_published_content_scan_indexes",
    "migration.sql",
  ),
  "utf8",
);
/** The file's one DO block (without its semicolon): every statement that touches a table. */
const BLOCK = SQL.match(/^DO \$\$[\s\S]*?^END \$\$(?=;$)/m)?.[0] ?? "";

let id = "";

const cleanUp = () =>
  prisma.publishedContent.deleteMany({ where: { checklistItemId: { startsWith: PREFIX } } });

beforeAll(async () => {
  await cleanUp();
  ({ id } = await prisma.publishedContent.create({
    data: {
      checklistItemId: `${PREFIX}-1`,
      contentType: "PARISH",
      slug: `${PREFIX}-1`,
      title: "Holy Family",
      payload: {},
      authorityLevel: "DIOCESAN",
      isPublished: true,
      publishedAt: new Date(),
    },
    select: { id: true },
  }));
});

afterAll(cleanUp);

/** Runs one statement in a transaction that waits at most half a second for any lock. */
const underLockTimeout = (statement: string) =>
  prisma.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SET LOCAL lock_timeout = '500ms'`);
    await tx.$executeRawUnsafe(statement);
  });

describe("migration 0199 over a database that already has its indexes and settings", () => {
  it("takes no lock on the table, so a write held open cannot fail the deploy", async () => {
    expect(BLOCK).toContain('CREATE INDEX IF NOT EXISTS "PublishedContent_type_pub_id_cover_idx"');
    let release = () => {};
    const released = new Promise<void>((resolve) => (release = resolve));
    let holding = () => {};
    const held = new Promise<void>((resolve) => (holding = resolve));
    const writer = prisma.$transaction(
      async (tx) => {
        await tx.$executeRaw`UPDATE "PublishedContent" SET "updatedAt" = "updatedAt" WHERE "id" = ${id}`;
        holding();
        await released;
      },
      { timeout: 30_000 },
    );
    await held;
    try {
      // The bare statement waits for the open write and gives up.
      await expect(
        underLockTimeout(
          'CREATE INDEX IF NOT EXISTS "PublishedContent_type_pub_id_cover_idx" ON "PublishedContent" ("contentType", "isPublished", "id") INCLUDE ("slug", "updatedAt")',
        ),
      ).rejects.toThrow(/lock timeout|55P03/);
      // The file's block finds everything in place and finishes at once.
      await underLockTimeout(BLOCK);
    } finally {
      release();
      await writer;
    }
  });
});

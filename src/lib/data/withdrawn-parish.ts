/**
 * Profile."withdrawnParishId" (migration 0166) through raw SQL: a member's withdrawn parish,
 * kept for the "no longer listed" notice. Read and written here rather than through the
 * Prisma model so this code does not depend on a regenerated client (the worktrees share
 * node_modules with the live worker; see the lane notes).
 */
import { prisma } from "@/lib/db";

export async function getWithdrawnParishId(userId: string): Promise<string | null> {
  const rows = await prisma.$queryRaw<
    Array<{ id: string | null }>
  >`SELECT "withdrawnParishId" AS id FROM "Profile" WHERE "userId" = ${userId}`.catch(() => []);
  return rows[0]?.id ?? null;
}

export async function setWithdrawnParishId(userId: string, id: string | null): Promise<void> {
  await prisma.$executeRaw`UPDATE "Profile" SET "withdrawnParishId" = ${id} WHERE "userId" = ${userId}`;
}

/** A merge: members whose notice named `fromId` (and who chose no parish since) get the parish kept. */
export async function moveWithdrawnParish(
  db: { $executeRaw: typeof prisma.$executeRaw },
  fromId: string,
  toId: string,
  toSlug: string,
): Promise<void> {
  await db.$executeRaw`UPDATE "Profile" SET "withdrawnParishId" = NULL, "myParishId" = ${toId}, "myParishSlug" = ${toSlug}
    WHERE "withdrawnParishId" = ${fromId} AND "myParishId" IS NULL`;
}

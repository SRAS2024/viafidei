import type { Prisma } from "@prisma/client";

import { prisma } from "../db/client";
import { SUPER_ADMIN_ID } from "./identity";

/**
 * Who is taking support tickets. Kept by admin id in its own table because the Super Admin,
 * who takes tickets too, has no AdminUser row. Nobody has a row until they change it:
 * no row means available. The support desk hands tickets only to the ids this returns.
 */

type Db = Pick<Prisma.TransactionClient, "adminUser" | "adminSupportAvailability">;

export async function isAvailable(adminId: string, db: Db = prisma): Promise<boolean> {
  const row = await db.adminSupportAvailability.findUnique({ where: { adminId } });
  return row?.available ?? true;
}

export async function setAvailable(
  adminId: string,
  available: boolean,
  db: Db = prisma,
): Promise<void> {
  const changedAt = new Date();
  await db.adminSupportAvailability.upsert({
    where: { adminId },
    create: { adminId, available, changedAt },
    update: { available, changedAt },
  });
}

/** Everybody who can sign in and has not turned tickets off, the Super Admin included. */
export async function availableAdminIds(db: Db = prisma): Promise<string[]> {
  const [people, away] = await Promise.all([
    db.adminUser.findMany({
      where: { deletedAt: null, disabledAt: null, passwordHash: { not: null } },
      select: { id: true },
      orderBy: { createdAt: "asc" },
    }),
    db.adminSupportAvailability.findMany({
      where: { available: false },
      select: { adminId: true },
    }),
  ]);
  const off = new Set(away.map((row) => row.adminId));
  return [SUPER_ADMIN_ID, ...people.map((person) => person.id)].filter((id) => !off.has(id));
}

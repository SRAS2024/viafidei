import { prisma } from "../db/client";
import type { Prisma } from "@prisma/client";

/** Newest first; the id settles rows written in the same moment, so no page loses one. */
const NEWEST_FIRST = [
  { createdAt: "desc" },
  { id: "desc" },
] satisfies Prisma.AdminAuditLogOrderByWithRelationInput[];

export function listRecentAuditLogs(take = 100) {
  return prisma.adminAuditLog.findMany({ orderBy: NEWEST_FIRST, take });
}

export type AuditFilter = {
  entityType?: string;
  entityId?: string;
  actor?: string;
  action?: string;
  take?: number;
  /** The last row of the page before. */
  cursor?: string;
};

export async function listAuditLogs(filter: AuditFilter = {}) {
  const where: Prisma.AdminAuditLogWhereInput = {};
  if (filter.entityType) where.entityType = filter.entityType;
  if (filter.entityId) where.entityId = filter.entityId;
  if (filter.actor) where.actorUsername = filter.actor;
  if (filter.action) where.action = { contains: filter.action };
  const take = Math.min(Math.max(filter.take ?? 50, 1), 200);

  const found = await prisma.adminAuditLog.findMany({
    where,
    orderBy: NEWEST_FIRST,
    take: take + 1,
    ...(filter.cursor ? { cursor: { id: filter.cursor }, skip: 1 } : {}),
  });
  const items = found.slice(0, take);
  return { items, nextCursor: found.length > take ? items.at(-1)!.id : null };
}

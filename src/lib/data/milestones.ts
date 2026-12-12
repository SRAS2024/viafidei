import type { MilestoneTier, Prisma } from "@prisma/client";

import { prisma } from "../db/client";
import { isUniqueViolation } from "../db/errors";
import { accountGone } from "../db/member";
import { couldBeId } from "../db/row-id";

/** A member's milestones: sacraments, spiritual, then personal, the newest of each first. */
export const MILESTONE_ORDER = [
  { tier: "asc" },
  { createdAt: "desc" },
  { id: "desc" },
] satisfies Prisma.MilestoneOrderByWithRelationInput[];

export function listMilestones(userId: string, tier?: MilestoneTier) {
  return prisma.milestone.findMany({
    where: { userId, ...(tier ? { tier } : {}) },
    orderBy: MILESTONE_ORDER,
  });
}

export async function pageOfMilestones(userId: string, page: { take: number; skip: number }) {
  const [milestones, total] = await Promise.all([
    prisma.milestone.findMany({
      where: { userId },
      orderBy: MILESTONE_ORDER,
      take: page.take,
      skip: page.skip,
    }),
    prisma.milestone.count({ where: { userId } }),
  ]);
  return { milestones, total };
}

export type CreateMilestoneInput = {
  userId: string;
  tier: MilestoneTier;
  slug: string;
  title: string;
  description?: string | null;
};

/** Enough tries for a milestone that others keep recording and removing at the same moment. */
const RECORD_TRIES = 3;

/**
 * Record a milestone, once for each slug. Recording it again, a moment later or at the same
 * moment, answers `duplicate` with the one that is there. One that was there and has just
 * been removed is recorded anew, as it was asked.
 */
export async function createMilestone(input: CreateMilestoneInput) {
  for (let attempt = 1; ; attempt += 1) {
    const milestone = await prisma.milestone.findUnique({
      where: { userId_slug: { userId: input.userId, slug: input.slug } },
    });
    if (milestone) return { ok: false as const, reason: "duplicate" as const, milestone };
    try {
      const recorded = await prisma.milestone
        .create({
          data: {
            userId: input.userId,
            tier: input.tier,
            slug: input.slug,
            title: input.title,
            description: input.description ?? null,
          },
        })
        .catch(accountGone);
      return { ok: true as const, milestone: recorded };
    } catch (error) {
      if (!isUniqueViolation(error) || attempt === RECORD_TRIES) throw error;
    }
  }
}

export async function deleteMilestone(userId: string, milestoneId: string) {
  const milestone = couldBeId(milestoneId)
    ? await prisma.milestone.findUnique({ where: { id: milestoneId } })
    : null;
  if (!milestone) return { ok: false as const, reason: "not_found" as const };
  if (milestone.userId !== userId) return { ok: false as const, reason: "forbidden" as const };
  // deleteMany: of two deletes at once, the second finds nothing and is as done as the first.
  await prisma.milestone.deleteMany({ where: { id: milestoneId, userId } });
  return { ok: true as const };
}

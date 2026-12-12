/**
 * Milestones in the app API (docs/api-v1.md §7.12): the milestone as an app reads it, and
 * the two kinds it can record, the website's presets and the member's own.
 */
import type { Milestone, MilestoneTier } from "@prisma/client";
import { z } from "zod";

import { goalDescription, goalTitle } from "@/lib/data/goal-fields";
import { MILESTONE_PRESETS } from "@/lib/data/milestone-presets";
import type { CreateMilestoneInput } from "@/lib/data/milestones";

import { zPage, zPageSize } from "./http";

const TIER_NAMES = {
  SACRAMENT: "sacrament",
  SPIRITUAL: "spiritual",
  PERSONAL: "personal",
} as const satisfies Record<MilestoneTier, string>;

export function presentMilestone(milestone: Milestone) {
  return {
    id: milestone.id,
    tier: TIER_NAMES[milestone.tier],
    slug: milestone.slug,
    title: milestone.title,
    description: milestone.description || null,
    goalId: milestone.goalId,
    createdAt: milestone.createdAt.toISOString(),
  };
}

export const MILESTONES_QUERY = z.object({
  page: zPage.optional().default(1),
  pageSize: zPageSize(50, 100).optional().default(50),
});

/**
 * The member's own milestones are told apart by a slug the app makes once per form, so that
 * one sent again is recorded once. `goal-…` belongs to the milestones finished goals earn.
 */
const personalSlug = z
  .string({ message: "Expected text." })
  .regex(
    /^personal-[0-9A-Za-z_-]{1,100}$/,
    "Expected personal- and then 1 to 100 letters, digits, hyphens or underscores.",
  );

/**
 * A preset is named by its slug alone, and gets the website's own title; a personal
 * milestone brings its title and, if it has one, its description.
 */
export const MILESTONE_CREATE = z
  .discriminatedUnion(
    "tier",
    [
      z.object({ tier: z.enum(["sacrament", "spiritual"]), slug: z.string() }),
      z.object({
        tier: z.literal("personal"),
        slug: personalSlug,
        title: goalTitle,
        description: goalDescription.optional(),
      }),
    ],
    { error: "Expected sacrament, spiritual or personal." },
  )
  .transform((input, ctx): Omit<CreateMilestoneInput, "userId"> => {
    if (input.tier === "personal") return { ...input, tier: "PERSONAL" };
    const preset = MILESTONE_PRESETS[input.tier].find(({ slug }) => slug === input.slug);
    if (!preset) {
      ctx.addIssue({
        code: "custom",
        path: ["slug"],
        message: `Not one of the ${input.tier} milestones the website offers.`,
      });
      return z.NEVER;
    }
    return { tier: input.tier === "sacrament" ? "SACRAMENT" : "SPIRITUAL", ...preset };
  });

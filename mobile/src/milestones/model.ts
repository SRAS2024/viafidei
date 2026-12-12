/**
 * Milestones (1.4, design D5): what the app shares with the website's milestones. A member
 * records a sacrament or a spiritual milestone from the website's list, each once, or a personal
 * one in their own words; a goal they finish becomes a personal one too. A milestone can be
 * removed, never changed.
 */
import * as Crypto from "expo-crypto";

import type { MessageKey, Translate } from "@/i18n";
import { storableJournalText } from "@/journal/model";

/** The website's three kinds, in its order. */
export const MILESTONE_TIERS = ["sacrament", "spiritual", "personal"] as const;
export type MilestoneTier = (typeof MILESTONE_TIERS)[number];
export type PresetTier = Exclude<MilestoneTier, "personal">;

/** The website's limits (the server refuses more). */
export const MILESTONE_TITLE_MAX = 200;
export const MILESTONE_DESCRIPTION_MAX = 4000;

/** One milestone as the server keeps it (docs/api-v1.md §7.12). */
export type Milestone = {
  id: string;
  tier: MilestoneTier;
  /** Once per member: a preset's own, `personal-…` for the member's words, `goal-…` for a goal. */
  slug: string;
  /** A preset's title is the website's English one: the pages show `milestoneName`. */
  title: string;
  description: string | null;
  /** The finished goal it came from (null for the others, and once that goal is deleted). */
  goalId: string | null;
  createdAt: string;
};

export type MilestonePreset = {
  tier: PresetTier;
  slug: string;
  /** The title the website stores with it, in English. */
  title: string;
  /** Its name in the reader's language. */
  name: MessageKey;
};

const preset =
  (tier: PresetTier) =>
  (slug: string, title: string, name: MessageKey): MilestonePreset => ({ tier, slug, title, name });
const sacrament = preset("sacrament");
const spiritual = preset("spiritual");

/** What can be recorded with one press, in the website's order (its milestone-presets.ts). */
export const MILESTONE_PRESETS: Readonly<Record<PresetTier, readonly MilestonePreset[]>> = {
  sacrament: [
    sacrament("baptism", "Baptism", "sacrament.baptism"),
    sacrament("confirmation", "Confirmation", "sacrament.confirmation"),
    sacrament("first-communion", "First Holy Communion", "milestones.preset.first-communion"),
    sacrament("reconciliation", "First Reconciliation", "milestones.preset.reconciliation"),
    sacrament("anointing", "Anointing of the Sick", "sacrament.anointing"),
    sacrament("holy-orders", "Holy Orders", "sacrament.holyOrders"),
    sacrament("matrimony", "Matrimony", "sacrament.matrimony"),
  ],
  spiritual: [
    spiritual("pilgrimage", "Pilgrimage", "milestones.preset.pilgrimage"),
    spiritual(
      "consecration-mary",
      "Consecration to Our Lady",
      "milestones.preset.consecration-mary",
    ),
    spiritual("retreat", "Spiritual Retreat", "milestones.preset.retreat"),
    spiritual("rosary-daily", "Daily Rosary habit", "milestones.preset.rosary-daily"),
    spiritual(
      "scripture-reading",
      "Completed Scripture reading",
      "milestones.preset.scripture-reading",
    ),
    spiritual("divine-mercy", "Divine Mercy Novena", "milestones.preset.divine-mercy"),
  ],
};

/**
 * Pure and tested: the name a milestone is shown by, by the website's own rule: a preset's in the
 * reader's language, any other (and a preset's slug kept with another title) as it is kept.
 */
export function milestoneName(
  milestone: Pick<Milestone, "tier" | "slug" | "title">,
  t: Translate,
): string {
  const { tier, slug, title } = milestone;
  if (tier === "personal") return title;
  const known = MILESTONE_PRESETS[tier].find((p) => p.slug === slug && p.title === title);
  return known ? t(known.name) : title;
}

const str = (v: unknown): v is string => typeof v === "string";

/** Pure and tested: a milestone from an answer or the phone's storage, null when it is not one. */
export function milestoneFrom(x: unknown): Milestone | null {
  if (!x || typeof x !== "object") return null;
  const m = x as Record<string, unknown>;
  const tier = MILESTONE_TIERS.find((k) => k === m.tier);
  if (!tier || !str(m.id) || !m.id || !str(m.slug) || !str(m.title)) return null;
  return {
    id: m.id,
    tier,
    slug: m.slug,
    title: m.title,
    description: str(m.description) && m.description ? m.description : null,
    goalId: str(m.goalId) && m.goalId ? m.goalId : null,
    createdAt: str(m.createdAt) ? m.createdAt : "",
  };
}

const descending = (a: string, b: string): number => (a < b ? 1 : a > b ? -1 : 0);

/** Pure and tested: the server's order (by kind, the newest first), each milestone once. */
export function sortMilestones(items: readonly Milestone[]): Milestone[] {
  return [...new Map(items.map((m) => [m.id, m])).values()].sort(
    (a, b) =>
      MILESTONE_TIERS.indexOf(a.tier) - MILESTONE_TIERS.indexOf(b.tier) ||
      descending(a.createdAt, b.createdAt) ||
      descending(a.id, b.id),
  );
}

/** What the member writes for a personal milestone; an empty description means there is none. */
export type MilestoneWords = { title: string; description: string };

/** Pure and tested: the words as the server keeps them (the journal's cleaning, trimmed). */
export function storableWords(words: MilestoneWords): {
  title: string;
  description: string | null;
} {
  return {
    title: storableJournalText(words.title).trim(),
    description: storableJournalText(words.description).trim() || null,
  };
}

/** Pure and tested: whether a recorded milestone says what is written here. */
export function saysTheSame(
  milestone: Pick<Milestone, "title" | "description">,
  words: MilestoneWords,
): boolean {
  const kept = storableWords(words);
  return milestone.title === kept.title && milestone.description === kept.description;
}

/** What stops a save: a title is required, and both texts have their limits. */
export type MilestoneProblems = {
  title: "required" | "tooLong" | null;
  description: "tooLong" | null;
};

/** Pure and tested. */
export function milestoneProblems(words: MilestoneWords): MilestoneProblems {
  const { title, description } = storableWords(words);
  return {
    title: !title ? "required" : title.length > MILESTONE_TITLE_MAX ? "tooLong" : null,
    description: (description ?? "").length > MILESTONE_DESCRIPTION_MAX ? "tooLong" : null,
  };
}

/**
 * The slug of a personal milestone. It is made once for the words being written and kept with
 * them until the server has them, so a save sent again because its answer was lost finds the
 * milestone the first one made instead of making a second.
 */
export function newPersonalSlug(): string {
  const bytes = Crypto.getRandomBytes(16);
  return `personal-${Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("")}`;
}

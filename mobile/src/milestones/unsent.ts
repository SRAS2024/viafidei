/**
 * What a member recorded on this phone and the account does not have yet (1.4), and the rules
 * about it: what the phone kept of it, what is settled when the account answers, and how the page
 * shows the milestones with it. All of it is pure and tested; src/store/milestones.ts keeps it,
 * send.ts sends it.
 */
import { isText } from "@/store/stored";
import { sameWords } from "@/waiting/compare";
import { without } from "@/waiting/kept";
import type { Waits, Why } from "@/waiting/model";
import { raw, whyFrom } from "@/waiting/stored";
import { MILESTONE_TIERS, sortMilestones, type Milestone, type MilestoneWords } from "./model";

/** A milestone that waits: one of the website's presets, or a personal one. */
export type WaitingMilestone = Pick<Milestone, "tier" | "title" | "description"> & {
  /** Its slug: the account has each once, so one that is sent twice is recorded once. */
  id: string;
  /** When it was recorded here: they are sent in this order. */
  at: string;
  /** The account may have it already, in these words or in others that were written here. */
  sent: boolean;
  /** Why the account did not take it; null while nothing but the internet was in the way. */
  why: Why | null;
};

/** Where the words of a new one's form are kept. */
export const NEW_MILESTONE = "new";

export type UnsentMilestones = {
  /** A form's words that were not saved: under NEW_MILESTONE, or for the one being changed. */
  drafts: Record<string, MilestoneWords>;
  waiting: WaitingMilestone[];
  /** The slugs of those that were removed here while the account may have them. */
  gone: string[];
};

/** A milestone as this phone shows it; `waits`: the account does not have it yet. */
export type MilestoneHere = Milestone & { waits?: Waits };

const draftsFrom = (v: unknown): Record<string, MilestoneWords> =>
  Object.fromEntries(
    Object.entries(raw(v) ?? {}).flatMap(([key, x]) => {
      const { title, description } = raw(x) ?? {};
      return isText(title) && isText(description) ? [[key, { title, description }] as const] : [];
    }),
  );

const waitingFrom = (v: unknown): WaitingMilestone[] =>
  (Array.isArray(v) ? (v as unknown[]) : []).flatMap((x) => {
    const { id, tier, title, description, at, sent, why } = raw(x) ?? {};
    const kind = MILESTONE_TIERS.find((k) => k === tier);
    if (!kind || !isText(id) || !id || !isText(title)) return [];
    return [
      {
        id,
        tier: kind,
        title,
        description: isText(description) && description ? description : null,
        at: isText(at) ? at : "",
        sent: sent === true,
        why: whyFrom(why),
      },
    ];
  });

/** What was kept of it, as far as it is whole. */
export const unsentMilestonesFrom = (p: Record<string, unknown>): UnsentMilestones => ({
  drafts: draftsFrom(p.drafts),
  waiting: waitingFrom(p.waiting),
  gone: Array.isArray(p.gone) ? p.gone.filter(isText) : [],
});

/** What a milestone says: its title, and what the member wrote about it. */
const saidBy = ({ title, description }: Pick<Milestone, "title" | "description">) => ({
  title,
  description,
});

/** Whether a recorded milestone says what is written here (a preset says what the website does). */
export const saysTheSame = (
  there: Pick<Milestone, "title" | "description">,
  here: Pick<WaitingMilestone, "tier" | "title" | "description">,
): boolean => here.tier !== "personal" || sameWords(saidBy(there), saidBy(here));

/**
 * What still waits once the account is known to have `items`. One whose answer was lost is there
 * after all: it waits no longer, unless its words were changed here since.
 */
export const stillWaiting = (
  waiting: WaitingMilestone[],
  items: readonly Milestone[],
): WaitingMilestone[] =>
  waiting.filter((w) => {
    const there = items.find((m) => m.slug === w.id);
    return !there || !saysTheSame(there, w);
  });

/**
 * The unsaved words once the account is known to have `items`. Those that were to change one that
 * is not there any more (it was removed on the website) are a new one's, when its form is empty.
 */
export function draftsWith(
  drafts: Record<string, MilestoneWords>,
  waiting: readonly WaitingMilestone[],
  items: readonly Milestone[],
): Record<string, MilestoneWords> {
  const there = new Set([NEW_MILESTONE, ...waiting.map((w) => w.id), ...items.map((m) => m.slug)]);
  const left = Object.entries(drafts).find(([key]) => !there.has(key));
  return left && !drafts[NEW_MILESTONE]
    ? { ...without(drafts, left[0]), [NEW_MILESTONE]: left[1] }
    : drafts;
}

/** The list with what waits here in its place; what was removed here is left out. */
export function listWith(
  items: Milestone[],
  waiting: WaitingMilestone[],
  gone: string[],
): MilestoneHere[] {
  if (!waiting.length && !gone.length) return items;
  const left = new Set([...gone, ...waiting.map((w) => w.id)]);
  return sortMilestones<MilestoneHere>([
    ...items.filter((m) => !left.has(m.slug)),
    ...waiting.map(({ id, tier, title, description, at, why }) => ({
      id,
      tier,
      slug: id,
      title,
      description,
      goalId: null,
      createdAt: at,
      waits: { is: "new" as const, why },
    })),
  ]);
}

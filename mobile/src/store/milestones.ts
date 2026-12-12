import { create } from "zustand";

import {
  milestoneFrom,
  sortMilestones,
  type Milestone,
  type MilestoneWords,
} from "@/milestones/model";
import { stopSendingMilestones } from "@/milestones/send";
import {
  draftsWith,
  listWith,
  saysTheSame,
  stillWaiting,
  unsentMilestonesFrom,
  type MilestoneHere,
  type UnsentMilestones,
  type WaitingMilestone,
} from "@/milestones/unsent";
import { changeThing, isoNow, without, withoutThing, withThing } from "@/waiting/kept";
import type { Why } from "@/waiting/model";
import { remembered } from "@/waiting/remembered";
import { raw } from "@/waiting/stored";
import { stillSignedIn, useAccount } from "./account";
import { changeKept, persist } from "./phone";
import { isText } from "./stored";

export { sendWaitingMilestones } from "@/milestones/send";
export { NEW_MILESTONE } from "@/milestones/unsent";

/**
 * The member's milestones on this phone (1.4, design D5): the list as the server last gave it, so
 * it reads offline, and what was recorded here and is not in the account yet, with the words of a
 * form that was not saved (src/milestones/unsent.ts). They are the member's own: the whole store
 * is emptied when the login ends or the account is deleted (src/account/door.ts), and `owner`
 * says whose they are. What the account does not have by then is put on the member's shelf first
 * (src/account/shelf.ts).
 */
type MilestonesState = UnsentMilestones & {
  owner: string | null;
  /** All three kinds, in the server's order, as the account last gave them: the page reads
   * `milestonesHere`. */
  items: Milestone[];
  /** The list has come from the server at least once (so "none yet" is true, not a guess). */
  fetched: boolean;
  /** The server has no milestones yet (not kept: asked again each time the page is shown). */
  unavailable: boolean;
  /**
   * Counts what was changed here, or answered, since the launch (and the milestones that finished
   * goals became): a list that was asked for before may not know of it.
   */
  changes: number;
  /** Whose milestones these are: another account's are dropped first. */
  claim: (userId: string) => void;
  setList: (items: readonly Milestone[]) => void;
  /** The account has this one. */
  upsert: (milestone: Milestone) => void;
  /** It is no longer in the account. */
  remove: (id: string) => void;
  /** The account has others than it had: a finished goal became one. */
  outdate: () => void;
  setDraft: (key: string, words: MilestoneWords | null) => void;
  setUnavailable: (unavailable: boolean) => void;
  /** Recorded here: it waits from now on, in the place of what waited under its slug. */
  wait: (milestone: Pick<WaitingMilestone, "id" | "tier" | "title" | "description">) => void;
  /** The member removes one that waits. */
  drop: (slug: string) => void;
  /** The account has been told that it is gone. */
  told: (slug: string) => void;
  setWhy: (slug: string, why: Why | null) => void;
  /** It goes out; what it gives back is run when the server has certainly not taken it. */
  sending: (slug: string) => () => void;
  /** The account has what waited as `words`, and says `milestone`. */
  arrived: (words: WaitingMilestone, milestone: Milestone) => void;
};

export const MILESTONES_STORAGE_KEY = "viafidei-milestones";

const EMPTY = {
  owner: null as string | null,
  items: [] as Milestone[],
  fetched: false,
  ...unsentMilestonesFrom({}),
  unavailable: false,
};

/** A slug is recorded once per member: what has it now takes the place of what had it. */
const withOne = (items: readonly Milestone[], one: Milestone): Milestone[] =>
  sortMilestones([...items.filter((m) => m.id !== one.id && m.slug !== one.slug), one]);

export const useMilestones = create<MilestonesState>()(
  persist(
    (set, get) => ({
      ...EMPTY,
      changes: 0,
      claim: (userId) => {
        // Only this member's milestones are kept: another account's, and any kept with nobody
        // signed in (they can only be someone's who has gone), are dropped first.
        if (get().owner !== userId) set({ ...EMPTY, owner: userId });
      },
      setList: (items) =>
        set((s) => {
          const waiting = stillWaiting(s.waiting, items);
          return {
            items: sortMilestones(items),
            fetched: true,
            waiting,
            drafts: draftsWith(s.drafts, waiting, items),
          };
        }),
      upsert: (milestone) =>
        set((s) => ({
          items: withOne(s.items, milestone),
          waiting: stillWaiting(s.waiting, [milestone]),
          changes: s.changes + 1,
        })),
      remove: (id) =>
        set((s) => {
          const slug = s.items.find((m) => m.id === id)?.slug;
          return {
            items: withoutThing(s.items, id),
            drafts: slug ? without(s.drafts, slug) : s.drafts,
            changes: s.changes + 1,
          };
        }),
      outdate: () => set((s) => ({ changes: s.changes + 1 })),
      setDraft: (key, words) =>
        set((s) => ({ drafts: words ? { ...s.drafts, [key]: words } : without(s.drafts, key) })),
      setUnavailable: (unavailable) => set({ unavailable }),
      wait: (milestone) =>
        set((s) => {
          const before = s.waiting.find((w) => w.id === milestone.id);
          // What the account has, or may have, under this slug was written here before.
          const there =
            s.items.some((m) => m.slug === milestone.id) || s.gone.includes(milestone.id);
          const { at, sent } = before ?? { at: isoNow(), sent: there };
          return {
            waiting: withThing(s.waiting, { ...milestone, at, sent, why: null }),
            // Removed and recorded again: it is to be there after all.
            gone: s.gone.filter((slug) => slug !== milestone.id),
          };
        }),
      drop: (slug) =>
        set((s) => {
          const own = s.waiting.find((w) => w.id === slug);
          return {
            waiting: withoutThing(s.waiting, slug),
            drafts: without(s.drafts, slug),
            // It may have arrived without this phone's knowing: the account is told.
            gone: own?.sent ? [...s.gone, slug] : s.gone,
          };
        }),
      told: (slug) =>
        set((s) => ({
          gone: s.gone.filter((one) => one !== slug),
          items: s.items.filter((m) => m.slug !== slug),
          changes: s.changes + 1,
        })),
      setWhy: (slug, why) =>
        set((s) => ({ waiting: changeThing(s.waiting, slug, () => ({ why })) })),
      sending: (slug) => {
        const to = (sent: boolean) =>
          set((s) => ({ waiting: changeThing(s.waiting, slug, () => ({ sent })) }));
        const before = get().waiting.find((w) => w.id === slug)?.sent ?? false;
        to(true);
        return () => to(before);
      },
      arrived: (words, milestone) =>
        set((s) => ({
          items: withOne(s.items, milestone),
          // What was written since is sent next.
          waiting: s.waiting.filter((w) => w.id !== words.id || !saysTheSame(words, w)),
          unavailable: false,
          changes: s.changes + 1,
        })),
    }),
    {
      name: MILESTONES_STORAGE_KEY,
      version: 1,
      partialize: ({ owner, items, fetched, drafts, waiting, gone }) => ({
        owner,
        items,
        fetched,
        drafts,
        waiting,
        gone,
      }),
      merge: (persisted, current) => {
        const p = raw(persisted) ?? {};
        return {
          ...current,
          owner: isText(p.owner) ? p.owner : null,
          items: Array.isArray(p.items)
            ? sortMilestones(p.items.flatMap((x) => milestoneFrom(x) ?? []))
            : [],
          fetched: p.fetched === true,
          ...unsentMilestonesFrom(p),
        };
      },
    },
  ),
);

const here = remembered(listWith);

/** The member's milestones as they are on this phone: the account's, with what waits here. */
export const milestonesHere = (s: MilestonesState): MilestoneHere[] =>
  here(s.items, s.waiting, s.gone);

/** The one with this slug, or null. */
export const findMilestone = (s: MilestonesState, slug: string): MilestoneHere | null =>
  milestonesHere(s).find((m) => m.slug === slug) ?? null;

// --- The member's leaving and coming back --------------------------------------------------------

/** Signed out, deleted, another account: every milestone and unsaved word leaves this phone. */
export function forgetMilestones(): void {
  stopSendingMilestones();
  changeKept(useMilestones, () => EMPTY);
}

/**
 * What exists only on this phone, as plain data, for when its member leaves (null: nothing). It
 * stays where it is: forgetMilestones takes it away.
 */
export function takeUnsentMilestones(): unknown {
  const { owner, drafts, waiting, gone } = useMilestones.getState();
  const some = Object.keys(drafts).length + waiting.length + gone.length;
  return owner && some ? { owner, drafts, waiting, gone } : null;
}

/**
 * Puts such a part in again, for the member whose it is, looked at like anything read from the
 * phone. What is here already stands, so it may run twice.
 */
export function giveBackMilestones(part: unknown): void {
  const p = raw(part);
  if (!p || !isText(p.owner) || !p.owner) return;
  if (useAccount.getState().user && !stillSignedIn(p.owner)) return;
  useMilestones.getState().claim(p.owner);
  const back = unsentMilestonesFrom(p);
  useMilestones.setState((s) => {
    const slugs = new Set(s.waiting.map((w) => w.id));
    return {
      drafts: { ...back.drafts, ...s.drafts },
      waiting: [...back.waiting.filter((w) => !slugs.has(w.id)), ...s.waiting],
      gone: [...new Set([...back.gone.filter((slug) => !slugs.has(slug)), ...s.gone])],
    };
  });
}

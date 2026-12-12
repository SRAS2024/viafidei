import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import {
  milestoneFrom,
  newPersonalSlug,
  saysTheSame,
  sortMilestones,
  type Milestone,
  type MilestoneWords,
} from "@/milestones/model";

/**
 * The member's milestones on this phone (1.4, design D5): the list as the server last gave it,
 * so it reads offline, and the words of a personal milestone that the server does not have yet,
 * so a save that fails loses nothing. They are the member's own: the whole store is emptied when
 * the account signs out, is deleted, or another account takes the phone's place
 * (src/account/index.ts), and `owner` says whose they are.
 */
export type MilestoneDraft = MilestoneWords & {
  /**
   * What these words are recorded under, the same at every try: a save sent again because its
   * answer was lost finds the milestone the first one made.
   */
  slug: string;
};

type MilestonesState = {
  owner: string | null;
  /** All three kinds, in the server's order. */
  items: Milestone[];
  /** The list has come from the server at least once (so "none yet" is true, not a guess). */
  fetched: boolean;
  draft: MilestoneDraft | null;
  /** The server has no milestones yet (not kept: asked again each time the page is shown). */
  unavailable: boolean;
  /** Whose milestones these are: another account's are dropped first. */
  claim: (userId: string) => void;
  setList: (items: readonly Milestone[]) => void;
  upsert: (milestone: Milestone) => void;
  remove: (id: string) => void;
  setDraft: (draft: MilestoneDraft | null) => void;
  setUnavailable: (unavailable: boolean) => void;
  /** Everything is forgotten (signed out, deleted, another account). */
  clear: () => void;
};

export const MILESTONES_STORAGE_KEY = "viafidei-milestones";

const EMPTY = {
  owner: null,
  items: [] as Milestone[],
  fetched: false,
  draft: null,
  unavailable: false,
};

/**
 * Pure and tested: what is still unsaved once the server's list is known. The words of a save
 * whose answer was lost may be recorded after all: then nothing is left to save. Where they were
 * changed since, what was recorded stays (the member can see it, and remove it) and the changed
 * words are a milestone of their own, so nothing in the list is ever replaced unasked.
 */
export function settleDraft(
  draft: MilestoneDraft | null,
  items: readonly Milestone[],
): MilestoneDraft | null {
  const recorded = draft && items.find((m) => m.slug === draft.slug);
  if (!recorded) return draft;
  return saysTheSame(recorded, draft) ? null : { ...draft, slug: newPersonalSlug() };
}

const str = (v: unknown): v is string => typeof v === "string";

function cleanDraft(v: unknown): MilestoneDraft | null {
  if (!v || typeof v !== "object") return null;
  const d = v as Record<string, unknown>;
  if (!str(d.title) || !str(d.description)) return null;
  return {
    slug: str(d.slug) && d.slug.startsWith("personal-") ? d.slug : newPersonalSlug(),
    title: d.title,
    description: d.description,
  };
}

export const useMilestones = create<MilestonesState>()(
  persist(
    (set, get) => ({
      ...EMPTY,
      claim: (userId) => {
        // Only this member's milestones are kept: another account's, and any kept with nobody
        // signed in (they can only be someone's who has gone), are dropped first.
        if (get().owner !== userId) set({ ...EMPTY, owner: userId });
      },
      setList: (items) =>
        set((s) => ({
          items: sortMilestones(items),
          fetched: true,
          draft: settleDraft(s.draft, items),
        })),
      // A slug is recorded once per member: what has it now takes the place of what had it.
      upsert: (milestone) =>
        set((s) => ({
          items: sortMilestones([
            ...s.items.filter((m) => m.id !== milestone.id && m.slug !== milestone.slug),
            milestone,
          ]),
        })),
      remove: (id) => set((s) => ({ items: s.items.filter((m) => m.id !== id) })),
      setDraft: (draft) => set({ draft }),
      setUnavailable: (unavailable) => set({ unavailable }),
      clear: () => set({ ...EMPTY }),
    }),
    {
      name: MILESTONES_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({
        owner: s.owner,
        items: s.items,
        fetched: s.fetched,
        draft: s.draft,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Record<string, unknown>;
        return {
          ...current,
          owner: str(p.owner) ? p.owner : null,
          items: Array.isArray(p.items)
            ? sortMilestones(p.items.flatMap((x) => milestoneFrom(x) ?? []))
            : [],
          fetched: p.fetched === true,
          draft: cleanDraft(p.draft),
        };
      },
    },
  ),
);

/** Tests and the account layer: forget every milestone and unsaved word on this phone. */
export function forgetMilestones(): void {
  useMilestones.getState().clear();
}

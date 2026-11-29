import { create } from "zustand";

/**
 * What each list was showing (filter, search, history order), kept while the app runs, so
 * Back, or opening the same list again, returns to the same place, as the website's URL does.
 */
export type ListState = { filter: string | null; q: string; order?: "oldest" | "newest" };

type ListsState = {
  lists: Record<string, ListState>;
  set: (key: string, next: Partial<ListState>) => void;
};

export const EMPTY_LIST: ListState = { filter: null, q: "" };

export const useLists = create<ListsState>()((set) => ({
  lists: {},
  set: (key, next) =>
    set((s) => ({ lists: { ...s.lists, [key]: { ...(s.lists[key] ?? EMPTY_LIST), ...next } } })),
}));

export function useListState(key: string): [ListState, (next: Partial<ListState>) => void] {
  const state = useLists((s) => s.lists[key]) ?? EMPTY_LIST;
  const update = useLists((s) => s.set);
  return [state, (next) => update(key, next)];
}

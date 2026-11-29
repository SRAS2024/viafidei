import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import type { ItemType } from "@/api/types";

/** A favorite kept on this phone (part C syncs it with the account's favorites). */
export type Favorite = {
  id: string;
  type: ItemType;
  slug: string;
  title: string;
  subtitle?: string;
  savedAt: string;
};

type FavoritesState = {
  items: Favorite[];
  toggle: (f: Omit<Favorite, "savedAt">) => boolean;
  remove: (type: ItemType, slug: string) => void;
};

export const FAVORITES_STORAGE_KEY = "viafidei-favorites";
const MAX = 500;
const SLUG = /^[a-z0-9][a-z0-9-]{0,199}$/i;

/** Pure and tested: only well-formed rows survive what was stored. */
export function cleanFavorites(persisted: unknown): Favorite[] {
  const p = (persisted && typeof persisted === "object" ? persisted : {}) as { items?: unknown };
  if (!Array.isArray(p.items)) return [];
  return p.items
    .filter(
      (f): f is Favorite =>
        Boolean(f) &&
        typeof f === "object" &&
        typeof (f as Favorite).id === "string" &&
        typeof (f as Favorite).type === "string" &&
        typeof (f as Favorite).slug === "string" &&
        SLUG.test((f as Favorite).slug) &&
        typeof (f as Favorite).title === "string",
    )
    .slice(0, MAX);
}

export const favoriteKey = (type: string, slug: string) => `${type}:${slug}`;

export const useFavorites = create<FavoritesState>()(
  persist(
    (set, get) => ({
      items: [],
      toggle: (f) => {
        const exists = get().items.some((x) => x.type === f.type && x.slug === f.slug);
        if (exists) {
          set({ items: get().items.filter((x) => !(x.type === f.type && x.slug === f.slug)) });
          return false;
        }
        set({ items: [{ ...f, savedAt: new Date().toISOString() }, ...get().items].slice(0, MAX) });
        return true;
      },
      remove: (type, slug) =>
        set({ items: get().items.filter((x) => !(x.type === type && x.slug === slug)) }),
    }),
    {
      name: FAVORITES_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ items: s.items }),
      migrate: (persisted) => ({ items: cleanFavorites(persisted) }),
      merge: (persisted, current) => ({ ...current, items: cleanFavorites(persisted) }),
    },
  ),
);

export function useIsFavorite(type: string | undefined, slug: string | undefined): boolean {
  return useFavorites((s) => s.items.some((x) => x.type === type && x.slug === slug));
}

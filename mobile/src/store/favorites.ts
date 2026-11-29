import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import type { ItemType } from "@/api/types";
import { useAccount } from "./account";

/** A favorite kept on this phone (part C syncs it with the account's favorites). */
export type Favorite = {
  id: string;
  type: ItemType;
  slug: string;
  title: string;
  subtitle?: string;
  savedAt: string;
};

/** A change made while signed in that the account has not heard of yet. */
export type FavoriteOp = { op: "put" | "delete"; type: string; slug: string };

type FavoritesState = {
  items: Favorite[];
  /** Changes waiting to reach the account (kept across launches, sent when online). */
  pending: FavoriteOp[];
  /** Keys the account had at the last merge (tells "removed elsewhere" from "new here"). */
  synced: string[];
  toggle: (f: Omit<Favorite, "savedAt">) => boolean;
  /** Turns a favorite on (no-op when it already is). Reminders for a prayer use it. */
  ensure: (f: Omit<Favorite, "savedAt">) => void;
  remove: (type: ItemType, slug: string) => void;
  /** The result of a merge with the account. */
  replaceAll: (items: Favorite[], synced: string[], pending: FavoriteOp[]) => void;
  /** Signed out: the favorites stay on the phone, the account bookkeeping goes. */
  forgetAccount: () => void;
};

function withOp(pending: FavoriteOp[], op: FavoriteOp): FavoriteOp[] {
  if (!useAccount.getState().user) return pending;
  const rest = pending.filter((p) => !(p.type === op.type && p.slug === op.slug));
  return [...rest, op].slice(-1000);
}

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

function cleanOps(persisted: unknown): FavoriteOp[] {
  const p = (persisted && typeof persisted === "object" ? persisted : {}) as { pending?: unknown };
  if (!Array.isArray(p.pending)) return [];
  return p.pending
    .filter(
      (o): o is FavoriteOp =>
        Boolean(o) &&
        typeof o === "object" &&
        ((o as FavoriteOp).op === "put" || (o as FavoriteOp).op === "delete") &&
        typeof (o as FavoriteOp).type === "string" &&
        typeof (o as FavoriteOp).slug === "string" &&
        SLUG.test((o as FavoriteOp).slug),
    )
    .slice(-1000);
}

function cleanSynced(persisted: unknown): string[] {
  const p = (persisted && typeof persisted === "object" ? persisted : {}) as { synced?: unknown };
  return Array.isArray(p.synced)
    ? p.synced.filter((k): k is string => typeof k === "string").slice(0, 5000)
    : [];
}

export const favoriteKey = (type: string, slug: string) => `${type}:${slug}`;

export const useFavorites = create<FavoritesState>()(
  persist(
    (set, get) => ({
      items: [],
      pending: [],
      synced: [],
      toggle: (f) => {
        const exists = get().items.some((x) => x.type === f.type && x.slug === f.slug);
        if (exists) {
          set({
            items: get().items.filter((x) => !(x.type === f.type && x.slug === f.slug)),
            pending: withOp(get().pending, { op: "delete", type: f.type, slug: f.slug }),
          });
          return false;
        }
        set({
          items: [{ ...f, savedAt: new Date().toISOString() }, ...get().items].slice(0, MAX),
          pending: withOp(get().pending, { op: "put", type: f.type, slug: f.slug }),
        });
        return true;
      },
      ensure: (f) => {
        if (!get().items.some((x) => x.type === f.type && x.slug === f.slug)) get().toggle(f);
      },
      remove: (type, slug) =>
        set({
          items: get().items.filter((x) => !(x.type === type && x.slug === slug)),
          pending: withOp(get().pending, { op: "delete", type, slug }),
        }),
      replaceAll: (items, synced, pending) =>
        set({ items: cleanFavorites({ items }), synced: synced.slice(0, 5000), pending }),
      forgetAccount: () => set({ pending: [], synced: [] }),
    }),
    {
      name: FAVORITES_STORAGE_KEY,
      version: 2,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ items: s.items, pending: s.pending, synced: s.synced }),
      migrate: (persisted) => ({ items: cleanFavorites(persisted), pending: [], synced: [] }),
      merge: (persisted, current) => ({
        ...current,
        items: cleanFavorites(persisted),
        pending: cleanOps(persisted),
        synced: cleanSynced(persisted),
      }),
    },
  ),
);

export function useIsFavorite(type: string | undefined, slug: string | undefined): boolean {
  return useFavorites((s) => s.items.some((x) => x.type === type && x.slug === slug));
}

import { create } from "zustand";

import type { ItemType } from "@/api/types";
import { useAccount } from "./account";
import { changeKept, persist } from "./phone";

/**
 * A favorite kept on this phone (src/sync/account.ts keeps it in step with the account's). There
 * may be any number of them.
 */
export type Favorite = {
  id: string;
  type: ItemType;
  slug: string;
  title: string;
  subtitle?: string;
  savedAt: string;
  /**
   * The item was withdrawn and nothing took its place (the account's list says so, or its
   * page answered 410): shown as "no longer listed", with the parish's reason when there is
   * one, until the member removes it. Never dropped silently.
   */
  withdrawn?: { reason: string | null };
};

/** A change made while signed in that the account has not heard of yet. */
export type FavoriteOp = { op: "put" | "delete"; type: string; slug: string };

type FavoritesState = {
  items: Favorite[];
  /** Changes waiting to reach the account (kept across launches, sent when online). */
  pending: FavoriteOp[];
  /** Keys the account had at the last merge (tells "removed elsewhere" from "new here"). */
  synced: string[];
  /** Counts every change made here while signed in, so the sync is asked for each. */
  edits: number;
  toggle: (f: Omit<Favorite, "savedAt">) => boolean;
  /** Turns a favorite on (no-op when it already is). Reminders for a prayer use it. */
  ensure: (f: Omit<Favorite, "savedAt">) => void;
  remove: (type: ItemType, slug: string) => void;
  /** The result of a merge with the account. */
  replaceAll: (items: Favorite[], synced: string[], pending: FavoriteOp[]) => void;
  /** Its page answered 410: kept, marked "no longer listed" (with the parish's reason). */
  markWithdrawn: (type: string, slug: string, reason: string | null) => void;
  /**
   * 1.5: its page answered after all; "no longer listed" was not so (an answer of the host's,
   * taken by 1.4 for the website's). Not a change of the member's: nothing is sent.
   */
  clearWithdrawn: (type: string, slug: string) => void;
  /**
   * The item now lives at another slug (an old slug, or a duplicate merged into the row kept:
   * a 308 the app followed): the favorite follows it. Not a change of the member's, so
   * nothing is sent (the account moved it too).
   */
  moveTo: (
    from: { type: string; slug: string },
    to: { id: string; type: ItemType; slug: string; title: string; subtitle?: string },
  ) => void;
};

/**
 * The change `op` waits for the account, in place of an earlier one of the same item: a heart
 * pressed on and at once off again still sends what it now says.
 */
function waiting(
  s: Pick<FavoritesState, "pending" | "edits">,
  op: FavoriteOp,
): Partial<Pick<FavoritesState, "pending" | "edits">> {
  if (!useAccount.getState().user) return {};
  const rest = s.pending.filter((p) => !(p.type === op.type && p.slug === op.slug));
  return { pending: [...rest, op], edits: s.edits + 1 };
}

export const FAVORITES_STORAGE_KEY = "viafidei-favorites";
const SLUG = /^[a-z0-9][a-z0-9-]{0,199}$/i;

function cleanWithdrawn(v: unknown): Favorite["withdrawn"] {
  if (!v || typeof v !== "object") return undefined;
  const reason = (v as { reason?: unknown }).reason;
  return { reason: typeof reason === "string" && reason ? reason.slice(0, 40) : null };
}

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
    .map((f) => {
      const { withdrawn, ...rest } = f;
      const w = cleanWithdrawn(withdrawn);
      return w ? { ...rest, withdrawn: w } : rest;
    });
}

function cleanOps(persisted: unknown): FavoriteOp[] {
  const p = (persisted && typeof persisted === "object" ? persisted : {}) as { pending?: unknown };
  if (!Array.isArray(p.pending)) return [];
  return p.pending.filter(
    (o): o is FavoriteOp =>
      Boolean(o) &&
      typeof o === "object" &&
      ((o as FavoriteOp).op === "put" || (o as FavoriteOp).op === "delete") &&
      typeof (o as FavoriteOp).type === "string" &&
      typeof (o as FavoriteOp).slug === "string" &&
      SLUG.test((o as FavoriteOp).slug),
  );
}

function cleanSynced(persisted: unknown): string[] {
  const p = (persisted && typeof persisted === "object" ? persisted : {}) as { synced?: unknown };
  return Array.isArray(p.synced) ? p.synced.filter((k): k is string => typeof k === "string") : [];
}

export const favoriteKey = (type: string, slug: string) => `${type}:${slug}`;

/** Pure: two favorites that say the same (a move to where it is already changes nothing). */
const sameFavorite = (a: Favorite, b: Favorite): boolean =>
  a.id === b.id &&
  a.type === b.type &&
  a.slug === b.slug &&
  a.title === b.title &&
  a.subtitle === b.subtitle &&
  a.savedAt === b.savedAt &&
  !a.withdrawn === !b.withdrawn;

export const useFavorites = create<FavoritesState>()(
  persist(
    (set, get) => ({
      items: [],
      pending: [],
      synced: [],
      edits: 0,
      toggle: (f) => {
        const exists = get().items.some((x) => x.type === f.type && x.slug === f.slug);
        if (exists) {
          set({
            items: get().items.filter((x) => !(x.type === f.type && x.slug === f.slug)),
            ...waiting(get(), { op: "delete", type: f.type, slug: f.slug }),
          });
          return false;
        }
        set({
          items: [{ ...f, savedAt: new Date().toISOString() }, ...get().items],
          ...waiting(get(), { op: "put", type: f.type, slug: f.slug }),
        });
        return true;
      },
      ensure: (f) => {
        if (!get().items.some((x) => x.type === f.type && x.slug === f.slug)) get().toggle(f);
      },
      remove: (type, slug) =>
        set({
          items: get().items.filter((x) => !(x.type === type && x.slug === slug)),
          ...waiting(get(), { op: "delete", type, slug }),
        }),
      replaceAll: (items, synced, pending) =>
        set({ items: cleanFavorites({ items }), synced, pending }),
      markWithdrawn: (type, slug, reason) => {
        const withdrawn = { reason: reason ? reason.slice(0, 40) : null };
        const at = get().items.find((x) => x.type === type && x.slug === slug);
        // 1.5: marked so already, nothing is written again (the offline keeper asks once a day,
        // and a store that changed for nothing would start it again: src/offline/keep.ts).
        if (!at || (at.withdrawn && at.withdrawn.reason === withdrawn.reason)) return;
        set({ items: get().items.map((x) => (x === at ? { ...x, withdrawn } : x)) });
      },
      clearWithdrawn: (type, slug) => {
        if (!get().items.some((x) => x.type === type && x.slug === slug && x.withdrawn)) return;
        set({
          items: get().items.map((x) => {
            if (x.type !== type || x.slug !== slug) return x;
            const { withdrawn: _was, ...listed } = x;
            return listed;
          }),
        });
      },
      moveTo: (from, to) => {
        const old = get().items.find((x) => x.type === from.type && x.slug === from.slug);
        if (!old || !SLUG.test(to.slug)) return;
        const rest = get().items.filter(
          (x) => x !== old && !(x.type === to.type && x.slug === to.slug),
        );
        const moved: Favorite = {
          id: to.id,
          type: to.type,
          slug: to.slug,
          title: to.title || old.title,
          subtitle: to.subtitle ?? old.subtitle,
          savedAt: old.savedAt,
        };
        const at = get().items.indexOf(old);
        rest.splice(Math.min(at, rest.length), 0, moved);
        // 1.5: where it is already, as it is, nothing is written again.
        const items = get().items;
        const same = (x: Favorite, i: number) =>
          x === items[i] || (x === moved && sameFavorite(moved, items[i]!));
        if (rest.length === items.length && rest.every(same)) return;
        set({
          items: rest,
          // The account follows the move itself; a waiting change keyed by the old slug is
          // still understood there ("an old slug saves the item it now means").
          synced: get().synced.map((k) =>
            k === favoriteKey(from.type, from.slug) ? favoriteKey(to.type, to.slug) : k,
          ),
        });
      },
    }),
    {
      name: FAVORITES_STORAGE_KEY,
      version: 2,
      partialize: (s) => ({ items: s.items, pending: s.pending, synced: s.synced }),
      same: {
        items: (f) => favoriteKey(f.type, f.slug),
        pending: (o) => favoriteKey(o.type, o.slug),
      },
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

/** The account was deleted: no favorite stays on the phone, and nothing waits to be sent. */
export function forgetFavorites(): void {
  changeKept(useFavorites, () => ({ items: [], pending: [], synced: [] }));
}

/**
 * A member's favorites, for their shelf (src/account/shelf.ts). When their login ends: the
 * changes their account has not heard of, with the favorites that these would add, and what the
 * account had when this phone last looked (one that it has lost since was removed elsewhere).
 * When another member comes: the favorites themselves.
 */
export type FavoritesPart = Pick<FavoritesState, "pending" | "items" | "synced">;

const keyOf = (f: { type: string; slug: string }) => favoriteKey(f.type, f.slug);

/** What only this phone knows, or null when it is nothing. The favorites themselves stay here. */
export function takeUnsentFavorites(): FavoritesPart | null {
  const { pending, items, synced } = useFavorites.getState();
  if (!pending.length && !synced.length) return null;
  const added = new Set(pending.filter((o) => o.op === "put").map(keyOf));
  return { pending, items: items.filter((f) => added.has(keyOf(f))), synced };
}

/** Nothing of it is left here: it is on the member's shelf. */
export function forgetUnsentFavorites(): void {
  changeKept(useFavorites, () => ({ pending: [], synced: [] }));
}

/** The newest first. The times are all written alike, and are compared as they are written. */
export const newestFirst = (a: Favorite, b: Favorite): number =>
  a.savedAt < b.savedAt ? 1 : a.savedAt > b.savedAt ? -1 : 0;

/** Puts such a part in again. What was changed here since stands, and twice does no more. */
export function giveBackFavorites(part: unknown): void {
  const [ops, theirs, synced] = [cleanOps(part), cleanFavorites(part), cleanSynced(part)];
  useFavorites.setState((s) => {
    const since = new Set(s.pending.map(keyOf));
    const back = ops.filter((o) => !since.has(keyOf(o)));
    const says = new Map(back.map((o) => [keyOf(o), o.op]));
    const left = s.items.filter((f) => says.get(keyOf(f)) !== "delete");
    const here = new Set([...since, ...left.map(keyOf)]);
    const more = theirs.filter((f) => says.get(keyOf(f)) !== "delete" && !here.has(keyOf(f)));
    return {
      items: more.length ? [...left, ...more].sort(newestFirst) : left,
      pending: [...back, ...s.pending],
      synced: s.synced.length ? s.synced : synced,
    };
  });
}

/**
 * Another member is here: takes the favorites named by `keys`, which leave the phone with all that
 * waited (null when there are none).
 */
export function takeFavorites(keys: readonly string[]): FavoritesPart | null {
  const gone = new Set(keys);
  const items = useFavorites.getState().items.filter((f) => gone.has(keyOf(f)));
  changeKept(useFavorites, ({ items: kept = [] }) => ({
    items: kept.filter((f) => !gone.has(keyOf(f))),
    pending: [],
    synced: [],
  }));
  return items.length ? { pending: [], items, synced: [] } : null;
}

export function useIsFavorite(type: string | undefined, slug: string | undefined): boolean {
  return useFavorites((s) => s.items.some((x) => x.type === type && x.slug === slug));
}

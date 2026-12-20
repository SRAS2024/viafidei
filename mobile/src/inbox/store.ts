import { create } from "zustand";

import type { ReminderKind } from "@/reminders/model";
import { changeKept, persist } from "@/store/phone";

/**
 * The notifications inbox (1.2 contract): what the bell on Explore lists, newest first. Stream D
 * fills it (src/inbox/feed.ts: a reminder that fired, received or tapped, and the reminders due
 * since the app was last open); stream A draws it (the bell's red dot is any entry not yet read).
 * 1.5: the bell shows only the entries whose prayer is still to pray (./visible.ts); those prayed
 * stay here, so "Mark as not prayed" brings them back as they were. A reminder removed from Saved
 * takes its entries out of the bell with it, prayed or not, for good (1.5 round 4, ./session.ts):
 * they stay here as gone, so that one listed again (a known id) does not come back.
 */
export type InboxEntry = {
  /** Unique: the notification's request id and the time it fired. */
  id: string;
  /** The reminder that fired (absent for the daily readings and other notices). */
  reminderId?: string;
  kind: ReminderKind | "readings";
  /** As the notification said it. */
  title: string;
  body?: string;
  /** The app path the entry opens (a prayer, an Hour, the readings). */
  url: string;
  /** ISO time it fired. */
  firedAt: string;
  /** ISO time the bell's panel showed it (unread while absent). */
  readAt?: string;
  /**
   * Its reminder was removed from Saved (1.5 round 4, src/inbox/session.ts): never shown again,
   * prayed or not, and kept only until it is old enough to leave as any other does.
   */
  gone?: true;
  /**
   * When it was marked gone (1.5 round 5): a notification that comes again under its id and fired
   * after that is a new one (an Hour removed after it rang, then chosen again for later the same
   * day), and takes its place; the old one listed again (it fired before) stays gone.
   */
  goneAt?: string;
};

export const INBOX_STORAGE_KEY = "viafidei-inbox";
/** Every notification of this time stays in the list, however many there are. */
const INBOX_KEEP_MS = 7 * 86_400_000;
/** Older ones stay while the list is no longer than this. */
export const INBOX_LONG = 100;

type InboxState = {
  entries: InboxEntry[];
  /**
   * When the app last looked for reminders that fired (src/inbox/feed.ts): the next look adds
   * those due since then. Null until the first look.
   */
  checkedAt: string | null;
  /**
   * Adds entries (a known id is left as it is, unless it was marked gone before the new one fired:
   * firedSinceGone); the list is kept newest first.
   */
  add: (...entries: InboxEntry[]) => void;
  /**
   * These entries read now: the ones the bell's panel showed (1.5 review, INBOX-2: one it did not
   * show, its prayer marked prayed, is not read; "Mark as not prayed" brings it back unread).
   */
  markSeen: (ids: Iterable<string>) => void;
  /** One entry read now (its notification was tapped). */
  markRead: (id: string) => void;
  /** Moves the last look forward (never back). */
  setCheckedAt: (iso: string) => void;
  remove: (id: string) => void;
  /** These entries are not shown again: their reminder was removed (src/inbox/session.ts). */
  markGone: (ids: Iterable<string>) => void;
};

/**
 * Pure and tested (1.5 round 5): `e` came under the id of `was`, which was marked gone, and fired
 * after that: a new notification of the same reminder, chosen again. Marked gone before 1.5 round 5
 * (no time kept), an entry is never replaced.
 */
export function firedSinceGone(was: InboxEntry, e: InboxEntry): boolean {
  if (!was.gone || was.goneAt === undefined) return false;
  const gone = Date.parse(was.goneAt);
  const fired = Date.parse(e.firedAt);
  return Number.isFinite(gone) && Number.isFinite(fired) && fired > gone;
}

export function cleanInbox(persisted: unknown): InboxEntry[] {
  const list = (persisted as { entries?: unknown } | null)?.entries;
  if (!Array.isArray(list)) return [];
  return list.filter(
    (e): e is InboxEntry =>
      !!e &&
      typeof e === "object" &&
      typeof (e as InboxEntry).id === "string" &&
      typeof (e as InboxEntry).title === "string" &&
      typeof (e as InboxEntry).url === "string" &&
      typeof (e as InboxEntry).firedAt === "string",
  );
}

export const useInbox = create<InboxState>()(
  persist(
    (set, get) => ({
      entries: [],
      checkedAt: null,
      add: (...added) => {
        const all = new Map(get().entries.map((e) => [e.id, e]));
        let changed = false;
        for (const e of added) {
          const was = all.get(e.id);
          if (!was || firedSinceGone(was, e)) {
            all.set(e.id, e);
            changed = true;
          }
        }
        if (!changed) return;
        const oldest = new Date(Date.now() - INBOX_KEEP_MS).toISOString();
        set({
          entries: [...all.values()]
            .sort((a, b) => (a.firedAt < b.firedAt ? 1 : a.firedAt > b.firedAt ? -1 : 0))
            .filter((e, i) => i < INBOX_LONG || e.firedAt > oldest),
        });
      },
      markSeen: (ids) => {
        const seen = new Set(ids);
        if (!get().entries.some((e) => !e.readAt && seen.has(e.id))) return;
        const now = new Date().toISOString();
        set({
          entries: get().entries.map((e) =>
            e.readAt || !seen.has(e.id) ? e : { ...e, readAt: now },
          ),
        });
      },
      markRead: (id) => {
        const now = new Date().toISOString();
        set({
          entries: get().entries.map((e) => (e.id === id && !e.readAt ? { ...e, readAt: now } : e)),
        });
      },
      setCheckedAt: (iso) => {
        const was = get().checkedAt;
        if (!was || was < iso) set({ checkedAt: iso });
      },
      remove: (id) => set({ entries: get().entries.filter((e) => e.id !== id) }),
      markGone: (ids) => {
        const gone = new Set(ids);
        if (!get().entries.some((e) => !e.gone && gone.has(e.id))) return;
        const goneAt = new Date().toISOString();
        set({
          entries: get().entries.map((e) =>
            e.gone || !gone.has(e.id) ? e : { ...e, gone: true, goneAt },
          ),
        });
      },
    }),
    {
      name: INBOX_STORAGE_KEY,
      version: 1,
      partialize: (s) => ({ entries: s.entries, checkedAt: s.checkedAt }),
      merge: (persisted, current) => {
        const checkedAt = (persisted as { checkedAt?: unknown } | null)?.checkedAt;
        return {
          ...current,
          entries: cleanInbox(persisted),
          checkedAt:
            typeof checkedAt === "string" && Number.isFinite(Date.parse(checkedAt))
              ? checkedAt
              : null,
        };
      },
    },
  ),
);

/** The account was deleted: the bell's list is empty. */
export function forgetInbox(): void {
  changeKept(useInbox, () => ({ entries: [] }));
}

/**
 * How many entries the bell has not shown yet, prayed or not. Since 1.5 the bell's red dot counts
 * only those still to pray (./visible.ts useUnreadToPray).
 */
export function useUnreadCount(): number {
  return useInbox((s) => s.entries.reduce((n, e) => (e.readAt ? n : n + 1), 0));
}

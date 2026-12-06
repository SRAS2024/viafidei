import AsyncStorage from "@react-native-async-storage/async-storage";
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

import type { ReminderKind } from "@/reminders/model";

/**
 * The notifications inbox (1.2 contract): what the bell on Explore lists, newest first. Stream D
 * fills it (src/inbox/feed.ts: a reminder that fired, received or tapped, and the reminders due
 * since the app was last open); stream A draws it (the bell's red dot is any entry not yet read).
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
};

export const INBOX_STORAGE_KEY = "viafidei-inbox";
export const INBOX_MAX = 100;

type InboxState = {
  entries: InboxEntry[];
  /**
   * When the app last looked for reminders that fired (src/inbox/feed.ts): the next look adds
   * those due since then. Null until the first look.
   */
  checkedAt: string | null;
  /** Adds an entry (a known id is left as it is), newest first, keeping at most INBOX_MAX. */
  add: (entry: InboxEntry) => void;
  /** Every entry read now (the panel opened). */
  markAllRead: () => void;
  /** One entry read now (its notification was tapped). */
  markRead: (id: string) => void;
  /** Moves the last look forward (never back). */
  setCheckedAt: (iso: string) => void;
  remove: (id: string) => void;
  clear: () => void;
};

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
      add: (entry) => {
        if (get().entries.some((e) => e.id === entry.id)) return;
        const entries = [entry, ...get().entries]
          .sort((a, b) => (a.firedAt < b.firedAt ? 1 : a.firedAt > b.firedAt ? -1 : 0))
          .slice(0, INBOX_MAX);
        set({ entries });
      },
      markAllRead: () => {
        const now = new Date().toISOString();
        set({ entries: get().entries.map((e) => (e.readAt ? e : { ...e, readAt: now })) });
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
      clear: () => set({ entries: [] }),
    }),
    {
      name: INBOX_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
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

/** How many entries the bell has not shown yet (its red dot is any). */
export function useUnreadCount(): number {
  return useInbox((s) => s.entries.reduce((n, e) => (e.readAt ? n : n + 1), 0));
}

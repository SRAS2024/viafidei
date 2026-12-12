/**
 * The Liturgy of the Hours appears in the app only once the website serves its texts
 * (GET /api/v1/hours/{hour} answering 200 with something the Hour screen can show). Until
 * then (owner, 2026-11-28: the free parts in Via Fidei with the reference to the full
 * approved text; App Review 2.1: no placeholder screens) the Reminders screen has no Hours
 * section, no Hour reminder is scheduled or counted, and what asks for an Hour from outside opens
 * a tab's first page (hourOrFirstPage).
 *
 * The answer is asked once per run (at launch, and again when Reminders opens if no answer
 * came) and remembered, so once the Hours are there they stay offline too. Only a real
 * answer changes it: a 404 or 410 hides them again, a missing network or a server error
 * leaves what was known.
 */
import { create } from "zustand";

import { getApiClient } from "@/api";
import { ApiError } from "@/api/errors";
import type { Reminder } from "@/reminders/model";
import { todayHere } from "@/reminders/useToday";
import { currentTab, firstPageOf } from "@/routes/nav";
import { deviceTimeZone } from "@/screens/time";
import { persist } from "@/store/phone";
import { useSettings } from "@/store/settings";

export type HoursState = {
  /** The website serves the Hours' texts (last real answer). */
  available: boolean;
  setAvailable: (available: boolean) => void;
};

export const HOURS_STORAGE_KEY = "viafidei-hours";

export const useHours = create<HoursState>()(
  persist(
    (set) => ({
      available: false,
      setAvailable: (available) => set({ available }),
    }),
    {
      name: HOURS_STORAGE_KEY,
      version: 1,
      partialize: (s) => ({ available: s.available }),
      merge: (persisted, current) => ({
        ...current,
        available: (persisted as { available?: unknown } | null)?.available === true,
      }),
    },
  ),
);

/**
 * Pure and tested: whether an Hour's answer has anything the Hour screen draws (a part with
 * a heading and text, or the reference to the full approved text). A 200 the screen could not
 * show keeps the Hours hidden, so the app never opens an empty page.
 */
export function hourAnswerUsable(data: unknown): boolean {
  if (!data || typeof data !== "object") return false;
  const d = data as { parts?: unknown; fullText?: unknown };
  const parts = Array.isArray(d.parts)
    ? d.parts.filter(
        (p): p is { heading: string; body: unknown[] } =>
          Boolean(p) &&
          typeof (p as { heading?: unknown }).heading === "string" &&
          Array.isArray((p as { body?: unknown }).body) &&
          (p as { body: unknown[] }).body.length > 0,
      )
    : [];
  const full = d.fullText as { title?: unknown } | null | undefined;
  return parts.length > 0 || (Boolean(full) && typeof full?.title === "string");
}

/** Pure and tested: the reminders that may be scheduled and counted (no Hours while hidden). */
export function remindersInUse<R extends Pick<Reminder, "kind">>(items: R[], hours: boolean): R[] {
  return hours ? items : items.filter((r) => r.kind !== "hour");
}

/**
 * The page to open for `route`, which something outside the app asked for (a link, a
 * notification, the bell): an Hour's, while the Hours are hidden, is the first page of the tab
 * the Hour would have opened in; any other page is itself. Asked as the page opens: a link may
 * have waited for the tabs, and the answer come meanwhile.
 */
export function hourOrFirstPage(route: string): string {
  const parts = route.split(/[?#]/)[0]!.split("/").filter(Boolean);
  const tab = currentTab(parts);
  if (parts[tab ? 2 : 0] !== "hours" || useHours.getState().available) return route;
  return firstPageOf(tab);
}

let answered = false;
let running: Promise<boolean> | null = null;

/** Asks whether the Hours are served (once per run once answered); resolves with the answer. */
export function probeHours(): Promise<boolean> {
  if (answered) return Promise.resolve(useHours.getState().available);
  if (running) return running;
  running = (async () => {
    try {
      const r = await getApiClient().get<unknown>("/hours/morning", {
        query: {
          date: todayHere(),
          tz: deviceTimeZone(),
          church: useSettings.getState().church,
        },
      });
      // A copy kept from before (offline) proves nothing about the server now.
      if (r.source !== "cache") {
        answered = true;
        useHours.getState().setAvailable(hourAnswerUsable(r.data));
      }
    } catch (e) {
      if (e instanceof ApiError && (e.status === 404 || e.status === 410)) {
        answered = true;
        useHours.getState().setAvailable(false);
      }
      // Offline, a timeout, a server error: what was known stays; asked again later.
    }
    return useHours.getState().available;
  })().finally(() => {
    running = null;
  });
  return running;
}

/** Tests only: forget this run's answer. */
export function resetHoursProbe(): void {
  answered = false;
  running = null;
}

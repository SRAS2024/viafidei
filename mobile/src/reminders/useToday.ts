import { useEffect, useState, useSyncExternalStore } from "react";
import { AppState } from "react-native";

import { deviceTimeZone } from "@/screens/time";
import { untilNextLook } from "@/streak/days";
import { civil } from "./model";

/**
 * Today, for the whole app (1.4). The engine keeps the zone the app started in, so after a flight
 * its day is the wrong one (src/i18n/civil.ts): the day is always asked for in the phone's zone by
 * name, here and nowhere else.
 */

/** Today's civil date in the phone's zone now. */
export function todayHere(now = new Date()): string {
  return civil(now, deviceTimeZone());
}

const here = (): readonly string[] => [deviceTimeZone()];

/**
 * Calls `look` whenever the day may have changed: now, when the app comes back, at every midnight
 * of `zones` (the phone's) while it stays open, and at least once a minute, for a zone or a clock
 * that was changed. Nothing runs while the app is away. Returns the end of it.
 */
export function watchTheDay(look: () => void, zones = here): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null;
  const stop = () => {
    if (timer !== null) clearTimeout(timer);
    timer = null;
  };
  const keep = () => {
    stop();
    look();
    timer = setTimeout(keep, untilNextLook(Date.now(), zones()));
  };
  keep();
  const app = AppState.addEventListener("change", (s) => (s === "active" ? keep() : stop()));
  return () => {
    stop();
    app.remove();
  };
}

const follow = (changed: () => void) => watchTheDay(changed);

/**
 * Today's civil date, kept current: over midnight with the page open, when the app comes back (a
 * prayer marked yesterday is not "prayed today" this morning) and after a flight.
 */
export function useToday(): string {
  return useSyncExternalStore(follow, () => todayHere());
}

/** The phone's zone, kept current in the same way: what came at noon came at nine in another. */
export function useZone(): string {
  return useSyncExternalStore(follow, deviceTimeZone);
}

/** How long after midnight a page that was opened before it stays on its day (ms). */
const NIGHT_MS = 3 * 3_600_000;

/** Pure and tested: the day a page opened on `opened` is for at `now`: its own, or today's. */
export function dayToPray(opened: string, now: Date): string {
  const today = todayHere(now);
  const night = todayHere(new Date(now.getTime() - NIGHT_MS));
  return opened >= night && opened <= today ? opened : today;
}

/**
 * The day of a page that is prayed or read: an Hour, the Rosary's mysteries of the day, the
 * Calendar opened on today. It is the day the page was opened on, also over midnight: no word
 * changes under someone who is still praying it. From three in the morning it is today's.
 */
export function usePrayingDay(): string {
  const [day, setDay] = useState(() => todayHere());
  useEffect(() => watchTheDay(() => setDay((opened) => dayToPray(opened, new Date()))), []);
  return day;
}
